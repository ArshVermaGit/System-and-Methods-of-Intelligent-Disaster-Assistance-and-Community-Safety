"""Geospatial output generation for raster masks, GeoTIFFs, PNG overlays, and GeoJSON."""

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional

import geopandas as gpd
import numpy as np
import rasterio
from PIL import Image
from rasterio.enums import Resampling
from rasterio.features import shapes
from rasterio.warp import calculate_default_transform, reproject, transform_bounds
from shapely.geometry import mapping, shape
from shapely.ops import unary_union

from backend.app.core.config import get_settings
from backend.app.services.contracts import PredictionResult
from backend.app.services.input_validation import ValidatedRasterInput

# Standard overlay color palettes (RGBA)
FLOOD_COLOR = (30, 144, 255, 200)  # Distinct blue
LANDSLIDE_COLOR = (230, 81, 0, 220)  # Distinct amber/orange


@dataclass
class AssessmentArtifacts:
    """Paths and summary metrics generated for an assessment."""

    result_dir: Path
    relative_result_path: str
    mask_tif_path: Path
    probability_tif_path: Path
    overlay_png_path: Path
    mask_geojson_path: Optional[Path]
    metadata_json_path: Path
    summary: Dict[str, Any]
    overlay_bounds: Optional[List[List[float]]]
    location_geojson: Optional[Dict[str, Any]]
    hazard_area_m2: Optional[float]


