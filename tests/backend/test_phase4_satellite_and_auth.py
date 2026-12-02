"""Tests for Phase 4: Real satellite data integration, team auth, and review workflow."""

import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Generator
from unittest.mock import patch

import numpy as np
import pytest
import rasterio
from fastapi.testclient import TestClient
from rasterio.transform import from_origin
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from backend.app.core.config import get_settings
from backend.app.core.errors import AppError
from backend.app.database.models import AssessmentModel
from backend.app.database.session import get_db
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


@pytest.fixture(scope="function")
def phase4_db_session() -> Generator[Session, None, None]:
    """Provide an isolated database session against disaster_test_db."""
    settings = get_settings()
    engine = create_engine(settings.TEST_DATABASE_URL)
    session_factory = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    session: Session = session_factory()

    try:
        session.execute(
            text("TRUNCATE TABLE assessments, assessment_events, datasets, models CASCADE")
        )
        session.commit()
    except Exception:
        session.rollback()

    try:
        yield session
    finally:
        session.rollback()
        try:
            session.execute(
                text("TRUNCATE TABLE assessments, assessment_events, datasets, models CASCADE")
            )
            session.commit()
        except Exception:
            session.rollback()
        session.close()


@pytest.fixture(scope="function")
def public_client(phase4_db_session: Session) -> Generator[TestClient, None, None]:
    """TestClient without team authentication headers."""

    def override_get_db():
        try:
            yield phase4_db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    test_client = TestClient(app)
    try:
        yield test_client
    finally:
        app.dependency_overrides.pop(get_db, None)


@pytest.fixture(scope="function")
def team_client(phase4_db_session: Session) -> Generator[TestClient, None, None]:
    """TestClient with valid X-Team-Key header."""

    def override_get_db():
        try:
            yield phase4_db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    test_client = TestClient(app, headers={"X-Team-Key": get_settings().TEAM_API_KEY})
    try:
        yield test_client
    finally:
        app.dependency_overrides.pop(get_db, None)


def _create_dummy_s1_geotiff(path: Path) -> Path:
    transform = from_origin(748000.0, 2573000.0, 10.0, 10.0)
    vv = np.full((32, 32), -12.0, dtype=np.float32)
    vh = np.full((32, 32), -18.0, dtype=np.float32)
    with rasterio.open(
        path,
        "w",
        driver="GTiff",
        height=32,
        width=32,
        count=2,
        dtype=rasterio.float32,
        crs="EPSG:32643",
        transform=transform,
        nodata=-9999.0,
    ) as dst:
        dst.write(vv, 1)
        dst.write(vh, 2)
        dst.descriptions = ("VV", "VH")
    return path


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


def test_manual_upload_requires_team_auth(public_client: TestClient, tmp_path: Path):
    """Verify manual flood upload is blocked (401) for public unauthenticated callers."""
    tif = _create_dummy_s1_geotiff(tmp_path / "unauth.tif")
    with open(tif, "rb") as f:
        res = public_client.post(
            "/api/flood/predict",
            files={"file": ("unauth.tif", f, "image/tiff")},
            data={
                "source_name": "Unauthorized Attempt",
                "acquisition_time": "2026-06-01T12:00:00Z",
            },
        )
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "UNAUTHORIZED"


def test_manual_upload_requires_acquisition_time(
    team_client: TestClient, tmp_path: Path, monkeypatch
):
    """Verify manual upload rejects missing acquisition_time with 422."""
    monkeypatch.setattr("backend.app.routes.predict.load_flood_model", lambda: object())
    tif = _create_dummy_s1_geotiff(tmp_path / "no_acq.tif")
    with open(tif, "rb") as f:
        res = team_client.post(
            "/api/flood/predict",
            files={"file": ("no_acq.tif", f, "image/tiff")},
            data={"source_name": "Missing Timestamp"},
        )
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "INVALID_INPUT"
    assert "acquisition_time is required" in res.json()["error"]["message"]


def test_review_workflow_public_isolation_and_publish_withdraw(
    public_client: TestClient,
    team_client: TestClient,
    phase4_db_session: Session,
):
    """Verify new assessments start pending_review, invisible to public until published."""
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
    pub_list = public_client.get("/api/assessments").json()
    assert pub_list["total"] == 0
    pub_detail = public_client.get(f"/api/assessments/{aid}")
    assert pub_detail.status_code == 404

    # 2. Team list and detail see pending_review
    team_list = team_client.get("/api/assessments").json()
    assert team_list["total"] == 1
    assert team_list["items"][0]["publication_status"] == "pending_review"
    assert team_list["items"][0]["copernicus_credit"] == COPERNICUS_CREDIT

    # 3. Public cannot publish
    unauth_pub = public_client.post(f"/api/assessments/{aid}/publish", json={})
    assert unauth_pub.status_code == 401

    # 4. Team publishes -> visible to public
    pub_res = team_client.post(
        f"/api/assessments/{aid}/publish",
        json={"reviewer": "arsh_verma"},
    )
    assert pub_res.status_code == 200
    assert pub_res.json()["publication_status"] == "published"
    assert pub_res.json()["published_by"] == "arsh_verma"

    pub_list_after = public_client.get("/api/assessments").json()
    assert pub_list_after["total"] == 1
    assert public_client.get(f"/api/assessments/{aid}").status_code == 200

    # 5. Team withdraws -> hidden from public again
    withdraw_res = team_client.post(
        f"/api/assessments/{aid}/withdraw",
        json={"reviewer": "arsh_verma", "reason": "Artifact distortion"},
    )
    assert withdraw_res.status_code == 200
    assert withdraw_res.json()["publication_status"] == "withdrawn"
    assert withdraw_res.json()["withdrawal_reason"] == "Artifact distortion"

    assert public_client.get("/api/assessments").json()["total"] == 0


