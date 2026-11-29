"""Tests for PostgreSQL + PostGIS database persistence, geometries, constraints, and API."""

import os
import uuid
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from geoalchemy2.elements import WKTElement
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.app.core.config import get_settings
from backend.app.database.models import (
    AssessmentModel,
    ExposureLayerSummaryModel,
)
from backend.app.database.repository import (
    create_assessment,
    get_assessment,
    list_assessments,
)
from backend.app.database.session import (
    check_db_connectivity,
    get_db,
    get_db_sessionmaker,
)
from backend.app.main import app

pytestmark = pytest.mark.db


def get_verified_test_db_url() -> str:
    """Return validated TEST_DATABASE_URL ensuring safe test database isolation."""
    settings = get_settings()
    db_url = settings.DATABASE_URL or os.environ.get("DATABASE_URL")
    test_db_url = settings.TEST_DATABASE_URL or os.environ.get("TEST_DATABASE_URL")

    # Safety rule: Refuse to run against the primary/production database
    if test_db_url and db_url and test_db_url == db_url:
        pytest.fail(
            "TEST_DATABASE_URL must be distinct from DATABASE_URL "
            "to avoid polluting production data."
        )

    if not test_db_url or not check_db_connectivity(test_db_url):
        if os.environ.get("REQUIRE_DB") == "1":
            pytest.fail(
                f"Test database at '{test_db_url}' is unreachable, but REQUIRE_DB=1 is set."
            )
        pytest.skip(f"Test database at '{test_db_url}' is not reachable and REQUIRE_DB!=1.")

    return test_db_url


@pytest.fixture(scope="function")
def db_session() -> Generator[Session, None, None]:
    """Provide an isolated database session connected to disaster_test_db."""
    test_url = get_verified_test_db_url()
    session_factory = get_db_sessionmaker(test_url)
    session: Session = session_factory()

    # Clean existing data from tables before running test
    try:
        session.execute(text("TRUNCATE TABLE assessments, geo_features, models, datasets CASCADE"))
        session.commit()
    except Exception:
        session.rollback()

    try:
        yield session
    finally:
        session.rollback()
        # Clean up after test
        try:
            session.execute(
                text("TRUNCATE TABLE assessments, geo_features, models, datasets CASCADE")
            )
            session.commit()
        except Exception:
            session.rollback()
        session.close()


@pytest.fixture(scope="function")
def db_client(db_session: Session) -> Generator[TestClient, None, None]:
    """TestClient with get_db dependency overridden to the test database session."""

    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    test_client = TestClient(app)
    try:
        yield test_client
    finally:
        app.dependency_overrides.pop(get_db, None)


def test_db_connection(db_session: Session):
    """Verify live connection to test database and PostGIS extension."""
    result = db_session.execute(text("SELECT postgis_version();")).scalar()
    assert result is not None
    assert "3." in str(result)


def test_refusal_when_test_url_equals_main_url(monkeypatch):
    """Verify test suite strictly refuses to run if TEST_DATABASE_URL equals DATABASE_URL."""
    same_url = "postgresql+psycopg2://user:pass@127.0.0.1:5432/disaster_db"
    monkeypatch.setenv("DATABASE_URL", same_url)
    monkeypatch.setenv("TEST_DATABASE_URL", same_url)

    from backend.app.core.config import get_settings

    get_settings.cache_clear()
    with pytest.raises(pytest.fail.Exception, match="TEST_DATABASE_URL must be distinct"):
        get_verified_test_db_url()
    get_settings.cache_clear()


def test_save_and_retrieve_assessment(db_session: Session):
    """Verify basic CRUD for assessment records."""
    assessment_id = uuid.uuid4()
    assessment = AssessmentModel(
        assessment_id=assessment_id,
        hazard_type="flood",
        source_name="s1_test_scene.tif",
        status="completed",
        is_mock=False,
        is_georeferenced=True,
        model_version="unet_v1",
        summary={
            "hazard_pixel_count": 500,
            "valid_pixel_count": 1000,
            "hazard_fraction": 0.5,
            "hazard_area_m2": 50000.0,
            "threshold": 0.5,
        },
    )

    created = create_assessment(db_session, assessment)
    assert created.assessment_id == assessment_id

    retrieved = get_assessment(db_session, assessment_id)
    assert retrieved is not None
    assert retrieved.assessment_id == assessment_id
    assert retrieved.hazard_type == "flood"
    assert retrieved.status == "completed"
    assert retrieved.summary is not None
    assert retrieved.summary.hazard_pixel_count == 500
    assert retrieved.summary.hazard_fraction == 0.5
    assert retrieved.links.overlay == f"/api/assessments/{assessment_id}/overlay.png"


