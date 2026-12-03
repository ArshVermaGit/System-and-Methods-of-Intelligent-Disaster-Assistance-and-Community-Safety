"""Tests for hazard validation, ML pipelines, and local CLI publish_observation workflow."""

from datetime import datetime, timezone
from pathlib import Path
from typing import Generator

import h5py
import numpy as np
import pytest
import rasterio
from rasterio.transform import from_origin
from sqlalchemy import text
from sqlalchemy.orm import Session

from backend.app.core.config import get_settings
from backend.app.core.errors import (
    InvalidChannelCountError,
    InvalidInputError,
    ModelUnavailableError,
    NotGeoreferencedError,
    UnsupportedFormatError,
)
from backend.app.database.models import AssessmentModel
from backend.app.database.session import get_db_sessionmaker
from backend.app.services.contracts import validate_predictor_output
from backend.app.services.flood_service import load_flood_model, run_flood_prediction
from backend.app.services.input_validation import validate_flood_input, validate_landslide_input
from backend.app.services.landslide_service import load_landslide_model
from scripts.publish_observation import (
    import_and_process,
    list_observations,
    set_publication_status,
)
from tests.backend.test_database import get_verified_test_db_url


@pytest.fixture(scope="function")
def pipeline_db_session() -> Generator[Session, None, None]:
    """Provide an isolated database session connected to disaster_test_db."""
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


def create_mock_flood_geotiff(
    path: Path, width: int = 32, height: int = 32, nodata: float = -9999.0
) -> Path:
    """Create synthetic 2-band GeoTIFF with UTM 43N CRS."""
    transform = from_origin(748000.0, 2573000.0, 20.0, 20.0)
    crs = "EPSG:32643"

    vv = np.full((height, width), -12.0, dtype=np.float32)
    vh = np.full((height, width), -18.0, dtype=np.float32)
    vv[10:20, 10:20] = -24.0
    vh[10:20, 10:20] = -29.0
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
    path.parent.mkdir(parents=True, exist_ok=True)
    with rasterio.open(
        path,
        "w",
        driver="GTiff",
        height=height,
        width=width,
        count=14,
        dtype=rasterio.float32,
        crs="EPSG:32643",
        transform=transform,
        nodata=-9999.0,
    ) as dst:
        for idx in range(1, 15):
            dst.write(np.full((height, width), float(idx) * 2.0, dtype=np.float32), idx)
    return path


def create_mock_landslide_hdf5(path: Path) -> Path:
    """Create synthetic Landslide4Sense HDF5 patch."""
    path.parent.mkdir(parents=True, exist_ok=True)
    patch = np.random.uniform(0.1, 0.9, size=(64, 64, 14)).astype(np.float32)
    with h5py.File(path, "w") as h5f:
        h5f.create_dataset("img", data=patch)
    return path


def test_landslide_model_unavailable_raises_error(tmp_path: Path, monkeypatch):
    """Verify landslide model remains disconnected and raises ModelUnavailableError."""
    monkeypatch.setenv("LANDSLIDE_CHECKPOINT_PATH", "")
    get_settings.cache_clear()

    tif_path = create_mock_landslide_geotiff(tmp_path / "landslide.tif")
    validated_tif = validate_landslide_input(tif_path)
    assert validated_tif.channels == 14

    h5_path = create_mock_landslide_hdf5(tmp_path / "patch.h5")
    validated_h5 = validate_landslide_input(h5_path)
    assert validated_h5.channels == 14
    assert validated_h5.is_georeferenced is False

    with pytest.raises(ModelUnavailableError, match="not yet available"):
        load_landslide_model()


def test_corrupt_file_rejected(tmp_path: Path):
    """Verify corrupt raster file raises InvalidInputError."""
    corrupt_file = tmp_path / "corrupt.tif"
    corrupt_file.write_bytes(b"NOT_A_VALID_TIFF_CONTENT")
    with pytest.raises(InvalidInputError):
        validate_flood_input(corrupt_file)


def test_wrong_channel_count_rejected(tmp_path: Path):
    """Verify wrong channel counts raise InvalidChannelCountError."""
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

    with pytest.raises(InvalidChannelCountError):
        validate_flood_input(bad_tif)


def test_missing_crs_flood_rejected(tmp_path: Path):
    """Verify non-georeferenced GeoTIFF raises NotGeoreferencedError for flood."""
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

    with pytest.raises(NotGeoreferencedError):
        validate_flood_input(no_crs_tif)