def test_list_monitored_areas_defaults_to_bhopal(public_client: TestClient):
    """Verify configured monitoring areas endpoint includes Bhopal, Madhya Pradesh."""
    res = public_client.get("/api/satellite/areas")
    assert res.status_code == 200
    areas = res.json()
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


def test_satellite_fetch_requires_team_auth_and_processes_new_scenes(
    public_client: TestClient,
    team_client: TestClient,
    phase4_db_session: Session,
):
    """Verify /api/satellite/fetch auth check and duplicate skipping behavior."""
    unauth = public_client.post("/api/satellite/fetch", json={"area_id": "bhopal", "days_back": 7})
    assert unauth.status_code == 401

    existing_pid = "S1A_EXISTING_SCENE"
    phase4_db_session.add(
        AssessmentModel(
            assessment_id=uuid.uuid4(),
            hazard_type="flood",
            source_name="Existing",
            acquisition_time=datetime.now(timezone.utc),
            status="completed",
            publication_status="published",
            product_id=existing_pid,
            area_id="bhopal",
        )
    )
    phase4_db_session.commit()

    scenes = [
        Sentinel1SceneInfo(
            product_id=existing_pid,
            acquisition_time=datetime.now(timezone.utc),
            orbit_direction="DESCENDING",
            bbox=(77.2, 23.1, 77.5, 23.35),
        ),
        Sentinel1SceneInfo(
            product_id="S1A_NEW_SCENE",
            acquisition_time=datetime.now(timezone.utc),
            orbit_direction="ASCENDING",
            bbox=(77.2, 23.1, 77.5, 23.35),
        ),
    ]

    new_aid = uuid.uuid4()
    mock_new_model = AssessmentModel(
        assessment_id=new_aid,
        hazard_type="flood",
        source_name="Copernicus Sentinel-1 (S1A_NEW_SCENE)",
        acquisition_time=datetime.now(timezone.utc),
        status="completed",
        publication_status="pending_review",
        product_id="S1A_NEW_SCENE",
        orbit_direction="ASCENDING",
        area_id="bhopal",
        copernicus_credit=COPERNICUS_CREDIT,
    )

    def _fake_fetch_and_assess(scene, area, db):
        db.add(mock_new_model)
        db.commit()
        return mock_new_model

    with (
        patch("backend.app.routes.satellite.search_sentinel1_scenes", return_value=scenes),
        patch(
            "backend.app.routes.satellite.fetch_and_assess_scene",
            side_effect=_fake_fetch_and_assess,
        ) as mock_fetch,
    ):
        res = team_client.post(
            "/api/satellite/fetch",
            json={"area_id": "bhopal", "days_back": 7, "max_scenes": 5},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["scenes_found"] == 2
        assert body["skipped_count"] == 1
        assert body["processed_count"] == 1
        assert any(existing_pid in s for s in body["skipped_scenes"])
        mock_fetch.assert_called_once()


def test_unpublished_assets_blocked_for_public_direct_url(
    public_client: TestClient,
    team_client: TestClient,
    phase4_db_session: Session,
):
    """Verify pending_review/withdrawn assets return 404 on direct URLs for public callers."""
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
        f"/api/assessments/{aid}/exposure",
        f"/api/assessments/{aid}/exposure.geojson",
    ]:
        res = public_client.get(url)
        assert res.status_code == 404, f"Expected 404 for public GET {url}, got {res.status_code}"

    # Team caller still gets past the publication gate (returns 404 only when artifact file absent)
    res_team = team_client.get(f"/api/assessments/{aid}")
    assert res_team.status_code == 200


def test_sentinel_hub_process_payload_and_utm_tiling():
    """Verify Sentinel Hub Process API payload uses orthorectified SIGMA0_ELLIPSOID at 10m."""
    bhopal_bbox = (77.20, 23.10, 77.55, 23.35)
    epsg = estimate_utm_epsg(bhopal_bbox)
    assert epsg == 32643

    utm_bbox, resolved_epsg = project_bbox_to_utm(bhopal_bbox)
    assert resolved_epsg == 32643
    tiles = split_utm_bbox_into_tiles(utm_bbox, resolution_m=10.0, max_dim_px=2400)
    assert len(tiles) >= 2  # ~35km x 28km splits cleanly under Sentinel Hub 2500px cap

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
            # Halts immediately on first 429 without polling remaining areas
            assert mock_fetch.call_count == 1
    finally:
        get_settings.cache_clear()
