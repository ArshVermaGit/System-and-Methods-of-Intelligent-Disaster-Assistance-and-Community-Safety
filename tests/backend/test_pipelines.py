"""End-to-end integration and unit tests for hazard pipelines, predictors, and asset downloads."""

from pathlib import Path
from typing import Generator

import h5py
import numpy as np
import pytest
import rasterio
from fastapi.testclient import TestClient
from rasterio.transform import from_origin
from sqlalchemy import text
from sqlalchemy.orm import Session

from backend.app.core.config import get_settings
from backend.app.database.models import AssessmentModel
from backend.app.database.session import get_db, get_db_sessionmaker
from backend.app.main import app
from backend.app.services.contracts import validate_predictor_output
from tests.backend.test_database import get_verified_test_db_url

pytestmark = pytest.mark.db


@pytest.fixture(scope="function")
def pipeline_db_session() -> Generator[Session, None, None]:
    """Provide an isolated database session connected to disaster_test_db."""
    test_url = get_verified_test_db_url()
    session_factory = get_db_sessionmaker(test_url)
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
def client(pipeline_db_session: Session) -> Generator[TestClient, None, None]:
    """TestClient with database session overridden to disaster_test_db."""

    def override_get_db():
        try:
            yield pipeline_db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    test_client = TestClient(app, headers={"X-Team-Key": get_settings().TEAM_API_KEY})
    try:
        yield test_client
    finally:
        app.dependency_overrides.pop(get_db, None)


# -----------------------------------------------------------------------------
# Runtime Test Fixtures
# -----------------------------------------------------------------------------


def create_mock_flood_geotiff(
    path: Path, width: int = 32, height: int = 32, nodata: float = -9999.0
) -> Path:
    """Create synthetic 2-band GeoTIFF with UTM 43N CRS."""
    transform = from_origin(748000.0, 2573000.0, 20.0, 20.0)
    crs = "EPSG:32643"

    vv = np.full((height, width), -12.0, dtype=np.float32)
    vh = np.full((height, width), -18.0, dtype=np.float32)

    # Inundated center
    vv[10:20, 10:20] = -24.0
    vh[10:20, 10:20] = -29.0

    # Nodata corner
    vv[0:2, 0:2] = nodata
    vh[0:2, 0:2] = nodata

    path.parent.mkdir(parents=True, exist_ok=True)
    with rasterio.open(
        path,
        "w",
        driver="GTiff",
        height=height,
        width=width,
        count=2,
        dtype=rasterio.float32,
        crs=crs,
        transform=transform,
        nodata=nodata,
    ) as dst:
        dst.write(vv, 1)
        dst.write(vh, 2)
    return path


def create_mock_landslide_geotiff(path: Path, width: int = 32, height: int = 32) -> Path:
    """Create synthetic 14-band GeoTIFF with UTM 43N CRS."""
    transform = from_origin(748000.0, 2573000.0, 10.0, 10.0)
    crs = "EPSG:32643"

    path.parent.mkdir(parents=True, exist_ok=True)
    with rasterio.open(
        path,
        "w",
        driver="GTiff",
        height=height,
        width=width,
        count=14,
        dtype=rasterio.float32,
        crs=crs,
        transform=transform,
        nodata=-9999.0,
    ) as dst:
        for idx in range(1, 15):
            band = np.full((height, width), float(idx) * 2.0, dtype=np.float32)
            dst.write(band, idx)
    return path


def create_mock_landslide_hdf5(path: Path) -> Path:
    """Create synthetic Landslide4Sense HDF5 patch."""
    path.parent.mkdir(parents=True, exist_ok=True)
    patch = np.random.uniform(0.1, 0.9, size=(64, 64, 14)).astype(np.float32)
    with h5py.File(path, "w") as h5f:
        h5f.create_dataset("img", data=patch)
    return path


# -----------------------------------------------------------------------------
# Test Cases
# -----------------------------------------------------------------------------


