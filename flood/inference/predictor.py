"""GeoTIFF inference engine for NIRVYX flood segmentation."""

from pathlib import Path

import numpy as np
import rasterio
import torch

from flood.config import FloodConfig
from flood.models.loader import load_flood_model
from flood.preprocessing.sentinel1 import preprocess_sentinel1


class FloodPredictor:
    """Run flood-water segmentation on Sentinel-1 GeoTIFF imagery."""

    def __init__(self, config: FloodConfig):
        self.config = config

        self.model, self.model_info = load_flood_model(config)

        self.device = torch.device(config.device)

        torch.set_num_threads(4)

    def predict_array(
        self,
        image: np.ndarray,
        validity_mask: np.ndarray | None = None,
    ) -> dict:
        """Generate water probabilities and a binary water mask."""

        model_input, valid_mask = preprocess_sentinel1(
            image,
            validity_mask=validity_mask,
        )

        height, width = valid_mask.shape

        if height != 512 or width != 512:
            raise ValueError(
                "Initial inference supports 512x512 images only. "
                f"Received {width}x{height}. "
                "Larger images will require tiled inference."
            )

        tensor = torch.from_numpy(model_input[None, ...]).to(self.device)

        with torch.inference_mode():
            logits = self.model(tensor)

            water_probability = torch.softmax(
                logits,
                dim=1,
            )[0, 1]

        probability = water_probability.cpu().numpy()

        threshold = self.config.prediction_threshold

        water_mask = (probability >= threshold).astype(np.uint8)

        # Invalid pixels must never be classified as water.
        probability[~valid_mask] = np.nan
        water_mask[~valid_mask] = 255

        return {
            "probability": probability.astype(np.float32),
            "mask": water_mask,
            "valid_mask": valid_mask,
            "model": self.model_info,
            "width": width,
            "height": height,
        }

    def predict_geotiff(
        self,
        input_path: str | Path,
    ) -> dict:
        """Read a Sentinel-1 GeoTIFF and generate predictions."""

        input_path = Path(input_path)

        if not input_path.is_file():
            raise FileNotFoundError(input_path)

        with rasterio.open(input_path) as src:
            if src.count != 2:
                raise ValueError(f"Expected 2 Sentinel-1 bands; received {src.count}.")

            if src.width != 512 or src.height != 512:
                raise ValueError(
                    "Expected a 512x512 input raster. " "Tiled inference is not yet implemented."
                )

            if src.crs is None:
                raise ValueError(
                    "Input raster has no CRS. " "Georeferenced inference requires a valid CRS."
                )

            # Validate the affine transform mathematically.
            transform = src.transform

            coefficients = (
                transform.a,
                transform.b,
                transform.c,
                transform.d,
                transform.e,
                transform.f,
            )

            if not all(np.isfinite(value) for value in coefficients):
                raise ValueError("Input raster has non-finite affine coefficients.")

            # A zero determinant indicates a singular transform.
            determinant = transform.a * transform.e - transform.b * transform.d

            if abs(determinant) < 1e-15:
                raise ValueError("Input raster has a singular affine transform.")

            raster = src.read(masked=True)

            image = np.asarray(
                raster.data,
                dtype=np.float32,
            )

            # A pixel is valid only when both bands are valid.
            raster_valid = ~np.ma.getmaskarray(raster).any(axis=0)

            profile = src.profile.copy()
            transform = src.transform
            crs = src.crs

            descriptions = src.descriptions

        if descriptions != ("VV", "VH"):
            raise ValueError(
                "Expected Sentinel-1 bands in VV, VH order. "
                f"Received descriptions: {descriptions}"
            )

        result = self.predict_array(
            image,
            validity_mask=raster_valid,
        )

        result["geospatial"] = {
            "crs": str(crs),
            "transform": tuple(transform),
            "profile": profile,
            "input_path": str(input_path.resolve()),
        }

        return result
