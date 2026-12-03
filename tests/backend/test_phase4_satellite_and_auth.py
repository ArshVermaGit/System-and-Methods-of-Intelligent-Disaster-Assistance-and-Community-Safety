"""Tests for Copernicus Sentinel-1 pipeline, monitored areas, and public publication isolation."""

import uuid
from datetime import datetime, timezone
from typing import Generator
from unittest.mock import patch

import numpy as np
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from backend.app.core.config import get_settings
from backend.app.core.errors import AppError
from backend.app.database.models import AssessmentModel
from backend.app.database.session import get_db, get_db_sessionmaker, get_optional_db
from backend.app.main import app
from backend.app.services.satellite.copernicus import (
    COPERNICUS_CREDIT,
    Sentinel1SceneInfo,
    build_process_payload,
    convert_linear_power_to_db,
    estimate_utm_epsg,
    is_scene_already_processed,
    project_bbox_to_utm,
    run_satellite_fetch_job,
    split_utm_bbox_into_tiles,
)
from scripts.publish_observation import set_publication_status
from tests.backend.test_database import get_verified_test_db_url

pytestmark = pytest.mark.db


@pytest.fixture(scope="function")
def phase4_db_session() -> Generator[Session, None, None]:
    """Provide an isolated database session against disaster_test_db."""
    test_url = get_verified_test_db_url()
    session_factory = get_db_sessionmaker(test_url)
    session: Session = session_factory()

    try:
        session.execute(text("TRUNCATE TABLE assessments, datasets, models CASCADE"))
        session.commit()
    except Exception:
        session.rollback()

    try:
        yield session
    finally:
        session.rollback()
        try:
            session.execute(text("TRUNCATE TABLE assessments, datasets, models CASCADE"))
            session.commit()
        except Exception:
            session.rollback()
        session.close()


@pytest.fixture(scope="function")
def public_client(phase4_db_session: Session) -> Generator[TestClient, None, None]:
    """TestClient against disaster_test_db."""

    def override_get_db():
        try:
            yield phase4_db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_optional_db] = override_get_db
    test_client = TestClient(app)
    try:
        yield test_client
    finally:
        app.dependency_overrides.pop(get_db, None)
        app.dependency_overrides.pop(get_optional_db, None)


def test_convert_linear_power_to_db():
    """Verify linear power to decibels formula 10 * log10(power) and nodata handling."""
    linear = np.array([[0.1, 0.01, 1.0, 0.0, -5.0, np.nan]], dtype=np.float32)
    db = convert_linear_power_to_db(linear)

    assert np.isclose(db[0, 0], -10.0, atol=1e-4)
    assert np.isclose(db[0, 1], -20.0, atol=1e-4)
    assert np.isclose(db[0, 2], 0.0, atol=1e-4)
    assert np.isnan(db[0, 3])
    assert np.isnan(db[0, 4])
    assert np.isnan(db[0, 5])


def test_cli_publish_and_withdraw_controls_public_visibility(
    public_client: TestClient,
    phase4_db_session: Session,
):
    """Verify new observations start pending_review and become public only via CLI publish."""
    aid = uuid.uuid4()
    row = AssessmentModel(
        assessment_id=aid,
        hazard_type="flood",
        source_name="S1A_IW_GRD_BHOPAL",
        acquisition_time=datetime.now(timezone.utc),
        status="completed",
        publication_status="pending_review",
        product_id="S1A_IW_GRDH_1SDV_20260710_BHOPAL",
        orbit_direction="DESCENDING",
        area_id="bhopal",
        copernicus_credit=COPERNICUS_CREDIT,
        is_georeferenced=True,
    )
    phase4_db_session.add(row)
    phase4_db_session.commit()

    # 1. Public list and detail hide pending_review
    assert public_client.get("/api/assessments").json()["data"]["total"] == 0
    assert public_client.get(f"/api/assessments/{aid}").status_code == 404

    # 2. HTTP publish/withdraw endpoints are removed
    assert public_client.post(f"/api/assessments/{aid}/publish", json={}).status_code in (404, 405)

    # 3. Local CLI publish makes observation visible
    published = set_publication_status(phase4_db_session, aid, "published")
    assert published.publication_status == "published"
    assert public_client.get("/api/assessments").json()["data"]["total"] == 1
    assert public_client.get(f"/api/assessments/{aid}").status_code == 200

    # 4. Local CLI withdraw hides observation again
    withdrawn = set_publication_status(phase4_db_session, aid, "withdrawn")
    assert withdrawn.publication_status == "withdrawn"
    assert public_client.get("/api/assessments").json()["data"]["total"] == 0


def test_list_monitored_areas_defaults_to_bhopal(public_client: TestClient):
    """Verify configured monitoring areas endpoint includes Bhopal, Madhya Pradesh."""
    res = public_client.get("/api/satellite/areas")
    assert res.status_code == 200
    body = res.json()
    assert body["available"] is True
    areas = body["data"]
    assert len(areas) >= 1
    bhopal = next((a for a in areas if a["area_id"] == "bhopal"), None)
    assert bhopal is not None
    assert bhopal["name"] == "Bhopal"
    assert bhopal["state"] == "Madhya Pradesh"
    assert len(bhopal["bbox"]) == 4