def test_valid_flood_pipeline(
    client: TestClient,
    pipeline_db_session: Session,
    tmp_path: Path,
    monkeypatch,
):
    """Verify flood prediction with real model, GIS output generation, and asset downloads."""
    chk_path = Path("models/best_unet_v2.pth").resolve()
    if not chk_path.exists():
        pytest.skip("models/best_unet_v2.pth not found; skipping real_model test")

    monkeypatch.setenv("FLOOD_CHECKPOINT_PATH", str(chk_path))
    monkeypatch.setenv("FLOOD_MODEL_VERSION", "v2")
    get_settings.cache_clear()

    tif_path = create_mock_flood_geotiff(tmp_path / "valid_flood.tif")

    with open(tif_path, "rb") as f:
        response = client.post(
            "/api/flood/predict",
            files={"file": ("test_flood.tif", f, "image/tiff")},
            data={
                "source_name": "Sentinel1_Bhopal_Scene",
                "acquisition_time": "2026-05-15T10:30:00Z",
            },
        )

    assert response.status_code == 201
    data = response.json()
    aid = data["assessment_id"]

    assert data["hazard_type"] == "flood"
    assert data["status"] == "completed"
    assert data["is_georeferenced"] is True
    assert data["location"] is not None
    assert data["location"]["type"] == "Polygon"
    assert data["bounds"] is not None
    assert data["overlay_bounds"] is not None
    assert data["summary"] is not None
    assert data["summary"]["hazard_pixel_count"] > 0
    assert data["summary"]["valid_pixel_count"] > 0
    assert data["summary"]["hazard_fraction"] > 0.0
    assert data["summary"]["hazard_area_m2"] is not None

    # Verify links
    assert data["links"]["overlay"] == f"/api/assessments/{aid}/overlay.png"
    assert data["links"]["mask_geojson"] == f"/api/assessments/{aid}/mask.geojson"
    assert data["links"]["mask"] == f"/api/assessments/{aid}/files/mask"
    assert data["links"]["probability"] == f"/api/assessments/{aid}/files/probability"

    # Verify Overlay bounds contain footprint
    west, south, east, north = data["bounds"]
    [[o_south, o_west], [o_north, o_east]] = data["overlay_bounds"]
    assert o_west <= west + 0.01
    assert o_east >= east - 0.01
    assert o_south <= south + 0.01
    assert o_north >= north - 0.01

    # Verify downloading assets
    overlay_res = client.get(f"/api/assessments/{aid}/overlay.png")
    assert overlay_res.status_code == 200
    assert overlay_res.headers["content-type"] == "image/png"

    geojson_res = client.get(f"/api/assessments/{aid}/mask.geojson")
    assert geojson_res.status_code == 200
    assert geojson_res.headers["content-type"] == "application/geo+json"
    geojson_data = geojson_res.json()
    assert geojson_data["type"] == "FeatureCollection"

    mask_res = client.get(f"/api/assessments/{aid}/files/mask")
    assert mask_res.status_code == 200
    assert mask_res.headers["content-type"] == "image/tiff"

    prob_res = client.get(f"/api/assessments/{aid}/files/probability")
    assert prob_res.status_code == 200
    assert prob_res.headers["content-type"] == "image/tiff"


def test_landslide_geotiff_unavailable_returns_503(client: TestClient, tmp_path: Path):
    """Verify 14-band landslide GeoTIFF requires auth and returns 503 while not connected."""
    tif_path = create_mock_landslide_geotiff(tmp_path / "landslide.tif")
    team_key = get_settings().TEAM_API_KEY

    with open(tif_path, "rb") as f:
        response = client.post(
            "/api/landslide/predict",
            headers={"X-Team-Key": team_key},
            files={"file": ("landslide.tif", f, "image/tiff")},
            data={"source_name": "Sentinel2_Slope_DEM"},
        )

    assert response.status_code == 503
    err = response.json()["error"]
    assert err["code"] == "MODEL_UNAVAILABLE"
    assert "not yet available" in err["message"].lower()