def test_geometry_round_trip_srid_4326(db_session: Session):
    """Verify spatial geometry persistence, SRID 4326 preservation, and bounds calculation."""
    assessment_id = uuid.uuid4()
    # Rectangle from lon 10 to 30, lat 20 to 40
    wkt_poly = "POLYGON((10 20, 10 40, 30 40, 30 20, 10 20))"
    assessment = AssessmentModel(
        assessment_id=assessment_id,
        hazard_type="landslide",
        source_name="s2_landslide_patch.tif",
        location=WKTElement(wkt_poly, srid=4326),
        status="completed",
        is_mock=False,
        is_georeferenced=True,
    )
    db_session.add(assessment)
    db_session.commit()

    # Verify SRID is preserved in database
    srid_val = db_session.execute(
        text("SELECT ST_SRID(location) FROM assessments WHERE assessment_id = :aid"),
        {"aid": assessment_id},
    ).scalar()
    assert srid_val == 4326

    # Verify repository converts geometry to GeoJSON and calculates bounds
    response = get_assessment(db_session, assessment_id)
    assert response is not None
    assert response.location is not None
    assert response.location["type"] == "Polygon"
    assert len(response.location["coordinates"][0]) == 5

    # Bounds: [west, south, east, north]
    assert response.bounds == [10.0, 20.0, 30.0, 40.0]
    # Overlay bounds: [[south, west], [north, east]]
    assert response.overlay_bounds == [[20.0, 10.0], [40.0, 30.0]]


def test_filters_and_pagination(db_session: Session):
    """Verify filtering by hazard_type, status, and offset/limit pagination."""
    assessments = [
        AssessmentModel(
            assessment_id=uuid.uuid4(),
            hazard_type="flood",
            source_name="flood_1.tif",
            status="completed",
        ),
        AssessmentModel(
            assessment_id=uuid.uuid4(),
            hazard_type="flood",
            source_name="flood_2.tif",
            status="failed",
            error_code="INVALID_INPUT",
            error_message="Corrupted bands",
        ),
        AssessmentModel(
            assessment_id=uuid.uuid4(),
            hazard_type="landslide",
            source_name="landslide_1.tif",
            status="completed",
        ),
    ]
    for a in assessments:
        db_session.add(a)
    db_session.commit()

    # Filter hazard_type=flood
    items, total = list_assessments(db_session, hazard_type="flood")
    assert total == 2
    assert len(items) == 2
    assert all(item.hazard_type == "flood" for item in items)

    # Filter status=failed
    items, total = list_assessments(db_session, status="failed")
    assert total == 1
    assert items[0].error is not None
    assert items[0].error.code == "INVALID_INPUT"

    # Pagination: limit=1, offset=1
    all_items, grand_total = list_assessments(db_session)
    assert grand_total == 3
    paged_items, total = list_assessments(db_session, limit=1, offset=1)
    assert total == 3
    assert len(paged_items) == 1
    assert paged_items[0].assessment_id == all_items[1].assessment_id


def test_unknown_assessment_404(db_client: TestClient):
    """Verify unknown assessment_id returns 404 NOT_FOUND."""
    missing_id = uuid.uuid4()
    response = db_client.get(f"/api/assessments/{missing_id}")
    assert response.status_code == 404
    data = response.json()
    assert "error" in data
    assert data["error"]["code"] == "NOT_FOUND"


def test_constraints_reject_bad_values(db_session: Session):
    """Verify check constraints reject invalid hazard_type and status values."""
    # Bad hazard type
    bad_hazard = AssessmentModel(
        assessment_id=uuid.uuid4(),
        hazard_type="earthquake",  # Not allowed
        source_name="scene.tif",
        status="completed",
    )
    db_session.add(bad_hazard)
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()

    # Bad status
    bad_status = AssessmentModel(
        assessment_id=uuid.uuid4(),
        hazard_type="flood",
        source_name="scene.tif",
        status="in_progress",  # Not allowed (must be processing, completed, failed)
    )
    db_session.add(bad_status)
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()

    # Bad layer summary data_status
    bad_summary = ExposureLayerSummaryModel(
        assessment_id=uuid.uuid4(),
        layer_type="roads",
        data_status="unknown_status",  # Must be 'analysed' or 'no_data'
    )
    db_session.add(bad_summary)
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


def test_api_assessments_endpoints_with_db(db_client: TestClient, db_session: Session):
    """Verify GET /api/assessments and GET /api/assessments/{id} through FastAPI TestClient."""
    aid = uuid.uuid4()
    assessment = AssessmentModel(
        assessment_id=aid,
        hazard_type="flood",
        source_name="api_test.tif",
        status="completed",
        summary={
            "hazard_pixel_count": 100,
            "valid_pixel_count": 200,
            "hazard_fraction": 0.5,
            "hazard_area_m2": 1000.0,
            "threshold": 0.5,
        },
    )
    db_session.add(assessment)
    db_session.commit()

    # Test list endpoint
    list_res = db_client.get("/api/assessments")
    assert list_res.status_code == 200
    list_data = list_res.json()
    assert list_data["total"] == 1
    assert len(list_data["items"]) == 1
    assert list_data["items"][0]["assessment_id"] == str(aid)

    # Test detail endpoint
    detail_res = db_client.get(f"/api/assessments/{aid}")
    assert detail_res.status_code == 200
    detail_data = detail_res.json()
    assert detail_data["assessment_id"] == str(aid)
    assert detail_data["hazard_type"] == "flood"
    assert detail_data["summary"]["hazard_fraction"] == 0.5
