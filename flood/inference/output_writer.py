"""Save georeferenced flood predictions and visualization outputs."""

import json
from pathlib import Path

import numpy as np
import rasterio
from PIL import Image


def save_prediction_outputs(
    result: dict,
    output_dir: str | Path,
    input_image: np.ndarray,
) -> dict:
    """Save mask, probability, overlay and metadata."""

    output_dir = Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    mask_path = output_dir / "mask.tif"
    probability_path = output_dir / "probability.tif"
    overlay_path = output_dir / "overlay.png"
    metadata_path = output_dir / "metadata.json"

    mask = result["mask"].astype(np.uint8)
    probability = result["probability"].astype(np.float32)

    geo = result["geospatial"]
    profile = geo["profile"].copy()

    # Preserve original georeferencing.
    profile.update(
        driver="GTiff",
        width=result["width"],
        height=result["height"],
        count=1,
        compress="deflate",
        tiled=True,
    )

    # Save predicted water mask.
    mask_profile = profile.copy()
    mask_profile.update(
        dtype="uint8",
        nodata=255,
    )

    with rasterio.open(mask_path, "w", **mask_profile) as dst:
        dst.write(mask, 1)
        dst.set_band_description(1, "Water mask")

    # Save water probability.
    probability_profile = profile.copy()
    probability_profile.update(
        dtype="float32",
        nodata=np.nan,
    )

    with rasterio.open(
        probability_path,
        "w",
        **probability_profile,
    ) as dst:
        dst.write(probability, 1)
        dst.set_band_description(1, "Water probability")

    # Create grayscale VV background.
    vv = np.asarray(input_image[0], dtype=np.float32)
    valid = result["valid_mask"]

    display = np.zeros(vv.shape, dtype=np.uint8)

    if valid.any():
        low, high = np.percentile(vv[valid], [2, 98])

        if high > low:
            scaled = np.zeros(vv.shape, dtype=np.float32)

            scaled[valid] = np.clip(
                (vv[valid] - low) / (high - low),
                0,
                1,
            )

            display = (scaled * 255).astype(np.uint8)

    # RGB overlay with predicted water highlighted in blue.
    overlay = np.stack([display] * 3, axis=-1)

    water = mask == 1

    overlay[water] = (0.25 * overlay[water] + 0.75 * np.array([0, 120, 255])).astype(np.uint8)

    overlay[~valid] = 0

    Image.fromarray(overlay, mode="RGB").save(overlay_path)

    model = result["model"]

    metadata = {
        "model_name": model["model_name"],
        "model_version": model["model_version"],
        "threshold": float(model["threshold"]),
        "width": int(result["width"]),
        "height": int(result["height"]),
        "crs": geo["crs"],
        "transform": list(geo["transform"]),
        "valid_pixels": int(valid.sum()),
        "invalid_pixels": int((~valid).sum()),
        "predicted_water_pixels": int(water.sum()),
        "predicted_non_water_pixels": int(((mask == 0) & valid).sum()),
        "outputs": {
            "mask": mask_path.name,
            "probability": probability_path.name,
            "overlay": overlay_path.name,
        },
    }

    metadata_path.write_text(
        json.dumps(metadata, indent=4),
        encoding="utf-8",
    )

    return {
        "mask": mask_path,
        "probability": probability_path,
        "overlay": overlay_path,
        "metadata": metadata_path,
    }
