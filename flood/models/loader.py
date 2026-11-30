"""Checkpoint loading utilities for NIRVYX flood segmentation."""

from pathlib import Path

import torch

from flood.config import INPUT_CHANNELS, NUM_CLASSES, FloodConfig
from flood.models.unet import UNet


def load_flood_model(
    config: FloodConfig,
) -> tuple[UNet, dict]:
    """
    Load a trained flood segmentation model.

    Args:
        config: Runtime model configuration.

    Returns:
        model: Loaded U-Net in evaluation mode.
        checkpoint_info: Metadata from the selected checkpoint.
    """

    if config.checkpoint_path is None:
        raise ValueError("A checkpoint path must be provided in FloodConfig.")

    checkpoint_path = Path(config.checkpoint_path).expanduser()

    if not checkpoint_path.is_file():
        raise FileNotFoundError(f"Flood checkpoint not found: {checkpoint_path}")

    if config.device == "cuda" and not torch.cuda.is_available():
        raise RuntimeError("CUDA was requested but is not available.")

    device = torch.device(config.device)

    checkpoint = torch.load(
        checkpoint_path,
        map_location=device,
        weights_only=True,
    )

    if not isinstance(checkpoint, dict):
        raise ValueError("Invalid checkpoint format.")

    state_dict = checkpoint.get("model_state_dict")

    if not isinstance(state_dict, dict):
        raise ValueError("Checkpoint does not contain model_state_dict.")

    model = UNet(
        in_channels=INPUT_CHANNELS,
        num_classes=NUM_CLASSES,
    )

    model.load_state_dict(state_dict, strict=True)

    model.to(device)
    model.eval()

    checkpoint_info = {
        "model_name": config.model_name,
        "model_version": config.model_version,
        "checkpoint": str(checkpoint_path.resolve()),
        "epoch": checkpoint.get("epoch"),
        "validation_iou": checkpoint.get("validation_iou"),
        "validation_dice": checkpoint.get("validation_dice"),
        "threshold": config.prediction_threshold,
        "device": str(device),
    }

    return model, checkpoint_info
