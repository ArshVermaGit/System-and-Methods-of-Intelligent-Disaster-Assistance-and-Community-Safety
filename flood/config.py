"""Configuration for NIRVYX flood segmentation."""

from dataclasses import dataclass
from pathlib import Path
from typing import Literal

ModelVersion = Literal["v1", "v2"]

INPUT_CHANNELS = 3
NUM_CLASSES = 2
SENTINEL1_BANDS = 2

# Statistics calculated exclusively from the training dataset.
BAND_MEAN = (-10.392424430671927, -17.207887449536795)
BAND_STD = (3.877312032496587, 4.480979576505872)

BAND_LOWER = (-23.848797, -34.14673)
BAND_UPPER = (-2.4068391, -9.519152)

MODEL_CONFIGS = {
    "v1": {
        "name": "NIRVYX-U-Net-V1",
        "threshold": 0.45,
        "checkpoint": "best_unet.pth",
    },
    "v2": {
        "name": "NIRVYX-U-Net-V2",
        "threshold": 0.35,
        "checkpoint": "best_unet_v2.pth",
    },
}


@dataclass(frozen=True)
class FloodConfig:
    """Runtime configuration for flood prediction."""

    model_version: ModelVersion = "v2"
    checkpoint_path: Path | None = None
    device: str = "cpu"
    threshold: float | None = None

    def __post_init__(self):
        if self.model_version not in MODEL_CONFIGS:
            raise ValueError(f"Unsupported model version: {self.model_version}")

        if self.device not in {"cpu", "cuda"}:
            raise ValueError(f"Unsupported device: {self.device}")

        if self.threshold is not None and not 0.0 <= self.threshold <= 1.0:
            raise ValueError("Threshold must be between 0 and 1.")

    @property
    def model_name(self) -> str:
        return MODEL_CONFIGS[self.model_version]["name"]

    @property
    def prediction_threshold(self) -> float:
        if self.threshold is not None:
            return self.threshold

        return MODEL_CONFIGS[self.model_version]["threshold"]
