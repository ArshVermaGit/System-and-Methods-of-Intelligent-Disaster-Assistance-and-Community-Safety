"""Tests for Phase 3: Flood Model Correctness, Input Validation, and Geospatial Outputs.

Verifies:
1. Rejection of linear power backscatter (dB required).
2. Rejection of mostly-invalid scenes (< 10% valid pixels).
3. Usable data percentage calculation (nodata never counted as dry land).
4. Permanent water baseline separation via JRC Global Surface Water.
5. Dynamic per-scene UTM projection east and west of UTM Zone 43 (e.g., Zone 42, 43, 44, 45).
"""

from pathlib import Path

import geopandas as gpd
import numpy as np
import pytest
import rasterio
from rasterio.transform import from_bounds
from shapely.geometry import box

from backend.app.core.errors import InvalidInputError
from backend.app.services.contracts import PredictionResult
from backend.app.services.geospatial.outputs import (
    _compute_utm_area_m2,
    generate_assessment_outputs,
)
from backend.app.services.input_validation import ValidatedRasterInput, validate_flood_input


@pytest.fixture
def temp_raster_dir(tmp_path: Path) -> Path:
    raster_dir = tmp_path / "rasters"
    raster_dir.mkdir(parents=True, exist_ok=True)
    return raster_dir


def create_mock_geotiff(
    path: Path,
    data: np.ndarray,
    crs: str = "EPSG:32643",
    bounds: tuple = (748000.0, 2570440.0, 750560.0, 2573000.0),
    nodata: float = -9999.0,
    descriptions: tuple = ("VV", "VH"),
) -> Path:
    """Helper to generate a 2-band GeoTIFF test fixture."""
    count, height, width = data.shape
    transform = from_bounds(*bounds, width, height)

    with rasterio.open(
        path,
        "w",
        driver="GTiff",
        height=height,
        width=width,
        count=count,
        dtype=np.float32,
        crs=crs,
        transform=transform,
        nodata=nodata,
    ) as dst:
        dst.write(data.astype(np.float32))
        dst.descriptions = descriptions

    return path


def test_reject_linear_power_backscatter(temp_raster_dir: Path):
    """Sentinel-1 input with linear power backscatter (values >= 0) must be rejected."""
    # Linear power values: 0.01 to 0.2
    linear_data = np.random.uniform(0.01, 0.25, size=(2, 64, 64)).astype(np.float32)
    tif_path = temp_raster_dir / "linear_power.tif"
    create_mock_geotiff(tif_path, linear_data)

    with pytest.raises(InvalidInputError) as exc_info:
        validate_flood_input(tif_path)

    err_msg = str(exc_info.value.message).lower()
    assert "linear power" in err_msg
    assert "decibels" in err_msg or "db" in err_msg


def test_accept_decibel_backscatter(temp_raster_dir: Path):
    """Sentinel-1 input with backscatter in dB (-35 to 0 dB) must pass validation."""
    db_data = np.random.uniform(-25.0, -5.0, size=(2, 64, 64)).astype(np.float32)
    tif_path = temp_raster_dir / "valid_db.tif"
    create_mock_geotiff(tif_path, db_data)

    validated = validate_flood_input(tif_path)
    assert validated.channels == 2
    assert validated.is_georeferenced is True
    assert validated.width == 64
    assert validated.height == 64


def test_reject_mostly_invalid_scene(temp_raster_dir: Path):
    """Scenes with < 10% valid data must be rejected with clear error."""
    # 95% NaN, 5% valid data
    data = np.full((2, 64, 64), np.nan, dtype=np.float32)
    data[:, :4, :4] = -15.0  # 16 pixels out of 4096 = 0.39% valid
    tif_path = temp_raster_dir / "mostly_invalid.tif"
    create_mock_geotiff(tif_path, data)

    with pytest.raises(InvalidInputError) as exc_info:
        validate_flood_input(tif_path)

    err_msg = str(exc_info.value.message).lower()
    assert "insufficient valid data" in err_msg or "minimum 10%" in err_msg


