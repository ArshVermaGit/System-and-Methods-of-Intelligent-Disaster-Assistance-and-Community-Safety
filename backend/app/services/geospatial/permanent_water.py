"""Permanent water baseline service integrating JRC Global Surface Water (Pekel et al. 2016).

This module provides spatial alignment and masking of permanent water bodies
using the occurrence band of the JRC Global Surface Water dataset.
Water bodies present >= threshold (default 80%) are classified as permanent water.
Water detected outside this baseline represents transient surface water / potential inundation.

Attribution: Source: EC JRC/Google (Pekel et al. 2016)
"""

import logging
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Tuple

import numpy as np
import rasterio
from rasterio.enums import Resampling
from rasterio.warp import reproject, transform_bounds

from backend.app.core.config import REPO_ROOT, get_settings

logger = logging.getLogger("nirvyx.permanent_water")

JRC_GSW_ATTRIBUTION = "Source: EC JRC/Google (Pekel et al. 2016)"
JRC_GSW_NOTE = (
    "Permanent water bodies (occurrence >= {threshold}%) separated using JRC Global Surface Water "
    "(1984-2021). Water outside usual water bodies represents potential inundation; "
    "newer reservoirs or recent modifications may be missing from this layer."
)


@dataclass
class PermanentWaterResult:
    """Permanent water mask and metadata aligned to an assessment raster grid."""

    mask: np.ndarray  # bool array (height, width), True = permanent water
    is_available: bool
    occurrence_threshold: int
    attribution: str
    note: str


def get_permanent_water_dir() -> Path:
    """Resolve permanent water data directory relative to repo root."""
    settings = get_settings()
    p = Path(settings.PERMANENT_WATER_DATA_DIR)
    if not p.is_absolute():
        p = (REPO_ROOT / p).resolve()
    p.mkdir(parents=True, exist_ok=True)
    return p


def sample_permanent_water(
    target_shape: Tuple[int, int],
    target_crs: str,
    target_transform: Any,
    bounds_4326: Tuple[float, float, float, float],
) -> PermanentWaterResult:
    """Sample permanent water occurrence onto the target raster grid.

    Args:
        target_shape: (height, width) of the target raster.
        target_crs: CRS string (e.g. 'EPSG:32643' or 'EPSG:4326').
        target_transform: rasterio Affine transform of target raster.
        bounds_4326: (west, south, east, north) in WGS84 EPSG:4326.

    Returns:
        PermanentWaterResult with boolean mask aligned to target_shape.
    """
    settings = get_settings()
    threshold = settings.PERMANENT_WATER_OCCURRENCE_THRESHOLD
    data_dir = get_permanent_water_dir()

    height, width = target_shape
    fallback_result = PermanentWaterResult(
        mask=np.zeros(target_shape, dtype=bool),
        is_available=False,
        occurrence_threshold=threshold,
        attribution=JRC_GSW_ATTRIBUTION,
        note="Permanent water baseline is unavailable for this extent.",
    )

    # Search for candidate GeoTIFFs in permanent water directory
    candidates = list(data_dir.glob("*.tif")) + list(data_dir.glob("*.tiff"))
    if not candidates:
        logger.info("No permanent water GeoTIFFs found in %s", data_dir)
        return fallback_result

    west_t, south_t, east_t, north_t = bounds_4326

    for candidate in candidates:
        try:
            with rasterio.open(candidate) as src:
                src_bounds_4326 = transform_bounds(src.crs, "EPSG:4326", *src.bounds)
                c_west, c_south, c_east, c_north = src_bounds_4326

                # Check spatial overlap
                disjoint = (
                    east_t < c_west or west_t > c_east or north_t < c_south or south_t > c_north
                )
                if disjoint:
                    continue

                # Reproject occurrence band onto the target grid
                dest_occurrence = np.full((height, width), fill_value=255, dtype=np.uint8)
                reproject(
                    source=rasterio.band(src, 1),
                    destination=dest_occurrence,
                    src_transform=src.transform,
                    src_crs=src.crs,
                    dst_transform=target_transform,
                    dst_crs=target_crs,
                    resampling=Resampling.bilinear,
                    src_nodata=src.nodata if src.nodata is not None else 255,
                    dst_nodata=255,
                )

                # Valid occurrence values are 0..100%
                valid_mask = dest_occurrence <= 100
                perm_mask = valid_mask & (dest_occurrence >= threshold)

                return PermanentWaterResult(
                    mask=perm_mask,
                    is_available=True,
                    occurrence_threshold=threshold,
                    attribution=JRC_GSW_ATTRIBUTION,
                    note=JRC_GSW_NOTE.format(threshold=threshold),
                )
        except Exception as exc:
            logger.warning("Failed to inspect permanent water raster '%s': %s", candidate, exc)

    return fallback_result
