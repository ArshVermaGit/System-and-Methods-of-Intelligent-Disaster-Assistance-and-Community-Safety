"""Tests for NIRVYX flood inference."""

import numpy as np
import pytest
import torch

from flood.config import FloodConfig
from flood.inference.predictor import FloodPredictor
from flood.models.unet import UNet


@pytest.fixture
def predictor(tmp_path):
    """Create a predictor using a temporary U-Net checkpoint."""

    model = UNet(in_channels=3, num_classes=2)

    checkpoint_path = tmp_path / "test_model.pth"

    torch.save(
        {"model_state_dict": model.state_dict()},
        checkpoint_path,
    )

    config = FloodConfig(
        model_version="v2",
        checkpoint_path=checkpoint_path,
        device="cpu",
    )

    return FloodPredictor(config)


def test_prediction_output_shapes(predictor):
    image = np.full((2, 512, 512), -15.0, dtype=np.float32)

    result = predictor.predict_array(image)

    assert result["probability"].shape == (512, 512)
    assert result["mask"].shape == (512, 512)
    assert result["valid_mask"].shape == (512, 512)


def test_probability_range(predictor):
    image = np.full((2, 512, 512), -15.0, dtype=np.float32)

    result = predictor.predict_array(image)

    probabilities = result["probability"][result["valid_mask"]]

    assert np.isfinite(probabilities).all()
    assert np.all(probabilities >= 0.0)
    assert np.all(probabilities <= 1.0)


def test_invalid_pixels_are_preserved(predictor):
    image = np.full((2, 512, 512), -15.0, dtype=np.float32)

    image[0, 10, 10] = np.nan

    result = predictor.predict_array(image)

    assert result["mask"][10, 10] == 255
    assert np.isnan(result["probability"][10, 10])
    assert not result["valid_mask"][10, 10]


def test_external_validity_mask(predictor):
    image = np.full((2, 512, 512), -15.0, dtype=np.float32)

    validity_mask = np.ones((512, 512), dtype=bool)
    validity_mask[20, 20] = False

    result = predictor.predict_array(
        image,
        validity_mask=validity_mask,
    )

    assert result["mask"][20, 20] == 255
    assert np.isnan(result["probability"][20, 20])


def test_incorrect_dimensions_are_rejected(predictor):
    image = np.full((2, 256, 256), -15.0, dtype=np.float32)

    with pytest.raises(ValueError, match="512x512"):
        predictor.predict_array(image)


def test_prediction_uses_configured_threshold(predictor):
    assert predictor.config.prediction_threshold == 0.35

    image = np.full((2, 512, 512), -15.0, dtype=np.float32)

    result = predictor.predict_array(image)

    valid = result["valid_mask"]
    expected = (result["probability"][valid] >= 0.35).astype(np.uint8)

    assert np.array_equal(result["mask"][valid], expected)
