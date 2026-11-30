"""Landslide hazard prediction service, model loading, and pipeline execution."""

import importlib
import logging
import threading
from pathlib import Path
from typing import Any, Dict, Optional, Tuple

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
from backend.app.services.mock_predictors import predict_landslide_mock

logger = logging.getLogger("nirvyx.landslide_service")

_model_lock = threading.Lock()
_cached_landslide_model: Optional[Any] = None
_cached_checkpoint_path: Optional[str] = None


def resolve_checkpoint_path(path_str: Optional[str]) -> Optional[Path]:
    """Resolve a checkpoint path against the repo root if relative."""
    if not path_str:
        return None
    p = Path(path_str)
    if not p.is_absolute():
        p = (REPO_ROOT / p).resolve()
    return p


def get_landslide_model_status() -> Dict[str, str]:
    """Inspect and report operational readiness of the landslide hazard model."""
    settings = get_settings()

    if settings.MODEL_MODE.lower() == "mock":
        return {
            "status": "mock",
            "reason": "Running in mock mode with deterministic synthetic predictor.",
        }

    checkpoint = settings.LANDSLIDE_CHECKPOINT_PATH
    if not checkpoint:
        return {
            "status": "unavailable",
            "reason": "LANDSLIDE_CHECKPOINT_PATH is not configured.",
        }

    resolved_path = resolve_checkpoint_path(checkpoint)
    if resolved_path is None or not resolved_path.exists():
        return {
            "status": "unavailable",
            "reason": f"Landslide checkpoint file does not exist at '{checkpoint}'.",
        }

    try:
        importlib.import_module(settings.LANDSLIDE_PREDICTOR)
    except ModuleNotFoundError:
        return {
            "status": "unavailable",
            "reason": (
                f"Predictor module '{settings.LANDSLIDE_PREDICTOR}' is not installed or found."
            ),
        }
    except Exception as exc:
        return {
            "status": "unavailable",
            "reason": f"Error inspecting predictor module '{settings.LANDSLIDE_PREDICTOR}': {exc}",
        }

    return {
        "status": "ready",
        "reason": "Landslide prediction module and checkpoint verified.",
    }


def load_landslide_model() -> Any:
    """Thread-safe lazy loader for landslide model weights."""
    global _cached_landslide_model, _cached_checkpoint_path
    settings = get_settings()

    if settings.MODEL_MODE.lower() == "mock":
        return "MOCK_LANDSLIDE_MODEL"

    checkpoint = settings.LANDSLIDE_CHECKPOINT_PATH
    if not checkpoint:
        raise ModelUnavailableError(
            "Landslide model checkpoint path is not configured.",
            details={"configured": False, "hazard": "landslide"},
        )

    resolved_path = resolve_checkpoint_path(checkpoint)
    if resolved_path is None or not resolved_path.exists():
        raise ModelUnavailableError(
            f"Landslide model checkpoint file not found at '{checkpoint}'.",
            details={"path": checkpoint, "hazard": "landslide"},
        )

    with _model_lock:
        if _cached_landslide_model is not None and _cached_checkpoint_path == checkpoint:
            return _cached_landslide_model

        try:
            module = importlib.import_module(settings.LANDSLIDE_PREDICTOR)
        except ModuleNotFoundError as exc:
            raise ModelUnavailableError(
                f"Landslide predictor module '{settings.LANDSLIDE_PREDICTOR}' "
                "could not be imported.",
                details={"module": settings.LANDSLIDE_PREDICTOR},
            ) from exc

        if not hasattr(module, "load_model") or not hasattr(module, "predict"):
            raise ModelUnavailableError(
                f"Predictor module '{settings.LANDSLIDE_PREDICTOR}' does not implement "
                "required 'load_model' and 'predict' functions."
            )

        try:
            model = module.load_model(str(resolved_path), device=settings.MODEL_DEVICE)
            _cached_landslide_model = model
            _cached_checkpoint_path = str(resolved_path)
            return model
        except Exception as exc:
            logger.error("Failed to load landslide model: %s", exc)
            raise ModelUnavailableError(
                f"Failed to load landslide model weights: {exc}",
                details={"error": str(exc)},
            ) from exc


def run_landslide_prediction(
    raster_input: ValidatedRasterInput,
    threshold: float = 0.5,
) -> Tuple[PredictionResult, bool, Optional[str]]:
    """Execute landslide segmentation against validated raster input.

    Returns:
        (prediction_result, is_mock, model_version)
    """
    settings = get_settings()
    is_mock = settings.MODEL_MODE.lower() == "mock"

    model = load_landslide_model()

    expected_shape = (raster_input.height, raster_input.width)

    try:
        if is_mock:
            raw_output = predict_landslide_mock(raster_input.image, threshold=threshold)
        else:
            module = importlib.import_module(settings.LANDSLIDE_PREDICTOR)
            raw_output = module.predict(model, raster_input.image, threshold=threshold)

        result = validate_predictor_output(raw_output, expected_shape=expected_shape)
        model_version = result.metadata.get("model_version", "unknown")
        return result, is_mock, model_version

    except InferenceFailedError:
        raise
    except Exception as exc:
        logger.error("Landslide inference execution failure: %s", exc)
        raise InferenceFailedError(
            f"Landslide inference execution failed: {exc}",
            details={"error": str(exc)},
        ) from exc


def reset_landslide_model_cache() -> None:
    """Clear cached model instance (for tests)."""
    global _cached_landslide_model, _cached_checkpoint_path
    with _model_lock:
        _cached_landslide_model = None
        _cached_checkpoint_path = None
