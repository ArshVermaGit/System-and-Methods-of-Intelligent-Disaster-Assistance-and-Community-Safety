"""Flood hazard prediction service, model loading, and pipeline execution."""

import importlib
import logging
import threading
from pathlib import Path
from typing import Any, Dict, Optional, Tuple

import numpy as np

from backend.app.core.config import REPO_ROOT, get_settings
from backend.app.core.errors import (
    InferenceFailedError,
    ModelUnavailableError,
)
from backend.app.services.contracts import (
    PredictionResult,
    validate_predictor_output,
)
from backend.app.services.input_validation import ValidatedRasterInput
from backend.app.services.mock_predictors import predict_flood_mock

logger = logging.getLogger("nirvyx.flood_service")

_model_lock = threading.Lock()
_cached_flood_model: Optional[Any] = None
_cached_checkpoint_path: Optional[str] = None


def resolve_checkpoint_path(path_str: Optional[str]) -> Optional[Path]:
    """Resolve a checkpoint path against the repo root if relative."""
    if not path_str:
        return None
    p = Path(path_str)
    if not p.is_absolute():
        p = (REPO_ROOT / p).resolve()
    return p


def get_flood_model_status() -> Dict[str, str]:
    """Inspect and report operational readiness of the flood hazard model."""
    settings = get_settings()

    if settings.MODEL_MODE.lower() == "mock":
        return {
            "status": "mock",
            "reason": "Running in mock mode with deterministic synthetic predictor.",
        }

    checkpoint = settings.FLOOD_CHECKPOINT_PATH
    if not checkpoint:
        return {
            "status": "unavailable",
            "reason": "FLOOD_CHECKPOINT_PATH is not configured.",
        }

    resolved_path = resolve_checkpoint_path(checkpoint)
    if resolved_path is None or not resolved_path.exists():
        return {
            "status": "unavailable",
            "reason": f"Flood checkpoint file does not exist at '{checkpoint}'.",
        }

    try:
        # Actually verify model can be loaded (load once and cache)
        load_flood_model()
        return {
            "status": "ready",
            "reason": "Flood prediction module and checkpoint verified.",
        }
    except Exception as exc:
        logger.warning("Flood model loading verification failed: %s", exc)
        return {
            "status": "unavailable",
            "reason": f"Failed to load flood model: {exc}",
        }


def load_flood_model() -> Any:
    """Thread-safe lazy loader for flood model weights."""
    global _cached_flood_model, _cached_checkpoint_path
    settings = get_settings()

    if settings.MODEL_MODE.lower() == "mock":
        return "MOCK_FLOOD_MODEL"

    checkpoint = settings.FLOOD_CHECKPOINT_PATH
    if not checkpoint:
        raise ModelUnavailableError(
            "Flood model checkpoint path is not configured.",
            details={"configured": False, "hazard": "flood"},
        )

    resolved_path = resolve_checkpoint_path(checkpoint)
    if resolved_path is None or not resolved_path.exists():
        raise ModelUnavailableError(
            f"Flood model checkpoint file not found at '{checkpoint}'.",
            details={"path": checkpoint, "hazard": "flood"},
        )

    with _model_lock:
        if _cached_flood_model is not None and _cached_checkpoint_path == str(resolved_path):
            return _cached_flood_model

        try:
            module = importlib.import_module(settings.FLOOD_PREDICTOR)
        except ModuleNotFoundError as exc:
            raise ModelUnavailableError(
                f"Flood predictor module '{settings.FLOOD_PREDICTOR}' could not be imported.",
                details={"module": settings.FLOOD_PREDICTOR},
            ) from exc

        if hasattr(module, "create_predictor"):
            try:
                predictor = module.create_predictor(
                    checkpoint_path=str(resolved_path),
                    model_version=settings.FLOOD_MODEL_VERSION,
                    device=settings.MODEL_DEVICE,
                )
                _cached_flood_model = predictor
                _cached_checkpoint_path = str(resolved_path)
                return predictor
            except Exception as exc:
                logger.error("Failed to load flood model via create_predictor: %s", exc)
                raise ModelUnavailableError(
                    f"Failed to load flood model weights: {exc}",
                    details={"error": str(exc)},
                ) from exc
        elif hasattr(module, "load_model"):
            try:
                model = module.load_model(str(resolved_path), device=settings.MODEL_DEVICE)
                _cached_flood_model = model
                _cached_checkpoint_path = str(resolved_path)
                return model
            except Exception as exc:
                logger.error("Failed to load flood model: %s", exc)
                raise ModelUnavailableError(
                    f"Failed to load flood model weights: {exc}",
                    details={"error": str(exc)},
                ) from exc
        else:
            raise ModelUnavailableError(
                f"Predictor module '{settings.FLOOD_PREDICTOR}' does not implement "
                "required 'create_predictor' or 'load_model' functions."
            )


