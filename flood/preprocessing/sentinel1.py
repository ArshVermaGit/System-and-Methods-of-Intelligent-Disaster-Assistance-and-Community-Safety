"""Sentinel-1 preprocessing for NIRVYX flood segmentation."""

import numpy as np

from flood.config import (
    BAND_LOWER,
    BAND_MEAN,
    BAND_STD,
    BAND_UPPER,
    SENTINEL1_BANDS,
)


def preprocess_sentinel1(
    image: np.ndarray,
    validity_mask: np.ndarray | None = None,
) -> tuple[np.ndarray, np.ndarray]:
    """
    Normalize a two-band Sentinel-1 image.

    Args:
        image:
            Float array shaped (2, height, width).

        validity_mask:
            Optional Boolean mask shaped (height, width).
            True indicates valid pixels.

    Returns:
        model_input:
            Float32 array shaped (3, height, width).

        valid_mask:
            Boolean array shaped (height, width).
    """

    if image.ndim != 3:
        raise ValueError("Expected image shape (bands, height, width).")

    if image.shape[0] != SENTINEL1_BANDS:
        raise ValueError(f"Expected {SENTINEL1_BANDS} bands; " f"received {image.shape[0]}.")

    image = image.astype(np.float32, copy=True)

    # Detect NaN and infinite values.
    valid_mask = np.isfinite(image).all(axis=0)

    # Respect the validity mask supplied by the raster reader.
    if validity_mask is not None:
        if validity_mask.shape != image.shape[1:]:
            raise ValueError("Validity mask dimensions do not match image.")

        valid_mask &= validity_mask.astype(bool)

    # Replace invalid values before normalization.
    image = np.nan_to_num(
        image,
        nan=0.0,
        posinf=0.0,
        neginf=0.0,
    )

    lower = np.asarray(BAND_LOWER, dtype=np.float32)[:, None, None]

    upper = np.asarray(BAND_UPPER, dtype=np.float32)[:, None, None]

    mean = np.asarray(BAND_MEAN, dtype=np.float32)[:, None, None]

    std = np.asarray(BAND_STD, dtype=np.float32)[:, None, None]

    image = np.clip(image, lower, upper)
    image = (image - mean) / std

    # Neutral normalized values for invalid pixels.
    image[:, ~valid_mask] = 0.0

    validity_channel = valid_mask.astype(np.float32)[None, :, :]

    model_input = np.concatenate(
        [image, validity_channel],
        axis=0,
    )

    return np.ascontiguousarray(model_input), valid_mask
