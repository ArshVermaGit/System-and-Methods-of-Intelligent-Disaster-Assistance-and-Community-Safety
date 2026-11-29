"""Prediction output contracts and validation per CONTRACTS.md Section 5."""

from dataclasses import dataclass
from typing import Any, Dict, Tuple

import numpy as np

from backend.app.core.errors import InferenceFailedError


@dataclass
class PredictionResult:
    """Standardized output from a flood or landslide hazard predictor."""

    probability: np.ndarray  # float32 (height, width), values 0..1, NaN for no-data
    mask: np.ndarray  # uint8 (height, width), values: 0 background, 1 hazard, 255 no-data
    metadata: Dict[str, Any]  # model_version, architecture, threshold, etc.


def validate_predictor_output(
    result: Any,
    expected_shape: Tuple[int, int],
) -> PredictionResult:
    """Strictly validate predictor output against the NIRVYX model contract.

    Raises InferenceFailedError if the contract is violated.
    """
    if not isinstance(result, dict):
        raise InferenceFailedError(
            f"Predictor output must be a dictionary; received {type(result).__name__}."
        )

    for key in ("probability", "mask", "metadata"):
        if key not in result:
            raise InferenceFailedError(f"Predictor output dictionary missing required key '{key}'.")

    prob = result["probability"]
    mask = result["mask"]
    meta = result["metadata"]

    if not isinstance(meta, dict):
        raise InferenceFailedError("Predictor metadata must be a dictionary.")

    # Validate probability
    if not isinstance(prob, np.ndarray):
        try:
            prob = np.asarray(prob)
        except Exception as exc:
            raise InferenceFailedError(
                f"Predictor probability could not be converted to ndarray: {exc}"
            ) from exc

    if prob.ndim != 2:
        raise InferenceFailedError(
            f"Predictor probability must be 2D (height, width); received shape {prob.shape}."
        )

    if prob.shape != expected_shape:
        raise InferenceFailedError(
            f"Predictor probability shape {prob.shape} does not match expected "
            f"input dimensions {expected_shape}."
        )

    if not np.issubdtype(prob.dtype, np.floating):
        try:
            prob = prob.astype(np.float32)
        except Exception as exc:
            raise InferenceFailedError(f"Probability values must be floating-point: {exc}") from exc
    else:
        prob = prob.astype(np.float32)

    # Validate range 0..1 on finite values
    finite_mask = np.isfinite(prob)
    if np.any(finite_mask):
        finite_vals = prob[finite_mask]
        min_val = float(np.min(finite_vals))
        max_val = float(np.max(finite_vals))
        if min_val < -1e-5 or max_val > 1.0 + 1e-5:
            raise InferenceFailedError(
                "Predictor probability values must be within [0.0, 1.0]; "
                f"got range [{min_val}, {max_val}]."
            )
        prob = np.clip(prob, 0.0, 1.0)

    # Validate mask
    if not isinstance(mask, np.ndarray):
        try:
            mask = np.asarray(mask)
        except Exception as exc:
            raise InferenceFailedError(
                f"Predictor mask could not be converted to ndarray: {exc}"
            ) from exc

    if mask.ndim != 2:
        raise InferenceFailedError(
            f"Predictor mask must be 2D (height, width); received shape {mask.shape}."
        )

    if mask.shape != expected_shape:
        raise InferenceFailedError(
            f"Predictor mask shape {mask.shape} does not match expected "
            f"input dimensions {expected_shape}."
        )

    if not np.issubdtype(mask.dtype, np.integer):
        try:
            mask = mask.astype(np.uint8)
        except Exception as exc:
            raise InferenceFailedError(f"Mask values must be integers: {exc}") from exc
    else:
        mask = mask.astype(np.uint8)

    unique_vals = set(np.unique(mask).tolist())
    allowed_vals = {0, 1, 255}
    invalid_vals = unique_vals - allowed_vals
    if invalid_vals:
        raise InferenceFailedError(
            f"Predictor mask contains invalid values {invalid_vals}. "
            "Allowed values are: 0 (background), 1 (hazard), 255 (no data)."
        )

    return PredictionResult(
        probability=prob,
        mask=mask,
        metadata=meta,
    )
