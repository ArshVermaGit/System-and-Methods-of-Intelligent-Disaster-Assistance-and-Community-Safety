"""Tests for geospatial flood prediction outputs."""

import json

import numpy as np
import rasterio
from affine import Affine
from PIL import Image

from flood.inference.output_writer import save_prediction_outputs


def create_sample_result():
    height = width = 64

    valid = np.ones((height, width), dtype=bool)
    valid[0:5, 0:5] = False

    mask = np.zeros((height, width), dtype=np.uint8)
    mask[10:30, 10:30] = 1
    mask[~valid] = 255

    probability = np.full(
        (height, width),
        0.15,
        dtype=np.float32,
    )
    probability[mask == 1] = 0.85
    probability[~valid] = np.nan

    transform = Affine(
        0.0001,
        0,
        -65.2,
        0,
        -0.0001,
        -14.2,
    )

    profile = {
        "driver": "GTiff",
        "height": height,
        "width": width,
        "count": 2,
        "dtype": "float32",
        "crs": "EPSG:4326",
        "transform": transform,
        "nodata": np.nan,
    }

    return {
        "mask": mask,
        "probability": probability,
        "valid_mask": valid,
        "width": width,
        "height": height,
        "model": {
            "model_name": "NIRVYX-U-Net-V2",
            "model_version": "v2",
            "threshold": 0.35,
        },
        "geospatial": {
            "crs": "EPSG:4326",
            "transform": tuple(transform),
            "profile": profile,
            "input_path": "/sample/input.tif",
        },
    }


def test_all_output_files_are_created(tmp_path):
    result = create_sample_result()

    image = np.full(
        (2, 64, 64),
        -15.0,
        dtype=np.float32,
    )

    outputs = save_prediction_outputs(
        result,
        tmp_path,
        image,
    )

    assert all(path.is_file() for path in outputs.values())


def test_mask_georeferencing_and_values(tmp_path):
    result = create_sample_result()

    image = np.full((2, 64, 64), -15.0, dtype=np.float32)

    outputs = save_prediction_outputs(result, tmp_path, image)

    with rasterio.open(outputs["mask"]) as src:
        mask = src.read(1)

        assert src.crs.to_string() == "EPSG:4326"
        assert src.transform == Affine(*result["geospatial"]["transform"])
        assert src.nodata == 255
        assert set(np.unique(mask)).issubset({0, 1, 255})


def test_probability_georeferencing_and_nodata(tmp_path):
    result = create_sample_result()

    image = np.full((2, 64, 64), -15.0, dtype=np.float32)

    outputs = save_prediction_outputs(result, tmp_path, image)

    with rasterio.open(outputs["probability"]) as src:
        probability = src.read(1)

        assert src.crs.to_string() == "EPSG:4326"
        assert src.nodata is not None
        assert np.isnan(src.nodata)
        assert np.isnan(probability[result["mask"] == 255]).all()


def test_overlay_dimensions_and_format(tmp_path):
    result = create_sample_result()

    image = np.full((2, 64, 64), -15.0, dtype=np.float32)

    outputs = save_prediction_outputs(result, tmp_path, image)

    with Image.open(outputs["overlay"]) as overlay:
        assert overlay.size == (64, 64)
        assert overlay.mode == "RGB"
        assert overlay.format == "PNG"


def test_metadata_contents(tmp_path):
    result = create_sample_result()

    image = np.full((2, 64, 64), -15.0, dtype=np.float32)

    outputs = save_prediction_outputs(result, tmp_path, image)

    metadata = json.loads(outputs["metadata"].read_text(encoding="utf-8"))

    assert metadata["model_name"] == "NIRVYX-U-Net-V2"
    assert metadata["model_version"] == "v2"
    assert metadata["threshold"] == 0.35
    assert metadata["crs"] == "EPSG:4326"
    assert "input_path" not in metadata
    assert "/sample/input.tif" not in json.dumps(metadata)
    assert metadata["valid_pixels"] == int(result["valid_mask"].sum())
    assert metadata["invalid_pixels"] == int((~result["valid_mask"]).sum())
    assert metadata["predicted_water_pixels"] == 400
    assert metadata["outputs"]["mask"] == "mask.tif"


def test_invalid_pixels_are_black_in_overlay(tmp_path):
    result = create_sample_result()

    image = np.full((2, 64, 64), -15.0, dtype=np.float32)

    outputs = save_prediction_outputs(result, tmp_path, image)

    with Image.open(outputs["overlay"]) as overlay:
        pixels = np.asarray(overlay)

        assert np.all(pixels[~result["valid_mask"]] == 0)
