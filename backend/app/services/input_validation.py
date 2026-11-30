"""Input validation and metadata extraction for flood and landslide rasters."""

from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, Optional, Tuple

import h5py
import numpy as np
import rasterio
from rasterio.errors import RasterioIOError
from rasterio.warp import transform_bounds

from backend.app.core.config import get_settings
from backend.app.core.errors import (
    FileTooLargeError,
    InvalidChannelCountError,
    InvalidInputError,
    NotGeoreferencedError,
    UnsupportedFormatError,
)


@dataclass
class ValidatedRasterInput:
    """Pre-validated raster payload prepared for model inference and GIS persistence."""

    image: np.ndarray  # float32 array (channels, height, width), NaN = no-data
    channels: int
    height: int
    width: int
    crs: Optional[str]
    transform: Optional[Any]
    bounds: Optional[Tuple[float, float, float, float]]
    is_georeferenced: bool
    format: str
    footprint_geojson: Optional[Dict[str, Any]]


def validate_flood_input(file_path: Path) -> ValidatedRasterInput:
    """Validate flood hazard raster per CONTRACTS.md Section 6.

    Requirements:
    - Format: GeoTIFF (.tif/.tiff)
    - Channels: 2 (Band 1: VV, Band 2: VH)
    - Georeferencing: Valid CRS and affine transform required
    - Dimensions: height * width <= MAX_PIXELS
    """
    settings = get_settings()

    # Reject non-GeoTIFF formats upfront
    suffix = file_path.suffix.lower()
    if suffix in (".h5", ".hdf5"):
        raise UnsupportedFormatError(
            "Flood assessment only supports GeoTIFF format (.tif, .tiff); HDF5 received.",
            details={"file_format": suffix, "allowed": [".tif", ".tiff"]},
        )

    # Reject files exceeding maximum upload size
    try:
        file_size_bytes = file_path.stat().st_size
        if file_size_bytes > settings.max_upload_bytes:
            raise FileTooLargeError(
                f"Raster file size ({file_size_bytes} bytes) exceeds "
                f"maximum limit of {settings.MAX_UPLOAD_MB} MB.",
                details={
                    "file_size_bytes": file_size_bytes,
                    "max_bytes": settings.max_upload_bytes,
                },
            )
    except OSError as exc:
        raise InvalidInputError(f"Could not inspect input file: {exc}") from exc

    try:
        with rasterio.open(file_path) as src:
            width = src.width
            height = src.height
            count = src.count

            # 1. Dimension check before reading full raster into memory
            pixel_count = width * height
            if pixel_count > settings.MAX_PIXELS:
                raise InvalidInputError(
                    f"Raster dimensions ({width}x{height} = {pixel_count} pixels) "
                    f"exceed the system limit of {settings.MAX_PIXELS} pixels.",
                    details={"width": width, "height": height, "max_pixels": settings.MAX_PIXELS},
                )

            # 2. Channel count check
            if count != 2:
                raise InvalidChannelCountError(
                    f"Flood input requires exactly 2 bands (VV, VH); received {count}.",
                    details={"received_bands": count, "expected_bands": 2},
                )

            # Band order check: reject if explicitly labeled in non-(VV, VH) order
            descriptions = src.descriptions
            if descriptions and any(d for d in descriptions):
                d1 = (descriptions[0] or "").strip().upper()
                d2 = (descriptions[1] or "").strip().upper()
                is_vv_vh = ("VV" in d1) and ("VH" in d2)
                if not is_vv_vh:
                    raise InvalidInputError(
                        "Expected Sentinel-1 bands in VV, VH order; "
                        f"received descriptions: {descriptions}.",
                        details={"descriptions": list(descriptions), "expected": ["VV", "VH"]},
                    )

            # 3. Georeferencing requirement
            if src.crs is None or not bool(src.crs):
                raise NotGeoreferencedError(
                    "Flood GeoTIFF must be georeferenced with a valid "
                    "Coordinate Reference System (CRS). Missing or invalid CRS.",
                    details={"crs": str(src.crs)},
                )

            # Validate affine transform is non-singular
            transform = src.transform
            determinant = transform.a * transform.e - transform.b * transform.d
            if abs(determinant) < 1e-15:
                raise InvalidInputError(
                    "Input raster has a singular or degenerate affine transform.",
                    details={"transform": tuple(transform), "determinant": determinant},
                )

            # 4. Read pixels and convert nodata to NaN
            raw_data = src.read().astype(np.float32)
            nodata_val = src.nodata
            if nodata_val is not None:
                raw_data[raw_data == nodata_val] = np.nan

            # 5. Check valid pixel proportion (reject mostly-invalid scenes < 10% valid)
            valid_mask = np.isfinite(raw_data).all(axis=0)
            valid_pixel_count = int(np.count_nonzero(valid_mask))
            valid_fraction = valid_pixel_count / pixel_count if pixel_count > 0 else 0.0
            if valid_fraction < 0.10:
                raise InvalidInputError(
                    f"Raster contains insufficient valid data "
                    f"({round(valid_fraction * 100, 1)}% valid pixels; minimum 10% required).",
                    details={
                        "valid_pixel_count": valid_pixel_count,
                        "total_pixel_count": pixel_count,
                        "valid_percentage": round(valid_fraction * 100, 2),
                        "minimum_required_percentage": 10.0,
                    },
                )

            # 6. Check for linear power backscatter (must be in decibels dB)
            # In dB, Sentinel-1 backscatter values are in range -35 to 0 dB (mean ~ -10 to -17 dB).
            # Linear power values are non-negative (>= 0.0, typically 0.001 to 0.5).
            vv_valid = raw_data[0][valid_mask]
            vh_valid = raw_data[1][valid_mask]
            if vv_valid.size > 0 and vh_valid.size > 0:
                vv_min = float(np.min(vv_valid))
                vh_min = float(np.min(vh_valid))
                vv_median = float(np.median(vv_valid))
                vh_median = float(np.median(vh_valid))

                if vv_min >= 0.0 or vh_min >= 0.0 or vv_median >= 0.0 or vh_median >= 0.0:
                    raise InvalidInputError(
                        "Sentinel-1 input appears to be in linear power rather than decibels (dB). "
                        f"Observed medians: VV={vv_median:.2f}, VH={vh_median:.2f}. "
                        "Backscatter must be provided in decibels (dB).",
                        details={
                            "vv_min": round(vv_min, 4),
                            "vh_min": round(vh_min, 4),
                            "vv_median": round(vv_median, 4),
                            "vh_median": round(vh_median, 4),
                            "expected_range": "Typically -35 to 0 dB",
                        },
                    )

            # 5. Compute WGS84 EPSG:4326 footprint polygon
            try:
                west, south, east, north = transform_bounds(src.crs, "EPSG:4326", *src.bounds)
                footprint_geojson = {
                    "type": "Polygon",
                    "coordinates": [
                        [
                            [west, south],
                            [west, north],
                            [east, north],
                            [east, south],
                            [west, south],
                        ]
                    ],
                }
            except Exception as exc:
                raise InvalidInputError(
                    f"Failed to transform raster bounds to EPSG:4326: {exc}"
                ) from exc

            crs_str = src.crs.to_string()
            bounds_tuple = (west, south, east, north)

            return ValidatedRasterInput(
                image=raw_data,
                channels=count,
                height=height,
                width=width,
                crs=crs_str,
                transform=src.transform,
                bounds=bounds_tuple,
                is_georeferenced=True,
                format="GeoTIFF",
                footprint_geojson=footprint_geojson,
            )

    except (RasterioIOError, Exception) as exc:
        if isinstance(
            exc,
            (
                InvalidInputError,
                InvalidChannelCountError,
                NotGeoreferencedError,
                UnsupportedFormatError,
            ),
        ):
            raise
        raise InvalidInputError(
            f"Failed to read or decode GeoTIFF raster: {exc}",
            details={"error": str(exc)},
        ) from exc


