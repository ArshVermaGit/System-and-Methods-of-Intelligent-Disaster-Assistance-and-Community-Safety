"""Tests for NIRVYX flood model configuration."""

import pytest

from flood.config import FloodConfig


def test_default_configuration():
    config = FloodConfig()

    assert config.model_version == "v2"
    assert config.device == "cpu"
    assert config.prediction_threshold == 0.35
    assert config.model_name == "NIRVYX-U-Net-V2"


def test_v1_configuration():
    config = FloodConfig(model_version="v1")

    assert config.model_name == "NIRVYX-U-Net-V1"
    assert config.prediction_threshold == 0.45


def test_custom_threshold():
    config = FloodConfig(threshold=0.60)

    assert config.prediction_threshold == 0.60


@pytest.mark.parametrize("threshold", [-0.1, 1.1])
def test_invalid_threshold(threshold):
    with pytest.raises(ValueError):
        FloodConfig(threshold=threshold)


def test_invalid_model_version():
    with pytest.raises(ValueError):
        FloodConfig(model_version="v3")


def test_invalid_device():
    with pytest.raises(ValueError):
        FloodConfig(device="tpu")
