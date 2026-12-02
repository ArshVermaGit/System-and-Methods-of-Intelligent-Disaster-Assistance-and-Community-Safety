"""System integration and regression tests for edge cases, security, and error contracts."""

import io
import json
import uuid
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from geoalchemy2.elements import WKTElement
from sqlalchemy import text
from sqlalchemy.orm import Session

from backend.app.core.config import get_settings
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

    truncate_sql = text(
        "TRUNCATE TABLE assessments, geo_features, exposure_results, models, datasets CASCADE"
    )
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

    from backend.app.core.config import get_settings

    app.dependency_overrides[get_db] = override_get_db
    test_client = TestClient(app, headers={"X-Team-Key": get_settings().TEAM_API_KEY})
    try:
        yield test_client
    finally:
        app.dependency_overrides.pop(get_db, None)


# -----------------------------------------------------------------------------
# Security & Upload Size Tests
# -----------------------------------------------------------------------------


def test_oversize_upload_to_predict_rejected(client: TestClient, monkeypatch):
    """Verify that file uploads exceeding MAX_UPLOAD_MB return 413 FILE_TOO_LARGE."""
    from backend.app.core.config import get_settings

    # Artificially set MAX_UPLOAD_MB to 1MB for fast testing
    monkeypatch.setenv("MAX_UPLOAD_MB", "1")
    get_settings.cache_clear()

    try:
        # Create in-memory buffer larger than 1MB (1.2MB)
        large_bytes = b"0" * (1200 * 1024)
        file_obj = io.BytesIO(large_bytes)

        resp = client.post(
            "/api/flood/predict",
            files={"file": ("large_scene.tif", file_obj, "image/tiff")},
            data={
                "source_name": "large_scene.tif",
                "acquisition_time": "2026-05-15T10:30:00Z",
            },
        )
        assert resp.status_code == 413
        err = resp.json().get("error", {})
        assert err.get("code") == "FILE_TOO_LARGE"
        assert "exceeds limit" in err.get("message", "").lower()
    finally:
        get_settings.cache_clear()


def test_oversize_upload_to_layers_rejected(client: TestClient, monkeypatch):
    """Verify that GeoJSON layer uploads exceeding limit return 413 FILE_TOO_LARGE."""
    from backend.app.core.config import get_settings

    monkeypatch.setenv("MAX_UPLOAD_MB", "1")
    get_settings.cache_clear()

    try:
        large_bytes = b" " * (1200 * 1024)
        resp = client.post(
            "/api/layers",
            files={"file": ("large.geojson", io.BytesIO(large_bytes), "application/geo+json")},
            data={"layer_type": "buildings", "source": "Test Source"},
        )
        assert resp.status_code == 413
        err = resp.json().get("error", {})
        assert err.get("code") == "FILE_TOO_LARGE"
    finally:
        get_settings.cache_clear()


# -----------------------------------------------------------------------------
# Non-Georeferenced & Incomplete Status Protection Tests
# -----------------------------------------------------------------------------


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


def test_non_georeferenced_assessment_exposure_compute_refused(
    client: TestClient, system_db_session: Session
):
    """Verify that POST /exposure returns 409 NOT_GEOREFERENCED for unreferenced assessment."""
    aid = uuid.uuid4()
    assessment = AssessmentModel(
        assessment_id=aid,
        hazard_type="landslide",
        source_name="patch.h5",
        status="completed",
        is_georeferenced=False,
        location=None,
    )
    system_db_session.add(assessment)
    system_db_session.commit()

    team_headers = {"X-Team-Key": get_settings().TEAM_API_KEY}
    resp = client.post(f"/api/assessments/{aid}/exposure", json={}, headers=team_headers)
    assert resp.status_code == 409
    err = resp.json().get("error", {})
    assert err.get("code") == "NOT_GEOREFERENCED"


