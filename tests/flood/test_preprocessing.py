"""Tests for Sentinel-1 preprocessing."""

import numpy as np
import pytest

from flood.preprocessing.sentinel1 import preprocess_sentinel1


def test_output_shapes_and_dtypes():
    image = np.full((2, 64, 64), -15.0, dtype=np.float32)

    model_input, valid_mask = preprocess_sentinel1(image)

    assert model_input.shape == (3, 64, 64)
    assert valid_mask.shape == (64, 64)
    assert model_input.dtype == np.float32
    assert valid_mask.dtype == bool


def test_validity_channel():
    image = np.full((2, 32, 32), -15.0, dtype=np.float32)

    model_input, valid_mask = preprocess_sentinel1(image)

    assert np.all(model_input[2] == 1.0)
    assert valid_mask.all()


def test_invalid_pixels_are_handled():
    image = np.full((2, 32, 32), -15.0, dtype=np.float32)

    image[0, 5, 5] = np.nan
    image[1, 10, 10] = np.inf

    model_input, valid_mask = preprocess_sentinel1(image)

    assert not valid_mask[5, 5]
    assert not valid_mask[10, 10]

    assert np.all(model_input[:, 5, 5] == 0.0)
    assert np.all(model_input[:, 10, 10] == 0.0)


def test_external_validity_mask():
    image = np.full((2, 32, 32), -15.0, dtype=np.float32)

    external_mask = np.ones((32, 32), dtype=bool)
    external_mask[8, 8] = False

    model_input, valid_mask = preprocess_sentinel1(
        image,
        validity_mask=external_mask,
    )

    assert not valid_mask[8, 8]
    assert np.all(model_input[:, 8, 8] == 0.0)


def test_normalization_is_finite():
    image = np.full((2, 32, 32), -15.0, dtype=np.float32)

    model_input, _ = preprocess_sentinel1(image)

    assert np.isfinite(model_input).all()


def test_invalid_band_count():
    image = np.zeros((3, 32, 32), dtype=np.float32)

    with pytest.raises(ValueError):
        preprocess_sentinel1(image)


def test_invalid_image_dimensions():
    image = np.zeros((32, 32), dtype=np.float32)

    with pytest.raises(ValueError):
        preprocess_sentinel1(image)


def test_invalid_validity_mask_dimensions():
    image = np.zeros((2, 32, 32), dtype=np.float32)
    validity_mask = np.ones((16, 16), dtype=bool)

    with pytest.raises(ValueError):
        preprocess_sentinel1(image, validity_mask)