def validate_landslide_input(file_path: Path) -> ValidatedRasterInput:
    """Validate landslide hazard raster or patch per CONTRACTS.md Section 6.

    Requirements:
    - Format: GeoTIFF (.tif/.tiff) or HDF5 (.h5/.hdf5)
    - Channels: 14 (B1-B12 Sentinel-2, B13 slope, B14 DEM)
    - Georeferencing: Optional. If absent, no footprint or map overlay is produced.
    """
    settings = get_settings()
    suffix = file_path.suffix.lower()

    if suffix in (".h5", ".hdf5"):
        return _validate_landslide_hdf5(file_path, settings.MAX_PIXELS)
    return _validate_landslide_geotiff(file_path, settings.MAX_PIXELS)


def _validate_landslide_hdf5(file_path: Path, max_pixels: int) -> ValidatedRasterInput:
    """Validate and load Landslide4Sense HDF5 file."""
    try:
        with h5py.File(file_path, "r") as h5f:
            # Expected dataset key 'img'
            if "img" in h5f:
                dset = h5f["img"]
            elif len(h5f.keys()) == 1:
                first_key = list(h5f.keys())[0]
                dset = h5f[first_key]
            else:
                raise InvalidInputError(
                    "Landslide HDF5 file must contain a dataset named 'img'.",
                    details={"available_keys": list(h5f.keys())},
                )

            shape = dset.shape
            # Handle (H, W, 14) or (14, H, W)
            if len(shape) != 3:
                raise InvalidInputError(
                    f"Landslide HDF5 dataset must be 3-dimensional; received shape {shape}."
                )

            if shape[-1] == 14:
                height, width, channels = shape
                if height * width > max_pixels:
                    raise InvalidInputError(
                        f"HDF5 patch size ({width}x{height}) exceeds limit of {max_pixels} pixels."
                    )
                # Load and transpose to (channels, height, width)
                arr = dset[:].astype(np.float32)
                arr = np.transpose(arr, (2, 0, 1))
            elif shape[0] == 14:
                channels, height, width = shape
                if height * width > max_pixels:
                    raise InvalidInputError(
                        f"HDF5 patch size ({width}x{height}) exceeds limit of {max_pixels} pixels."
                    )
                arr = dset[:].astype(np.float32)
            else:
                raise InvalidChannelCountError(
                    f"Landslide input needs 14 bands; received {shape}.",
                    details={"shape": list(shape), "expected_channels": 14},
                )

            # HDF5 is always non-georeferenced
            return ValidatedRasterInput(
                image=arr,
                channels=14,
                height=height,
                width=width,
                crs=None,
                transform=None,
                bounds=None,
                is_georeferenced=False,
                format="HDF5",
                footprint_geojson=None,
            )
    except Exception as exc:
        if isinstance(exc, (InvalidInputError, InvalidChannelCountError)):
            raise
        raise InvalidInputError(
            f"Failed to read or decode HDF5 dataset: {exc}",
            details={"error": str(exc)},
        ) from exc