def test_landslide_hdf5_unavailable_returns_503(client: TestClient, tmp_path: Path):
    """Verify HDF5 patch returns 503 while model is not connected."""
    h5_path = create_mock_landslide_hdf5(tmp_path / "patch.h5")
    team_key = get_settings().TEAM_API_KEY

    with open(h5_path, "rb") as f:
        response = client.post(
            "/api/landslide/predict",
            headers={"X-Team-Key": team_key},
            files={"file": ("patch.h5", f, "application/x-hdf5")},
            data={"source_name": "Landslide4Sense_Patch_01"},
        )

    assert response.status_code == 503
    err = response.json()["error"]
    assert err["code"] == "MODEL_UNAVAILABLE"
    assert "not yet available" in err["message"].lower()


def test_unsupported_format_rejected(client: TestClient, tmp_path: Path):
    """Verify non-raster file formats are rejected with 415 UNSUPPORTED_FORMAT."""
    txt_file = tmp_path / "test.txt"
    txt_file.write_text("dummy text file content")

    with open(txt_file, "rb") as f:
        res = client.post(
            "/api/flood/predict",
            files={"file": ("test.txt", f, "text/plain")},
            data={"source_name": "bad_input"},
        )

    assert res.status_code == 415
    assert res.json()["error"]["code"] == "UNSUPPORTED_FORMAT"


def test_corrupt_file_rejected(client: TestClient, tmp_path: Path):
    """Verify corrupt raster file returns 422 INVALID_INPUT."""
    corrupt_file = tmp_path / "corrupt.tif"
    corrupt_file.write_bytes(b"NOT_A_VALID_TIFF_CONTENT_RANDOM_DATA")

    with open(corrupt_file, "rb") as f:
        res = client.post(
            "/api/flood/predict",
            files={"file": ("corrupt.tif", f, "image/tiff")},
            data={"source_name": "corrupt"},
        )

    assert res.status_code == 422
    assert res.json()["error"]["code"] == "INVALID_INPUT"


def test_wrong_channel_count_rejected(client: TestClient, tmp_path: Path):
    """Verify wrong channel counts return 422 INVALID_CHANNEL_COUNT."""
    bad_tif = tmp_path / "three_bands.tif"
    with rasterio.open(
        bad_tif,
        "w",
        driver="GTiff",
        height=16,
        width=16,
        count=3,
        dtype=rasterio.float32,
        crs="EPSG:4326",
        transform=from_origin(10, 10, 1, 1),
    ) as dst:
        dst.write(np.zeros((3, 16, 16), dtype=np.float32))

    # Flood needs 2 bands, got 3
    with open(bad_tif, "rb") as f:
        res = client.post(
            "/api/flood/predict",
            files={"file": ("three_bands.tif", f, "image/tiff")},
            data={"source_name": "three_bands"},
        )
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "INVALID_CHANNEL_COUNT"


def test_missing_crs_flood_rejected(client: TestClient, tmp_path: Path):
    """Verify non-georeferenced GeoTIFF is rejected on flood endpoint with 409."""
    no_crs_tif = tmp_path / "no_crs.tif"
    with rasterio.open(
        no_crs_tif,
        "w",
        driver="GTiff",
        height=16,
        width=16,
        count=2,
        dtype=rasterio.float32,
    ) as dst:
        dst.write(np.zeros((2, 16, 16), dtype=np.float32))

    with open(no_crs_tif, "rb") as f:
        res = client.post(
            "/api/flood/predict",
            files={"file": ("no_crs.tif", f, "image/tiff")},
            data={"source_name": "no_crs"},
        )
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "NOT_GEOREFERENCED"