def generate_assessment_outputs(
    assessment_id: str,
    hazard_type: str,
    validated_input: ValidatedRasterInput,
    prediction: PredictionResult,
    threshold: float = 0.5,
) -> AssessmentArtifacts:
    """Produce all GIS outputs, GeoTIFF rasters, transparent overlays, and summary metrics.

    Output layout matches CONTRACTS.md Section 8:
    results/<hazard>/<assessment_id>/
      - mask.tif
      - probability.tif
      - overlay.png
      - mask.geojson (georeferenced only)
      - metadata.json
    """
    settings = get_settings()
    storage_root = settings.storage_path
    hazard_dir = storage_root / hazard_type
    result_dir = hazard_dir / assessment_id
    result_dir.mkdir(parents=True, exist_ok=True)

    relative_path = f"{settings.STORAGE_DIR}/{hazard_type}/{assessment_id}"

    mask = prediction.mask
    prob = prediction.probability

    height, width = mask.shape
    is_georef = validated_input.is_georeferenced and (validated_input.crs is not None)

    # 1. Summary calculations
    hazard_pixels = int(np.sum(mask == 1))
    valid_pixels = int(np.sum(mask != 255))
    hazard_fraction = float(hazard_pixels / valid_pixels) if valid_pixels > 0 else 0.0

    hazard_area_m2: Optional[float] = None
    mask_geojson_path: Optional[Path] = None

    # 2. Polygonize mask and compute projected area in UTM
    if is_georef:
        try:
            hazard_shapes = [
                shape(geom)
                for geom, val in shapes(
                    mask,
                    mask=(mask == 1),
                    transform=validated_input.transform,
                )
            ]
            if hazard_shapes:
                merged_geom = unary_union(hazard_shapes)
                gdf_native = gpd.GeoDataFrame(
                    geometry=[merged_geom],
                    crs=validated_input.crs,
                )
                gdf_4326 = gdf_native.to_crs("EPSG:4326")

                # Compute area in accurate projected UTM CRS (never in degrees)
                utm_crs = gdf_4326.estimate_utm_crs()
                gdf_utm = gdf_4326.to_crs(utm_crs)
                hazard_area_m2 = float(gdf_utm.geometry.area.sum())

                # Save mask.geojson in EPSG:4326
                geojson_dict = {
                    "type": "FeatureCollection",
                    "features": [
                        {
                            "type": "Feature",
                            "properties": {
                                "hazard_type": hazard_type,
                                "assessment_id": assessment_id,
                                "threshold": threshold,
                            },
                            "geometry": mapping(gdf_4326.geometry.iloc[0]),
                        }
                    ],
                }
            else:
                hazard_area_m2 = 0.0
                geojson_dict = {
                    "type": "FeatureCollection",
                    "features": [],
                }

            mask_geojson_path = result_dir / "mask.geojson"
            with open(mask_geojson_path, "w", encoding="utf-8") as f:
                json.dump(geojson_dict, f)

        except Exception:
            # Fallback if vectorization fails
            hazard_area_m2 = None
            mask_geojson_path = None

    # 3. Write mask.tif and probability.tif
    mask_tif_path = result_dir / "mask.tif"
    prob_tif_path = result_dir / "probability.tif"

    if is_georef:
        profile_base = {
            "driver": "GTiff",
            "height": height,
            "width": width,
            "count": 1,
            "crs": validated_input.crs,
            "transform": validated_input.transform,
            "compress": "lzw",
        }
        with rasterio.open(
            mask_tif_path,
            "w",
            **profile_base,
            dtype=rasterio.uint8,
            nodata=255,
        ) as dst:
            dst.write(mask, 1)

        with rasterio.open(
            prob_tif_path,
            "w",
            **profile_base,
            dtype=rasterio.float32,
            nodata=np.nan,
        ) as dst:
            dst.write(prob, 1)
    else:
        # Non-georeferenced standard TIFF
        with rasterio.open(
            mask_tif_path,
            "w",
            driver="GTiff",
            height=height,
            width=width,
            count=1,
            dtype=rasterio.uint8,
        ) as dst:
            dst.write(mask, 1)

        with rasterio.open(
            prob_tif_path,
            "w",
            driver="GTiff",
            height=height,
            width=width,
            count=1,
            dtype=rasterio.float32,
        ) as dst:
            dst.write(prob, 1)

    # 4. Generate transparent RGBA overlay.png (EPSG:3857 reprojected if georeferenced)
    overlay_png_path = result_dir / "overlay.png"
    overlay_bounds: Optional[List[List[float]]] = None
    hazard_rgba = FLOOD_COLOR if hazard_type == "flood" else LANDSLIDE_COLOR

    if is_georef:
        # Reproject mask to Web Mercator EPSG:3857 for web map tiling
        dst_crs = "EPSG:3857"
        src_crs = validated_input.crs
        src_transform = validated_input.transform

        transform_3857, width_3857, height_3857 = calculate_default_transform(
            src_crs,
            dst_crs,
            width,
            height,
            *transform_bounds(
                src_crs, src_crs, *rasterio.transform.array_bounds(height, width, src_transform)
            ),
        )

        dst_mask = np.zeros((height_3857, width_3857), dtype=np.uint8)
        reproject(
            source=mask,
            destination=dst_mask,
            src_transform=src_transform,
            src_crs=src_crs,
            dst_transform=transform_3857,
            dst_crs=dst_crs,
            resampling=Resampling.nearest,
            src_nodata=255,
            dst_nodata=255,
        )

        # Compute corner bounds of reprojected grid in EPSG:4326
        grid_bounds_3857 = rasterio.transform.array_bounds(height_3857, width_3857, transform_3857)
        w, s, e, n = transform_bounds(dst_crs, "EPSG:4326", *grid_bounds_3857)
        overlay_bounds = [[s, w], [n, e]]

        # Render RGBA
        rgba = np.zeros((height_3857, width_3857, 4), dtype=np.uint8)
        rgba[dst_mask == 1] = hazard_rgba
        Image.fromarray(rgba, mode="RGBA").save(overlay_png_path, format="PNG")
    else:
        # Pixel preview for non-georeferenced images
        overlay_bounds = None
        rgba = np.zeros((height, width, 4), dtype=np.uint8)
        rgba[mask == 1] = hazard_rgba
        Image.fromarray(rgba, mode="RGBA").save(overlay_png_path, format="PNG")

    # 5. Build summary payload
    summary_dict = {
        "hazard_pixel_count": hazard_pixels,
        "valid_pixel_count": valid_pixels,
        "hazard_fraction": round(hazard_fraction, 4),
        "hazard_area_m2": round(hazard_area_m2, 2) if hazard_area_m2 is not None else None,
        "threshold": threshold,
    }

    # 6. Save metadata.json
    metadata_json_path = result_dir / "metadata.json"
    full_metadata = {
        "assessment_id": assessment_id,
        "hazard_type": hazard_type,
        "is_georeferenced": is_georef,
        "summary": summary_dict,
        "model_metadata": prediction.metadata,
        "overlay_bounds": overlay_bounds,
    }
    with open(metadata_json_path, "w", encoding="utf-8") as f:
        json.dump(full_metadata, f, indent=2)

    return AssessmentArtifacts(
        result_dir=result_dir,
        relative_result_path=relative_path,
        mask_tif_path=mask_tif_path,
        probability_tif_path=prob_tif_path,
        overlay_png_path=overlay_png_path,
        mask_geojson_path=mask_geojson_path,
        metadata_json_path=metadata_json_path,
        summary=summary_dict,
        overlay_bounds=overlay_bounds,
        location_geojson=validated_input.footprint_geojson,
        hazard_area_m2=hazard_area_m2,
    )