def test_dynamic_utm_crs_east_and_west_of_zone_43():
    """UTM area calculation must dynamically select UTM zones east and west of Zone 43."""
    # Zone 42 (Gujarat / Rajasthan, lon ~69.5 deg E)
    box_zone42 = box(69.0, 23.0, 70.0, 24.0)
    gdf_42 = gpd.GeoDataFrame(geometry=[box_zone42], crs="EPSG:4326")
    assert gdf_42.estimate_utm_crs().to_string() == "EPSG:32642"
    area_42, _ = _compute_utm_area_m2([box_zone42], crs="EPSG:4326")
    assert area_42 is not None and area_42 > 0

    # Zone 43 (Bhopal, lon ~77.4 deg E)
    box_zone43 = box(77.0, 23.0, 78.0, 24.0)
    gdf_43 = gpd.GeoDataFrame(geometry=[box_zone43], crs="EPSG:4326")
    assert gdf_43.estimate_utm_crs().to_string() == "EPSG:32643"
    area_43, _ = _compute_utm_area_m2([box_zone43], crs="EPSG:4326")
    assert area_43 is not None and area_43 > 0

    # Zone 44 (Chhattisgarh / Andhra, lon ~82 deg E)
    box_zone44 = box(81.5, 23.0, 82.5, 24.0)
    gdf_44 = gpd.GeoDataFrame(geometry=[box_zone44], crs="EPSG:4326")
    assert gdf_44.estimate_utm_crs().to_string() == "EPSG:32644"
    area_44, _ = _compute_utm_area_m2([box_zone44], crs="EPSG:4326")
    assert area_44 is not None and area_44 > 0

    # Zone 45 (West Bengal, lon ~88 deg E)
    box_zone45 = box(87.5, 23.0, 88.5, 24.0)
    gdf_45 = gpd.GeoDataFrame(geometry=[box_zone45], crs="EPSG:4326")
    assert gdf_45.estimate_utm_crs().to_string() == "EPSG:32645"
    area_45, _ = _compute_utm_area_m2([box_zone45], crs="EPSG:4326")
    assert area_45 is not None and area_45 > 0


def test_usable_data_percent_and_permanent_water_separation(temp_raster_dir: Path):
    """Outputs must calculate usable data percentage and separate permanent water."""
    height, width = 64, 64
    total_pixels = height * width

    # Create dummy mask:
    # 0 = dry, 1 = detected water, 255 = no-data
    mask = np.zeros((height, width), dtype=np.uint8)
    mask[:16, :16] = 1  # 256 water pixels
    mask[48:, 48:] = 255  # 256 no-data pixels

    prob = np.full((height, width), 0.1, dtype=np.float32)
    prob[:16, :16] = 0.9
    prob[48:, 48:] = np.nan

    pred_res = PredictionResult(
        probability=prob,
        mask=mask,
        metadata={"model_name": "NIRVYX-U-Net-V2", "threshold": 0.35, "model_version": "v2"},
    )

    bounds = (748000.0, 2570440.0, 750560.0, 2573000.0)
    transform = from_bounds(*bounds, width, height)
    val_input = ValidatedRasterInput(
        image=np.zeros((2, height, width), dtype=np.float32),
        channels=2,
        height=height,
        width=width,
        crs="EPSG:32643",
        transform=transform,
        bounds=(77.4235, 23.2241, 77.4489, 23.2476),
        is_georeferenced=True,
        format="GeoTIFF",
        footprint_geojson=None,
    )

    artifacts = generate_assessment_outputs(
        assessment_id="test-phase3-output",
        hazard_type="flood",
        validated_input=val_input,
        prediction=pred_res,
        threshold=0.35,
    )

    summary = artifacts.summary
    assert summary["total_pixel_count"] == total_pixels
    assert summary["valid_pixel_count"] == total_pixels - 256
    assert summary["usable_data_percent"] == round(((total_pixels - 256) / total_pixels) * 100, 2)
    assert summary["usable_data_percent"] < 100.0

    # Ensure separate reporting of water components
    assert "all_water_pixels" in summary
    assert "permanent_water_pixels" in summary
    assert "inundated_water_pixels" in summary
    assert summary["all_water_pixels"] == 256
    assert summary["all_water_pixels"] == (
        summary["permanent_water_pixels"] + summary["inundated_water_pixels"]
    )
    assert summary["permanent_water_attribution"] == "Source: EC JRC/Google (Pekel et al. 2016)"
    assert summary["permanent_water_threshold"] == 80