def test_cross_endpoint_rejection(client: TestClient, tmp_path: Path):
    """Verify sending HDF5 to flood endpoint is rejected with 415."""
    h5_file = create_mock_landslide_hdf5(tmp_path / "patch.h5")

    with open(h5_file, "rb") as f:
        res = client.post(
            "/api/flood/predict",
            files={"file": ("patch.h5", f, "application/x-hdf5")},
            data={"source_name": "cross_test"},
        )
    assert res.status_code == 415
    assert res.json()["error"]["code"] == "UNSUPPORTED_FORMAT"


def test_missing_checkpoint_in_real_mode_no_row_created(
    client: TestClient,
    pipeline_db_session: Session,
    tmp_path: Path,
    monkeypatch,
):
    """Verify in real mode, missing checkpoint returns 503 and creates NO database row."""
    monkeypatch.setenv("MODEL_MODE", "real")
    monkeypatch.setenv("FLOOD_CHECKPOINT_PATH", "")
    get_settings.cache_clear()

    tif = create_mock_flood_geotiff(tmp_path / "flood.tif")

    with open(tif, "rb") as f:
        res = client.post(
            "/api/flood/predict",
            files={"file": ("flood.tif", f, "image/tiff")},
            data={"source_name": "missing_chk"},
        )

    assert res.status_code == 503
    assert res.json()["error"]["code"] == "MODEL_UNAVAILABLE"

    # CONTRACTS.md: Rejected inputs and unavailable models create no assessment row
    count = pipeline_db_session.query(AssessmentModel).count()
    assert count == 0


def test_inference_failure_records_failed_row(
    client: TestClient,
    pipeline_db_session: Session,
    tmp_path: Path,
    monkeypatch,
):
    """Verify inference exception creates a row marked 'failed' with error envelope."""
    chk_path = Path("models/best_unet_v2.pth").resolve()
    if not chk_path.exists():
        # In CI where model weights are not committed, mock loader so pipeline proceeds to inference
        monkeypatch.setattr(
            "backend.app.routes.predict.load_flood_model",
            lambda: object(),
        )
    else:
        monkeypatch.setenv("FLOOD_CHECKPOINT_PATH", str(chk_path))
        monkeypatch.setenv("FLOOD_MODEL_VERSION", "v2")

    get_settings.cache_clear()

    # Force predictor to raise an exception
    def broken_predictor(raster_input, threshold=None):
        raise RuntimeError("GPU Out Of Memory / Computational failure")

    monkeypatch.setattr(
        "backend.app.routes.predict.run_flood_prediction",
        broken_predictor,
    )

    tif = create_mock_flood_geotiff(tmp_path / "broken_inf.tif")

    with open(tif, "rb") as f:
        res = client.post(
            "/api/flood/predict",
            files={"file": ("broken_inf.tif", f, "image/tiff")},
            data={
                "source_name": "inference_fail",
                "acquisition_time": "2026-05-15T10:30:00Z",
            },
        )

    assert res.status_code == 500
    assert res.json()["error"]["code"] == "INFERENCE_FAILED"

    # Verify failed row is recorded
    row = pipeline_db_session.query(AssessmentModel).first()
    assert row is not None
    assert row.status == "failed"
    assert row.error_code == "INFERENCE_FAILED"
    assert "Computational failure" in (row.error_message or "")