def _validate_landslide_geotiff(file_path: Path, max_pixels: int) -> ValidatedRasterInput:
    """Validate and load 14-channel Landslide GeoTIFF."""
    try:
        with rasterio.open(file_path) as src:
            width = src.width
            height = src.height
            count = src.count

            # 1. Dimension check before reading
            pixel_count = width * height
            if pixel_count > max_pixels:
                raise InvalidInputError(
                    f"Raster dimensions ({width}x{height} = {pixel_count} pixels) "
                    f"exceed the system limit of {max_pixels} pixels.",
                    details={"width": width, "height": height, "max_pixels": max_pixels},
                )

            # 2. Channel count check
            if count != 14:
                raise InvalidChannelCountError(
                    f"Landslide input needs 14 bands; received {count}.",
                    details={"received_bands": count, "expected_bands": 14},
                )

            # 3. Read pixels and convert nodata to NaN
            raw_data = src.read().astype(np.float32)
            nodata_val = src.nodata
            if nodata_val is not None:
                raw_data[raw_data == nodata_val] = np.nan

            # 4. Optional Georeferencing
            is_georef = src.crs is not None and bool(src.crs)
            footprint_geojson = None
            crs_str = None
            bounds_tuple = None

            if is_georef:
                try:
                    west, south, east, north = transform_bounds(src.crs, "EPSG:4326", *src.bounds)
                    footprint_geojson = {
                        "type": "Polygon",
                        "coordinates": [
                            [
                                [west, south],
                                [west, north],
                                [east, north],
                                [east, south],
                                [west, south],
                            ]
                        ],
                    }
                    crs_str = src.crs.to_string()
                    bounds_tuple = (west, south, east, north)
                except Exception:
                    is_georef = False

            return ValidatedRasterInput(
                image=raw_data,
                channels=count,
                height=height,
                width=width,
                crs=crs_str,
                transform=src.transform if is_georef else None,
                bounds=bounds_tuple,
                is_georeferenced=is_georef,
                format="GeoTIFF",
                footprint_geojson=footprint_geojson,
            )

    except Exception as exc:
        if isinstance(exc, (InvalidInputError, InvalidChannelCountError)):
            raise
        raise InvalidInputError(
            f"Failed to read or decode GeoTIFF raster: {exc}",
            details={"error": str(exc)},
        ) from exc