def test_incomplete_assessment_exposure_compute_refused(
    client: TestClient, system_db_session: Session
):
    """Verify that computing exposure on processing or failed assessment returns 409."""
    team_headers = {"X-Team-Key": get_settings().TEAM_API_KEY}
    for bad_status in ("processing", "failed"):
        aid = uuid.uuid4()
        assessment = AssessmentModel(
            assessment_id=aid,
            hazard_type="flood",
            source_name="scene.tif",
            status=bad_status,
            is_georeferenced=True,
            location=WKTElement("POLYGON((77 23, 77 24, 78 24, 78 23, 77 23))", srid=4326),
        )
        system_db_session.add(assessment)
        system_db_session.commit()

        resp = client.post(f"/api/assessments/{aid}/exposure", json={}, headers=team_headers)
        assert resp.status_code == 409
        err = resp.json().get("error", {})
        assert err.get("code") == "ASSESSMENT_NOT_COMPLETED"


# -----------------------------------------------------------------------------
# Asset Download Edge Cases
# -----------------------------------------------------------------------------


def test_invalid_file_kind_returns_404(client: TestClient, system_db_session: Session):
    """Verify that GET /files/{kind} with invalid kind returns 404 NOT_FOUND."""
    aid = uuid.uuid4()
    assessment = AssessmentModel(
        assessment_id=aid,
        hazard_type="flood",
        source_name="scene.tif",
        status="completed",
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
        is_georeferenced=True,
        result_path=f"results/flood/{aid}",  # Folder doesn't actually exist on disk
    )
    system_db_session.add(assessment)
    system_db_session.commit()

    resp = client.get(f"/api/assessments/{aid}/overlay.png")
    assert resp.status_code == 404
    err = resp.json().get("error", {})
    assert err.get("code") == "NOT_FOUND"


# -----------------------------------------------------------------------------
# Layer Query & Import Edge Cases
# -----------------------------------------------------------------------------


def test_layer_features_bbox_validation(client: TestClient):
    """Verify robust parameter validation for bbox spatial query."""
    # Out of range coordinates
    resp = client.get("/api/layers/roads/features?bbox=-190,20,50,30")
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "INVALID_INPUT"

    # Inverted longitude: west > east
    resp = client.get("/api/layers/roads/features?bbox=77.5,23.2,77.4,23.3")
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "INVALID_INPUT"

    # Inverted latitude: south > north
    resp = client.get("/api/layers/roads/features?bbox=77.4,23.3,77.5,23.2")
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "INVALID_INPUT"

    # Malformed bbox (not 4 parts)
    resp = client.get("/api/layers/roads/features?bbox=77.4,23.3,77.5")
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "INVALID_INPUT"

    # Non-numeric bbox values
    resp = client.get("/api/layers/roads/features?bbox=a,b,c,d")
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "INVALID_INPUT"


def test_layer_import_validation(client: TestClient):
    """Verify validation when importing GeoJSON reference layers."""
    # Empty source attribution
    valid_geojson = json.dumps({"type": "FeatureCollection", "features": []}).encode("utf-8")
    resp = client.post(
        "/api/layers",
        files={"file": ("roads.geojson", valid_geojson, "application/geo+json")},
        data={"layer_type": "roads", "source": "   "},
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "INVALID_INPUT"

    # Invalid JSON syntax
    resp = client.post(
        "/api/layers",
        files={"file": ("bad.json", b"{not valid json", "application/geo+json")},
        data={"layer_type": "roads", "source": "Valid Source"},
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "INVALID_INPUT"

    # Invalid geometry type for layer (e.g. Point uploaded to roads)
    point_geojson = json.dumps(
        {
            "type": "FeatureCollection",
            "features": [
                {
                    "type": "Feature",
                    "id": "p1",
                    "properties": {},
                    "geometry": {"type": "Point", "coordinates": [77.4, 23.2]},
                }
            ],
        }
    ).encode("utf-8")
    resp = client.post(
        "/api/layers",
        files={"file": ("point_road.geojson", point_geojson, "application/geo+json")},
        data={"layer_type": "roads", "source": "Valid Source"},
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "INVALID_GEOMETRY"
