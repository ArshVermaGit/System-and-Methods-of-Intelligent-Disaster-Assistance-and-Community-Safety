"""Tests for NIRVYX flood checkpoint loading."""

import pytest
import torch

from flood.config import FloodConfig
from flood.models.loader import load_flood_model
from flood.models.unet import UNet


@pytest.fixture
def temporary_checkpoint(tmp_path):
    """Create a temporary checkpoint using the actual U-Net architecture."""

    model = UNet(in_channels=3, num_classes=2)

    checkpoint = {
        "epoch": 5,
        "model_state_dict": model.state_dict(),
        "optimizer_state_dict": {},
        "validation_iou": 0.62,
        "validation_dice": 0.76,
    }

    checkpoint_path = tmp_path / "temporary_model.pth"

    torch.save(checkpoint, checkpoint_path)

    return checkpoint_path


def test_valid_checkpoint_loads(temporary_checkpoint):
    config = FloodConfig(
        model_version="v2",
        checkpoint_path=temporary_checkpoint,
        device="cpu",
    )

    model, metadata = load_flood_model(config)

    assert isinstance(model, UNet)
    assert model.training is False
    assert metadata["model_name"] == "NIRVYX-U-Net-V2"
    assert metadata["model_version"] == "v2"
    assert metadata["epoch"] == 5
    assert metadata["validation_iou"] == 0.62
    assert metadata["validation_dice"] == 0.76


def test_model_architecture_output_shape(temporary_checkpoint):
    config = FloodConfig(
        checkpoint_path=temporary_checkpoint,
        device="cpu",
    )

    model, _ = load_flood_model(config)

    sample = torch.randn(1, 3, 512, 512)

    with torch.inference_mode():
        output = model(sample)

    assert output.shape == (1, 2, 512, 512)


def test_missing_checkpoint_raises_error(tmp_path):
    missing_path = tmp_path / "missing.pth"

    config = FloodConfig(
        checkpoint_path=missing_path,
        device="cpu",
    )

    with pytest.raises(FileNotFoundError):
        load_flood_model(config)


def test_checkpoint_without_state_dict_is_rejected(tmp_path):
    checkpoint_path = tmp_path / "invalid.pth"

    torch.save(
        {"epoch": 1},
        checkpoint_path,
    )

    config = FloodConfig(
        checkpoint_path=checkpoint_path,
        device="cpu",
    )

    with pytest.raises(ValueError, match="model_state_dict"):
        load_flood_model(config)


def test_checkpoint_with_incompatible_weights_is_rejected(tmp_path):
    checkpoint_path = tmp_path / "incompatible.pth"

    torch.save(
        {"model_state_dict": {"invalid.weight": torch.randn(2, 2)}},
        checkpoint_path,
    )

    config = FloodConfig(
        checkpoint_path=checkpoint_path,
        device="cpu",
    )

    with pytest.raises(RuntimeError):
        load_flood_model(config)


def test_checkpoint_path_is_expanded(temporary_checkpoint):
    config = FloodConfig(
        checkpoint_path=temporary_checkpoint,
        device="cpu",
    )

    _, metadata = load_flood_model(config)

    assert metadata["checkpoint"] == str(temporary_checkpoint.resolve())