def _tiled_flood_predict(
    model: Any,
    image: np.ndarray,
    tile_size: int = 512,
    overlap: int = 64,
) -> np.ndarray:
    """Run tiled / padded inference with blended probabilities across overlaps."""
    _, h, w = image.shape
    stride = tile_size - overlap

    # Tapered blending weight (linear ramp on edges)
    w1d = np.ones(tile_size, dtype=np.float32)
    ramp = np.linspace(0.01, 1.0, overlap, dtype=np.float32)
    w1d[:overlap] = ramp
    w1d[-overlap:] = ramp[::-1]
    tile_weight = np.outer(w1d, w1d)

    # Pad image if either dimension is less than tile_size using NaN (invalid data)
    pad_h = max(0, tile_size - h)
    pad_w = max(0, tile_size - w)
    if pad_h > 0 or pad_w > 0:
        padded_img = np.full(
            (image.shape[0], h + pad_h, w + pad_w),
            fill_value=np.nan,
            dtype=np.float32,
        )
        padded_img[:, :h, :w] = image
    else:
        padded_img = image

    cur_h, cur_w = padded_img.shape[1], padded_img.shape[2]

    # Generate tile coordinates
    y_starts = list(range(0, cur_h - tile_size, stride))
    if not y_starts or y_starts[-1] + tile_size < cur_h:
        y_starts.append(cur_h - tile_size)

    x_starts = list(range(0, cur_w - tile_size, stride))
    if not x_starts or x_starts[-1] + tile_size < cur_w:
        x_starts.append(cur_w - tile_size)

    accum_prob = np.zeros((cur_h, cur_w), dtype=np.float32)
    accum_weight = np.zeros((cur_h, cur_w), dtype=np.float32)

    for y in y_starts:
        for x in x_starts:
            tile = padded_img[:, y : y + tile_size, x : x + tile_size]
            tile_pred = model.predict_array(tile)
            tile_prob = tile_pred["probability"]
            tile_valid = np.isfinite(tile_prob)
            tw = tile_weight * tile_valid
            accum_prob[y : y + tile_size, x : x + tile_size] += np.nan_to_num(
                tile_prob * tw, nan=0.0
            )
            accum_weight[y : y + tile_size, x : x + tile_size] += tw

    merged_prob = np.full((cur_h, cur_w), np.nan, dtype=np.float32)
    pos_mask = accum_weight > 0
    merged_prob[pos_mask] = accum_prob[pos_mask] / accum_weight[pos_mask]

    return merged_prob[:h, :w]


def run_flood_prediction(
    raster_input: ValidatedRasterInput,
    threshold: Optional[float] = None,
) -> Tuple[PredictionResult, bool, Optional[str], float]:
    """Execute flood segmentation against validated raster input.

    Returns:
        (prediction_result, is_mock, model_version, applied_threshold)
    """
    settings = get_settings()
    is_mock = settings.MODEL_MODE.lower() == "mock"

    model = load_flood_model()
    expected_shape = (raster_input.height, raster_input.width)

    try:
        if is_mock:
            applied_threshold = threshold if threshold is not None else 0.5
            raw_output = predict_flood_mock(raster_input.image, threshold=applied_threshold)
        else:
            # Determine threshold from model config if not explicitly provided
            if threshold is not None:
                applied_threshold = threshold
            elif hasattr(model, "config") and hasattr(model.config, "prediction_threshold"):
                applied_threshold = float(model.config.prediction_threshold)
            else:
                applied_threshold = 0.5

            module = importlib.import_module(settings.FLOOD_PREDICTOR)
            h, w = raster_input.height, raster_input.width

            if hasattr(model, "predict_array"):
                final_prob = _tiled_flood_predict(
                    model=model,
                    image=raster_input.image,
                    tile_size=512,
                    overlap=64,
                )
                valid_mask = np.isfinite(raster_input.image).all(axis=0) & np.isfinite(final_prob)
                water_mask = np.where(final_prob >= applied_threshold, 1, 0).astype(np.uint8)
                water_mask[~valid_mask] = 255
                final_prob[~valid_mask] = np.nan

                # Sanitize model metadata
                model_meta = getattr(model, "model_info", {}).copy()
                if "checkpoint" in model_meta and model_meta["checkpoint"]:
                    try:
                        chk_p = Path(model_meta["checkpoint"])
                        rel = chk_p.relative_to(REPO_ROOT)
                        model_meta["checkpoint"] = str(rel)
                    except (ValueError, Exception):
                        model_meta["checkpoint"] = Path(model_meta["checkpoint"]).name
                model_meta["threshold"] = applied_threshold

                raw_output = {
                    "probability": final_prob,
                    "mask": water_mask,
                    "valid_mask": valid_mask,
                    "metadata": model_meta,
                    "width": w,
                    "height": h,
                }
            elif hasattr(module, "predict"):
                raw_output = module.predict(model, raster_input.image, threshold=applied_threshold)
            else:
                raise InferenceFailedError("Flood predictor has no prediction function.")

            if "metadata" not in raw_output and "model" in raw_output:
                raw_output["metadata"] = raw_output["model"]

        result = validate_predictor_output(raw_output, expected_shape=expected_shape)
        model_version = result.metadata.get("model_version", "unknown")
        return result, is_mock, model_version, applied_threshold

    except InferenceFailedError:
        raise
    except Exception as exc:
        logger.error("Flood inference execution failure: %s", exc)
        raise InferenceFailedError(
            f"Flood inference execution failed: {exc}",
            details={"error": str(exc)},
        ) from exc


def reset_flood_model_cache() -> None:
    """Clear cached model instance (for tests)."""
    global _cached_flood_model, _cached_checkpoint_path
    with _model_lock:
        _cached_flood_model = None
        _cached_checkpoint_path = None