def test_duplicate_scene_skipped(phase4_db_session: Session):
    """Verify duplicate Sentinel-1 product IDs are detected and skipped."""
    pid = "S1A_IW_GRDH_1SDV_20260711T004500_DUP"
    assert is_scene_already_processed(phase4_db_session, pid) is False

    row = AssessmentModel(
        assessment_id=uuid.uuid4(),
        hazard_type="flood",
        source_name="Dup Scene",
        acquisition_time=datetime.now(timezone.utc),
        status="completed",
        publication_status="pending_review",
        product_id=pid,
        area_id="bhopal",
    )
    phase4_db_session.add(row)
    phase4_db_session.commit()

    assert is_scene_already_processed(phase4_db_session, pid) is True


def test_unpublished_assets_blocked_for_public_direct_url(
    public_client: TestClient,
    phase4_db_session: Session,
):
    """Verify pending_review/withdrawn assets return 404 on direct URLs."""
    aid = uuid.uuid4()
    row = AssessmentModel(
        assessment_id=aid,
        hazard_type="flood",
        source_name="Private Draft Scene",
        acquisition_time=datetime.now(timezone.utc),
        status="completed",
        publication_status="pending_review",
        is_georeferenced=True,
        result_path=f"results/flood/{aid}",
    )
    phase4_db_session.add(row)
    phase4_db_session.commit()

    for url in [
        f"/api/assessments/{aid}",
        f"/api/assessments/{aid}/overlay.png",
        f"/api/assessments/{aid}/mask.geojson",
        f"/api/assessments/{aid}/files/mask",
    ]:
        res = public_client.get(url)
        assert res.status_code == 404, f"Expected 404 for public GET {url}, got {res.status_code}"


def test_sentinel_hub_process_payload_and_utm_tiling():
    """Verify Sentinel Hub Process API payload uses orthorectified SIGMA0_ELLIPSOID at 10m."""
    bhopal_bbox = (77.20, 23.10, 77.55, 23.35)
    epsg = estimate_utm_epsg(bhopal_bbox)
    assert epsg == 32643

    utm_bbox, resolved_epsg = project_bbox_to_utm(bhopal_bbox)
    assert resolved_epsg == 32643
    tiles = split_utm_bbox_into_tiles(utm_bbox, resolution_m=10.0, max_dim_px=2400)
    assert len(tiles) >= 2

    payload = build_process_payload(
        utm_bbox=tiles[0],
        utm_epsg=resolved_epsg,
        acquisition_time=datetime(2026, 7, 15, 0, 45, 0, tzinfo=timezone.utc),
        resolution_m=10,
    )
    data_cfg = payload["input"]["data"][0]
    assert data_cfg["type"] == "sentinel-1-grd"
    assert data_cfg["dataFilter"]["acquisitionMode"] == "IW"
    assert data_cfg["dataFilter"]["polarization"] == "DV"
    assert data_cfg["dataFilter"]["resolution"] == "HIGH"
    assert data_cfg["processing"]["orthorectify"] is True
    assert data_cfg["processing"]["backCoeff"] == "SIGMA0_ELLIPSOID"
    assert data_cfg["processing"]["demInstance"] == "COPERNICUS_30"
    assert payload["output"]["resx"] == 10
    assert payload["output"]["resy"] == 10
    assert "EPSG/0/32643" in payload["input"]["bounds"]["properties"]["crs"]


def test_server_side_job_respects_verification_gate_and_quota(
    phase4_db_session: Session,
    monkeypatch,
):
    """Verify multi-area server-side job gates on backscatter verification and halts on 429."""
    get_settings.cache_clear()
    disabled_report = run_satellite_fetch_job(
        db=phase4_db_session,
        days_back=7,
        max_scenes_per_area=2,
        require_automation_flag=True,
    )
    assert disabled_report["status"] == "disabled"
    assert disabled_report["total_processed"] == 0

    monkeypatch.setenv("COPERNICUS_BACKSCATTER_VERIFIED", "true")
    monkeypatch.setenv("SATELLITE_AUTOMATION_ENABLED", "true")
    get_settings.cache_clear()

    scene = Sentinel1SceneInfo(
        product_id="S1A_QUOTA_TEST",
        acquisition_time=datetime.now(timezone.utc),
        orbit_direction="DESCENDING",
        bbox=(77.2, 23.1, 77.5, 23.35),
    )
    try:
        with (
            patch(
                "backend.app.services.satellite.copernicus.search_sentinel1_scenes",
                return_value=[scene],
            ),
            patch(
                "backend.app.services.satellite.copernicus.fetch_and_assess_scene",
                side_effect=AppError(
                    code="COPERNICUS_QUOTA_EXCEEDED",
                    message="Quota exceeded",
                    status_code=429,
                ),
            ) as mock_fetch,
        ):
            quota_report = run_satellite_fetch_job(
                db=phase4_db_session,
                days_back=7,
                max_scenes_per_area=1,
                require_automation_flag=True,
            )
            assert quota_report["status"] == "quota_halted"
            assert quota_report["total_processed"] == 0
            assert mock_fetch.call_count == 1
    finally:
        get_settings.cache_clear()