def test_cross_format_hdf5_flood_rejected(tmp_path: Path):
    """Verify sending HDF5 to flood validation raises UnsupportedFormatError."""
    h5_file = create_mock_landslide_hdf5(tmp_path / "patch.h5")
    with pytest.raises(UnsupportedFormatError):
        validate_flood_input(h5_file)


def test_missing_checkpoint_raises_model_unavailable(monkeypatch):
    """Verify missing flood checkpoint raises ModelUnavailableError cleanly."""
    monkeypatch.setenv("FLOOD_CHECKPOINT_PATH", "/secret/internal/flood.pt")
    get_settings.cache_clear()
    try:
        with pytest.raises(ModelUnavailableError):
            load_flood_model()
    finally:
        get_settings.cache_clear()


def test_bad_predictor_output_contract_violator():
    """Verify predictor output violating contract (bad mask values) raises InferenceFailedError."""
    from backend.app.core.errors import InferenceFailedError

    raw_output = {
        "probability": np.zeros((16, 16), dtype=np.float32),
        "mask": np.full((16, 16), 99, dtype=np.uint8),
        "metadata": {"model_version": "illegal"},
    }
    with pytest.raises(InferenceFailedError, match="Allowed values are: 0"):
        validate_predictor_output(raw_output, expected_shape=(16, 16))


def test_flood_invalid_band_order_rejected(tmp_path: Path):
    """Verify GeoTIFF with reversed band descriptions ('VH', 'VV') is rejected."""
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

    with pytest.raises(InvalidInputError, match="Expected Sentinel-1 bands in VV, VH order"):
        validate_flood_input(tif)


@pytest.mark.real_model
def test_flood_real_model_padding_and_tiling(tmp_path: Path, monkeypatch):
    """Verify real flood U-Net model handles sub-512 with NaN padding and >512 with tiling."""
    chk_path = Path("models/best_unet_v2.pth")
    if not chk_path.exists():
        pytest.skip("models/best_unet_v2.pth not found; skipping real_model test")

    monkeypatch.setenv("FLOOD_CHECKPOINT_PATH", str(chk_path))
    monkeypatch.setenv("FLOOD_MODEL_VERSION", "v2")
    get_settings.cache_clear()

    try:
        sub512_tif = create_mock_flood_geotiff(tmp_path / "sub512.tif", width=128, height=128)
        sub_input = validate_flood_input(sub512_tif)
        sub_pred, version, threshold = run_flood_prediction(sub_input)
        assert version == "v2"
        assert threshold == 0.35
        assert int(np.sum(sub_pred.mask != 255)) == 128 * 128 - 4

        tiled_tif = create_mock_flood_geotiff(tmp_path / "tiled.tif", width=600, height=600)
        tiled_input = validate_flood_input(tiled_tif)
        tiled_pred, _, _ = run_flood_prediction(tiled_input)
        assert int(np.sum(tiled_pred.mask != 255)) == 600 * 600 - 4
    finally:
        get_settings.cache_clear()


@pytest.mark.db
def test_cli_publish_observation_end_to_end(
    pipeline_db_session: Session,
    tmp_path: Path,
    monkeypatch,
):
    """Verify local CLI publish_observation.py imports, processes, lists, and publishes."""
    chk_path = Path("models/best_unet_v2.pth").resolve()
    if not chk_path.exists():
        pytest.skip("models/best_unet_v2.pth not found; skipping real_model test")

    monkeypatch.setenv("FLOOD_CHECKPOINT_PATH", str(chk_path))
    monkeypatch.setenv("FLOOD_MODEL_VERSION", "v2")
    get_settings.cache_clear()

    try:
        tif_path = create_mock_flood_geotiff(tmp_path / "cli_flood.tif")
        created = import_and_process(
            db=pipeline_db_session,
            file_path=tif_path,
            source_name="CLI_Sentinel1_Bhopal",
            acquisition_time=datetime(2026, 8, 14, 6, 30, tzinfo=timezone.utc),
            area_id="bhopal",
        )
        assert created.status == "completed"
        assert created.publication_status == "pending_review"
        assert len(list_observations(pipeline_db_session, "pending_review")) == 1

        published = set_publication_status(pipeline_db_session, created.assessment_id, "published")
        assert published.publication_status == "published"
        assert len(list_observations(pipeline_db_session, "published")) == 1
        assert pipeline_db_session.query(AssessmentModel).count() == 1
    finally:
        get_settings.cache_clear()