def test_bad_predictor_output_contract_violator(
    client: TestClient,
    pipeline_db_session: Session,
    tmp_path: Path,
    monkeypatch,
):
    """Verify predictor output violating contract (bad mask values) creates failed row."""
    chk_path = Path("models/best_unet_v2.pth").resolve()
    if not chk_path.exists():
        pytest.skip("models/best_unet_v2.pth not found; skipping real_model test")

    monkeypatch.setenv("FLOOD_CHECKPOINT_PATH", str(chk_path))
    monkeypatch.setenv("FLOOD_MODEL_VERSION", "v2")
    get_settings.cache_clear()

    # Return invalid mask value 99
    def illegal_run_flood_prediction(raster_input, threshold=None):
        h, w = raster_input.height, raster_input.width
        raw_output = {
            "probability": np.zeros((h, w), dtype=np.float32),
            "mask": np.full((h, w), 99, dtype=np.uint8),  # 99 is illegal!
            "metadata": {"model_version": "illegal"},
        }
        res = validate_predictor_output(raw_output, expected_shape=(h, w))
        return res, "illegal", 0.5

    monkeypatch.setattr(
        "backend.app.routes.predict.run_flood_prediction",
        illegal_run_flood_prediction,
    )

    tif = create_mock_flood_geotiff(tmp_path / "illegal_contract.tif")

    with open(tif, "rb") as f:
        res = client.post(
            "/api/flood/predict",
            files={"file": ("illegal.tif", f, "image/tiff")},
            data={
                "source_name": "bad_contract",
                "acquisition_time": "2026-05-15T10:30:00Z",
            },
        )

    assert res.status_code == 500
    row = pipeline_db_session.query(AssessmentModel).first()
    assert row is not None
    assert row.status == "failed"
    assert "Allowed values are: 0 (background), 1 (hazard), 255" in (row.error_message or "")


def test_nan_handling_and_discounting(client: TestClient, tmp_path: Path, monkeypatch):
    """Verify NaN / nodata pixels are discounted from valid_pixel_count."""
    chk_path = Path("models/best_unet_v2.pth").resolve()
    if not chk_path.exists():
        pytest.skip("models/best_unet_v2.pth not found; skipping real_model test")

    monkeypatch.setenv("FLOOD_CHECKPOINT_PATH", str(chk_path))
    monkeypatch.setenv("FLOOD_MODEL_VERSION", "v2")
    get_settings.cache_clear()

    # Create 32x32 image where 4 pixels are nodata (-9999.0)
    tif = create_mock_flood_geotiff(tmp_path / "nan_test.tif", width=32, height=32, nodata=-9999.0)

    with open(tif, "rb") as f:
        res = client.post(
            "/api/flood/predict",
            files={"file": ("nan_test.tif", f, "image/tiff")},
            data={
                "source_name": "nan_test",
                "acquisition_time": "2026-05-15T10:30:00Z",
            },
        )

    assert res.status_code == 201
    data = res.json()
    summary = data["summary"]

    total_pixels = 32 * 32  # 1024
    # 4 pixels in corner are nodata
    assert summary["valid_pixel_count"] == total_pixels - 4
    assert summary["hazard_pixel_count"] <= summary["valid_pixel_count"]


def test_system_info_reports_unavailable_mode(client: TestClient, monkeypatch):
    """Verify /api/system/info (team only) reports unavailable cleanly when without checkpoints."""
    monkeypatch.setenv("FLOOD_CHECKPOINT_PATH", "/secret/internal/flood.pt")
    monkeypatch.setenv("LANDSLIDE_CHECKPOINT_PATH", "")
    get_settings.cache_clear()

    team_key = get_settings().TEAM_API_KEY
    res = client.get("/api/system/info", headers={"X-Team-Key": team_key})
    assert res.status_code == 200
    data = res.json()
    assert data["models"]["flood"]["status"] == "unavailable"
    assert "/secret/internal/flood.pt" not in data["models"]["flood"]["reason"]
    assert data["models"]["landslide"]["status"] == "unavailable"


def test_flood_invalid_band_order_rejected(client: TestClient, tmp_path: Path):
    """Verify that GeoTIFF with reversed band descriptions ('VH', 'VV') is rejected."""
    tif = tmp_path / "reversed_bands.tif"
    transform = from_origin(748000.0, 2573000.0, 20.0, 20.0)
    data = np.full((32, 32), -15.0, dtype=np.float32)

    with rasterio.open(
        tif,
        "w",
        driver="GTiff",
        height=32,
        width=32,
        count=2,
        dtype=rasterio.float32,
        crs="EPSG:32643",
        transform=transform,
    ) as dst:
        dst.write(data, 1)
        dst.write(data, 2)
        dst.descriptions = ("VH", "VV")

    with open(tif, "rb") as f:
        res = client.post(
            "/api/flood/predict",
            files={"file": ("reversed_bands.tif", f, "image/tiff")},
            data={"source_name": "reversed_test"},
        )
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "INVALID_INPUT"
    assert "Expected Sentinel-1 bands in VV, VH order" in res.json()["error"]["message"]


