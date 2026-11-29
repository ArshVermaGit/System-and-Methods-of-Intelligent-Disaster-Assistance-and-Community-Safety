"""Deterministic mock predictors for local integration and end-to-end pipeline verification.

NOTE: Outputs from these mock predictors have NO scientific meaning and DO NOT
indicate actual hazard occurrence. They must only be used when MODEL_MODE=mock.
"""

from typing import Any, Dict

import numpy as np


def predict_flood_mock(image: np.ndarray, threshold: float = 0.5) -> Dict[str, Any]:
    """Deterministic mock predictor for flood water segmentation.

    Uses Band 0 (VV backscatter) with a deterministic sigmoid response.
    Outputs have NO scientific meaning and MUST NEVER be used for actual warning.
    """
    # image shape: (channels, height, width)
    vv = image[0]
    height, width = vv.shape

    # Normalize VV (typically around -30 to 0 dB)
    # Lower backscatter indicates smooth surface / water
    nan_mask = np.isnan(vv)
    safe_vv = np.where(nan_mask, 0.0, vv)

    # Sigmoid mapping centered at -16 dB
    prob = 1.0 / (1.0 + np.exp((safe_vv + 16.0) / 3.0))
    prob[nan_mask] = np.nan
    prob = prob.astype(np.float32)

    mask = np.zeros((height, width), dtype=np.uint8)
    mask[prob >= threshold] = 1
    mask[nan_mask] = 255

    return {
        "probability": prob,
        "mask": mask,
        "metadata": {
            "model_version": "mock-0",
            "architecture": "DeterministicThresholdMock",
            "threshold": threshold,
            "is_mock": True,
            "scientific_disclaimer": (
                "Synthetic mock prediction for pipeline testing; no scientific validity."
            ),
        },
    }


def predict_landslide_mock(image: np.ndarray, threshold: float = 0.5) -> Dict[str, Any]:
    """Deterministic mock predictor for landslide detection.

    Uses Band 12 (slope) or Band 0 with a deterministic response.
    Outputs have NO scientific meaning and MUST NEVER be used for actual warning.
    """
    target_band = image[12] if image.shape[0] > 12 else image[0]
    height, width = target_band.shape

    nan_mask = np.isnan(target_band)
    safe_band = np.where(nan_mask, 0.0, target_band)

    # Normalized sigmoid mapping
    prob = 1.0 / (1.0 + np.exp(-safe_band / 20.0))
    prob[nan_mask] = np.nan
    prob = prob.astype(np.float32)

    mask = np.zeros((height, width), dtype=np.uint8)
    mask[prob >= threshold] = 1
    mask[nan_mask] = 255

    return {
        "probability": prob,
        "mask": mask,
        "metadata": {
            "model_version": "mock-0",
            "architecture": "DeterministicThresholdMock",
            "threshold": threshold,
            "is_mock": True,
            "scientific_disclaimer": (
                "Synthetic mock prediction for pipeline testing; no scientific validity."
            ),
        },
    }
