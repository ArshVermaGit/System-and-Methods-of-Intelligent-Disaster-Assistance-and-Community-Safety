"""System integration and regression tests for published assessment asset edge cases."""

import uuid
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from backend.app.database.models import AssessmentModel
from backend.app.database.session import get_db, get_db_sessionmaker
from backend.app.main import app
from tests.backend.test_database import get_verified_test_db_url

pytestmark = pytest.mark.db


@pytest.fixture(scope="function")
def system_db_session() -> Generator[Session, None, None]:
    """Provide an isolated database session connected to disaster_test_db."""
    test_url = get_verified_test_db_url()
    session_factory = get_db_sessionmaker(test_url)
    session: Session = session_factory()

    truncate_sql = text("TRUNCATE TABLE assessments, models, datasets CASCADE")
    try:
        session.execute(truncate_sql)
        session.commit()
    except Exception:
        session.rollback()

    try:
        yield session
    finally:
        session.rollback()
        try:
            session.execute(truncate_sql)
            session.commit()
        except Exception:
            session.rollback()
        session.close()


@pytest.fixture(scope="function")
def client(system_db_session: Session) -> Generator[TestClient, None, None]:
    """TestClient with database session overridden to disaster_test_db."""

    def override_get_db():
        try:
            yield system_db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    test_client = TestClient(app)
    try:
        yield test_client
    finally:
        app.dependency_overrides.pop(get_db, None)


def test_non_georeferenced_assessment_mask_geojson_refused(
    client: TestClient, system_db_session: Session
):
    """Verify that mask.geojson returns 409 NOT_GEOREFERENCED for unreferenced assessment."""
    aid = uuid.uuid4()
    assessment = AssessmentModel(
        assessment_id=aid,
        hazard_type="landslide",
        source_name="patch.h5",
        status="completed",
        publication_status="published",
        is_georeferenced=False,
        location=None,
    )
    system_db_session.add(assessment)
    system_db_session.commit()

    resp = client.get(f"/api/assessments/{aid}/mask.geojson")
    assert resp.status_code == 409
    err = resp.json().get("error", {})
    assert err.get("code") == "NOT_GEOREFERENCED"
    assert "not available" in err.get("message", "").lower()


def test_invalid_file_kind_returns_404(client: TestClient, system_db_session: Session):
    """Verify that GET /files/{kind} with invalid kind returns 404 NOT_FOUND."""
    aid = uuid.uuid4()
    assessment = AssessmentModel(
        assessment_id=aid,
        hazard_type="flood",
        source_name="scene.tif",
        status="completed",
        publication_status="published",
        is_georeferenced=True,
    )
    system_db_session.add(assessment)
    system_db_session.commit()

    resp = client.get(f"/api/assessments/{aid}/files/invalid_kind")
    assert resp.status_code == 404
    err = resp.json().get("error", {})
    assert err.get("code") == "NOT_FOUND"
    assert "Invalid file kind" in err.get("message", "")


def test_missing_artifacts_returns_404(client: TestClient, system_db_session: Session):
    """Verify that requesting overlay.png for assessment with missing files returns 404."""
    aid = uuid.uuid4()
    assessment = AssessmentModel(
        assessment_id=aid,
        hazard_type="flood",
        source_name="scene.tif",
        status="completed",
        publication_status="published",
        is_georeferenced=True,
        result_path=f"results/flood/{aid}",
    )
    system_db_session.add(assessment)
    system_db_session.commit()

    resp = client.get(f"/api/assessments/{aid}/overlay.png")
    assert resp.status_code == 404
    err = resp.json().get("error", {})
    assert err.get("code") == "NOT_FOUND"