def test_flood_valid_band_order_accepted(client: TestClient, tmp_path: Path, monkeypatch):
    """Verify that GeoTIFF with explicit ('VV', 'VH') band descriptions is accepted."""
    chk_path = Path("models/best_unet_v2.pth").resolve()
    if not chk_path.exists():
        pytest.skip("models/best_unet_v2.pth not found; skipping real_model test")

    monkeypatch.setenv("FLOOD_CHECKPOINT_PATH", str(chk_path))
    monkeypatch.setenv("FLOOD_MODEL_VERSION", "v2")
    get_settings.cache_clear()
    tif = tmp_path / "valid_bands.tif"
    transform = from_origin(748000.0, 2573000.0, 20.0, 20.0)
    data = np.full((32, 32), -15.0, dtype=np.float32)

    with rasterio.open(
        tif,
        "w",
        driver="GTiff",
        height=32,
        width=32,
        count=2,
        dtype=rasterio.float32,
        crs="EPSG:32643",
        transform=transform,
    ) as dst:
        dst.write(data, 1)
        dst.write(data, 2)
        dst.descriptions = ("VV", "VH")

    with open(tif, "rb") as f:
        res = client.post(
            "/api/flood/predict",
            files={"file": ("valid_bands.tif", f, "image/tiff")},
            data={
                "source_name": "valid_desc_test",
                "acquisition_time": "2026-05-15T10:30:00Z",
            },
        )
    assert res.status_code == 201


@pytest.mark.real_model
def test_flood_real_model_padding_and_tiling(client: TestClient, tmp_path: Path, monkeypatch):
    """Verify real flood U-Net model handles sub-512 with NaN padding and >512 with tiling."""
    chk_path = Path("models/best_unet_v2.pth")
    if not chk_path.exists():
        pytest.skip("models/best_unet_v2.pth not found; skipping real_model test")

    monkeypatch.setenv("MODEL_MODE", "real")
    monkeypatch.setenv("FLOOD_CHECKPOINT_PATH", str(chk_path))
    monkeypatch.setenv("FLOOD_MODEL_VERSION", "v2")
    get_settings.cache_clear()

    # 1. Test sub-512 (128x128)
    sub512_tif = create_mock_flood_geotiff(tmp_path / "sub512.tif", width=128, height=128)
    with open(sub512_tif, "rb") as f:
        res1 = client.post(
            "/api/flood/predict",
            files={"file": ("sub512.tif", f, "image/tiff")},
            data={
                "source_name": "sub512_run",
                "acquisition_time": "2026-05-15T10:30:00Z",
            },
        )
    assert res1.status_code == 201
    data1 = res1.json()
    assert data1["status"] == "completed"
    assert data1["summary"]["threshold"] == 0.35  # v2 threshold
    assert data1["summary"]["valid_pixel_count"] == 128 * 128 - 4

    # 2. Test tiled (>512, 600x600)
    tiled_tif = create_mock_flood_geotiff(tmp_path / "tiled.tif", width=600, height=600)
    with open(tiled_tif, "rb") as f:
        res2 = client.post(
            "/api/flood/predict",
            files={"file": ("tiled.tif", f, "image/tiff")},
            data={
                "source_name": "tiled_run",
                "acquisition_time": "2026-05-15T10:30:00Z",
            },
        )
    assert res2.status_code == 201
    data2 = res2.json()
    assert data2["status"] == "completed"
    assert data2["summary"]["valid_pixel_count"] == 600 * 600 - 4
