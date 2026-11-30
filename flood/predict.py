"""Public prediction interface for the NIRVYX flood module."""

from pathlib import Path

from flood.config import FloodConfig
from flood.inference.predictor import FloodPredictor


def create_predictor(
    checkpoint_path: str | Path,
    model_version: str = "v2",
    device: str = "cpu",
    threshold: float | None = None,
) -> FloodPredictor:
    """Create a configured flood predictor.

    Args:
        checkpoint_path: Path to the trained model checkpoint.
        model_version: Model version, either v1 or v2.
        device: Inference device, cpu or cuda.
        threshold: Optional probability threshold override.

    Returns:
        An initialized FloodPredictor.
    """
    config = FloodConfig(
        model_version=model_version,
        checkpoint_path=Path(checkpoint_path),
        device=device,
        threshold=threshold,
    )

    return FloodPredictor(config)


def predict(
    predictor: FloodPredictor,
    input_path: str | Path,
    output_dir: str | Path,
) -> dict:
    """Run georeferenced flood prediction and save all outputs."""
    import numpy as np
    import rasterio

    from flood.inference.output_writer import save_prediction_outputs

    input_path = Path(input_path)

    with rasterio.open(input_path) as src:
        image = src.read().astype(np.float32)

    result = predictor.predict_geotiff(input_path)

    outputs = save_prediction_outputs(
        result,
        output_dir,
        image,
    )

    return {
        "prediction": result,
        "outputs": {name: str(path) for name, path in outputs.items()},
    }
