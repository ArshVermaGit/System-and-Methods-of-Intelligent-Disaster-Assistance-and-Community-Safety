"""Flood hazard prediction service, model loading, and pipeline execution."""

import importlib
import logging
import threading
from pathlib import Path
from typing import Any, Dict, Optional, Tuple

from backend.app.core.config import get_settings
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

    chk_path = Path(checkpoint)
    if not chk_path.exists():
        return {
            "status": "unavailable",
            "reason": f"Flood checkpoint file does not exist at '{checkpoint}'.",
        }

    try:
        module = importlib.import_module(settings.FLOOD_PREDICTOR)
        if not (hasattr(module, "create_predictor") or hasattr(module, "load_model")):
            return {
                "status": "unavailable",
                "reason": (
                    f"Predictor module '{settings.FLOOD_PREDICTOR}' missing load/create function."
                ),
            }
    except ModuleNotFoundError:
        return {
            "status": "unavailable",
            "reason": f"Predictor module '{settings.FLOOD_PREDICTOR}' is not installed or found.",
        }
    except Exception as exc:
        return {
            "status": "unavailable",
            "reason": f"Error inspecting predictor module '{settings.FLOOD_PREDICTOR}': {exc}",
        }

    return {
        "status": "ready",
        "reason": "Flood prediction module and checkpoint verified.",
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

    chk_path = Path(checkpoint)
    if not chk_path.exists():
        raise ModelUnavailableError(
            f"Flood model checkpoint file not found at '{checkpoint}'.",
            details={"path": checkpoint, "hazard": "flood"},
        )

    with _model_lock:
        if _cached_flood_model is not None and _cached_checkpoint_path == checkpoint:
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
                    checkpoint_path=str(chk_path),
                    device=settings.MODEL_DEVICE,
                )
                _cached_flood_model = predictor
                _cached_checkpoint_path = checkpoint
                return predictor
            except Exception as exc:
                logger.error("Failed to load flood model via create_predictor: %s", exc)
                raise ModelUnavailableError(
                    f"Failed to load flood model weights: {exc}",
                    details={"error": str(exc)},
                ) from exc
        elif hasattr(module, "load_model"):
            try:
                model = module.load_model(str(chk_path), device=settings.MODEL_DEVICE)
                _cached_flood_model = model
                _cached_checkpoint_path = checkpoint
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


def run_flood_prediction(
    raster_input: ValidatedRasterInput,
    threshold: float = 0.5,
) -> Tuple[PredictionResult, bool, Optional[str]]:
    """Execute flood segmentation against validated raster input.

    Returns:
        (prediction_result, is_mock, model_version)
    """
    settings = get_settings()
    is_mock = settings.MODEL_MODE.lower() == "mock"

    model = load_flood_model()

    expected_shape = (raster_input.height, raster_input.width)

    try:
        if is_mock:
            raw_output = predict_flood_mock(raster_input.image, threshold=threshold)
        else:
            import numpy as np

            module = importlib.import_module(settings.FLOOD_PREDICTOR)
            h, w = raster_input.height, raster_input.width
            if hasattr(model, "predict_array"):
                if h == 512 and w == 512:
                    raw_output = model.predict_array(raster_input.image)
                elif h <= 512 and w <= 512:
                    # Adapt to Sen1Floods11 U-Net 512x512 patch expectation
                    padded = np.full(
                        (raster_input.image.shape[0], 512, 512),
                        fill_value=-25.0,
                        dtype=np.float32,
                    )
                    padded[:, :h, :w] = raster_input.image
                    pred_full = model.predict_array(padded)
                    raw_output = {
                        "probability": pred_full["probability"][:h, :w],
                        "mask": pred_full["mask"][:h, :w],
                        "valid_mask": pred_full["valid_mask"][:h, :w],
                        "model": pred_full.get("model", {}),
                        "width": w,
                        "height": h,
                    }
                else:
                    raise InferenceFailedError(
                        f"Input raster dimensions ({w}x{h}) exceed model patch capacity (512x512)."
                    )
            elif hasattr(module, "predict"):
                raw_output = module.predict(model, raster_input.image, threshold=threshold)
            else:
                raise InferenceFailedError("Flood predictor has no prediction function.")

            if "metadata" not in raw_output and "model" in raw_output:
                raw_output["metadata"] = raw_output["model"]

        result = validate_predictor_output(raw_output, expected_shape=expected_shape)
        model_version = result.metadata.get("model_version", "unknown")
        return result, is_mock, model_version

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
