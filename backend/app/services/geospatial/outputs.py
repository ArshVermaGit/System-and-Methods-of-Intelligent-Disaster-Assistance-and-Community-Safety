"""Geospatial output generation for raster masks, GeoTIFFs, PNG overlays, and GeoJSON."""

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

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
from backend.app.services.geospatial.permanent_water import sample_permanent_water
from backend.app.services.input_validation import ValidatedRasterInput

# Standard overlay color palettes (RGBA)
FLOOD_INUNDATION_COLOR = (30, 144, 255, 230)  # Bright blue for inundation outside permanent water
PERMANENT_WATER_COLOR = (0, 168, 204, 180)  # Deep cyan / teal for permanent water baseline
LANDSLIDE_COLOR = (230, 81, 0, 220)  # Distinct amber/orange for landslide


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


def _compute_utm_area_m2(
    feature_shapes: List[Any],
    crs: Any,
) -> Tuple[Optional[float], Optional[Any]]:
    """Compute projected area in square meters using dynamic per-scene UTM CRS."""
    if not feature_shapes:
        return 0.0, None

    merged_geom = unary_union(feature_shapes)
    if merged_geom.is_empty:
        return 0.0, None

    gdf_native = gpd.GeoDataFrame(geometry=[merged_geom], crs=crs)
    gdf_4326 = gdf_native.to_crs("EPSG:4326")

    # Dynamically estimate the best UTM projection based on scene geometry centroid
    utm_crs = gdf_4326.estimate_utm_crs()
    gdf_utm = gdf_4326.to_crs(utm_crs)
    area_m2 = float(gdf_utm.geometry.area.sum())

    return area_m2, gdf_4326.geometry.iloc[0]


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
    total_pixels = height * width
    is_georef = validated_input.is_georeferenced and (validated_input.crs is not None)

    # 1. Base pixel counts
    valid_pixels = int(np.sum(mask != 255))
    usable_data_percent = round((valid_pixels / total_pixels) * 100, 2) if total_pixels > 0 else 0.0

    # 2. Permanent water separation (flood only)
    permanent_water_mask = np.zeros((height, width), dtype=bool)
    pw_attribution: Optional[str] = None
    pw_note: Optional[str] = None
    pw_threshold = settings.PERMANENT_WATER_OCCURRENCE_THRESHOLD

    if hazard_type == "flood" and is_georef and validated_input.bounds:
        pw_result = sample_permanent_water(
            target_shape=(height, width),
            target_crs=validated_input.crs,
            target_transform=validated_input.transform,
            bounds_4326=validated_input.bounds,
        )
        permanent_water_mask = pw_result.mask
        pw_attribution = pw_result.attribution
        pw_note = pw_result.note
        pw_threshold = pw_result.occurrence_threshold

    detected_water_mask = mask == 1
    if hazard_type == "flood":
        perm_water_mask = detected_water_mask & permanent_water_mask
        inundated_water_mask = detected_water_mask & (~permanent_water_mask)
        hazard_pixels = int(np.sum(inundated_water_mask))
    else:
        perm_water_mask = np.zeros((height, width), dtype=bool)
        inundated_water_mask = detected_water_mask
        hazard_pixels = int(np.sum(detected_water_mask))

    hazard_fraction = float(hazard_pixels / valid_pixels) if valid_pixels > 0 else 0.0

    # 3. Vectorization & per-scene dynamic UTM area calculation
    hazard_area_m2: Optional[float] = None
    all_water_area_m2: Optional[float] = None
    perm_water_area_m2: Optional[float] = None
    inundated_water_area_m2: Optional[float] = None
    mask_geojson_path: Optional[Path] = None

    if is_georef:
        try:
            geojson_features = []

            if hazard_type == "flood":
                # Compute all water area
                all_shapes = [
                    shape(geom)
                    for geom, val in shapes(
                        mask,
                        mask=detected_water_mask,
                        transform=validated_input.transform,
                    )
                ]
                all_water_area_m2, all_geom_4326 = _compute_utm_area_m2(
                    all_shapes, validated_input.crs
                )

                # Compute inundated water area (water outside usual water bodies)
                inundated_shapes = [
                    shape(geom)
                    for geom, val in shapes(
                        mask,
                        mask=inundated_water_mask,
                        transform=validated_input.transform,
                    )
                ]
                inundated_water_area_m2, inun_geom_4326 = _compute_utm_area_m2(
                    inundated_shapes, validated_input.crs
                )
                hazard_area_m2 = inundated_water_area_m2

                if inun_geom_4326 is not None:
                    geojson_features.append(
                        {
                            "type": "Feature",
                            "properties": {
                                "hazard_type": "flood",
                                "water_class": "inundated_water",
                                "label": "Water outside usual water bodies",
                                "assessment_id": assessment_id,
                                "threshold": threshold,
                            },
                            "geometry": mapping(inun_geom_4326),
                        }
                    )

                # Compute permanent water area
                perm_shapes = [
                    shape(geom)
                    for geom, val in shapes(
                        mask,
                        mask=perm_water_mask,
                        transform=validated_input.transform,
                    )
                ]
                perm_water_area_m2, perm_geom_4326 = _compute_utm_area_m2(
                    perm_shapes, validated_input.crs
                )

                if perm_geom_4326 is not None:
                    geojson_features.append(
                        {
                            "type": "Feature",
                            "properties": {
                                "hazard_type": "flood",
                                "water_class": "permanent_water",
                                "label": "Permanent water body",
                                "source": pw_attribution,
                                "assessment_id": assessment_id,
                                "threshold": threshold,
                            },
                            "geometry": mapping(perm_geom_4326),
                        }
                    )
            else:
                # Landslide hazard
                landslide_shapes = [
                    shape(geom)
                    for geom, val in shapes(
                        mask,
                        mask=(mask == 1),
                        transform=validated_input.transform,
                    )
                ]
                hazard_area_m2, ls_geom_4326 = _compute_utm_area_m2(
                    landslide_shapes, validated_input.crs
                )
                if ls_geom_4326 is not None:
                    geojson_features.append(
                        {
                            "type": "Feature",
                            "properties": {
                                "hazard_type": hazard_type,
                                "assessment_id": assessment_id,
                                "threshold": threshold,
                            },
                            "geometry": mapping(ls_geom_4326),
                        }
                    )

            geojson_dict = {
                "type": "FeatureCollection",
                "features": geojson_features,
            }

            mask_geojson_path = result_dir / "mask.geojson"
            with open(mask_geojson_path, "w", encoding="utf-8") as f:
                json.dump(geojson_dict, f)

        except Exception:
            hazard_area_m2 = None
            mask_geojson_path = None

    # 4. Write mask.tif and probability.tif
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

    # 5. Generate transparent RGBA overlay.png
    overlay_png_path = result_dir / "overlay.png"
    overlay_bounds: Optional[List[List[float]]] = None

    # Categorical raster for rendering:
    # 0 = dry/background, 1 = hazard/inundation, 2 = permanent water, 255 = nodata
    cat_mask = np.zeros((height, width), dtype=np.uint8)
    cat_mask[mask == 255] = 255
    if hazard_type == "flood":
        cat_mask[perm_water_mask] = 2
        cat_mask[inundated_water_mask] = 1
    else:
        cat_mask[mask == 1] = 1

    if is_georef:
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

        dst_cat = np.full((height_3857, width_3857), fill_value=255, dtype=np.uint8)
        reproject(
            source=cat_mask,
            destination=dst_cat,
            src_transform=src_transform,
            src_crs=src_crs,
            dst_transform=transform_3857,
            dst_crs=dst_crs,
            resampling=Resampling.nearest,
            src_nodata=255,
            dst_nodata=255,
        )

        grid_bounds_3857 = rasterio.transform.array_bounds(height_3857, width_3857, transform_3857)
        w, s, e, n = transform_bounds(dst_crs, "EPSG:4326", *grid_bounds_3857)
        overlay_bounds = [[s, w], [n, e]]

        rgba = np.zeros((height_3857, width_3857, 4), dtype=np.uint8)
        if hazard_type == "flood":
            rgba[dst_cat == 1] = FLOOD_INUNDATION_COLOR
            rgba[dst_cat == 2] = PERMANENT_WATER_COLOR
        else:
            rgba[dst_cat == 1] = LANDSLIDE_COLOR

        Image.fromarray(rgba, mode="RGBA").save(overlay_png_path, format="PNG")
    else:
        overlay_bounds = None
        rgba = np.zeros((height, width, 4), dtype=np.uint8)
        if hazard_type == "flood":
            rgba[cat_mask == 1] = FLOOD_INUNDATION_COLOR
            rgba[cat_mask == 2] = PERMANENT_WATER_COLOR
        else:
            rgba[cat_mask == 1] = LANDSLIDE_COLOR
        Image.fromarray(rgba, mode="RGBA").save(overlay_png_path, format="PNG")

    # 6. Build summary payload
    summary_dict: Dict[str, Any] = {
        "hazard_pixel_count": hazard_pixels,
        "valid_pixel_count": valid_pixels,
        "total_pixel_count": total_pixels,
        "usable_data_percent": usable_data_percent,
        "hazard_fraction": round(hazard_fraction, 4),
        "hazard_area_m2": round(hazard_area_m2, 2) if hazard_area_m2 is not None else None,
        "threshold": threshold,
    }

    if hazard_type == "flood":
        summary_dict.update(
            {
                "all_water_pixels": int(np.sum(detected_water_mask)),
                "all_water_area_m2": (
                    round(all_water_area_m2, 2) if all_water_area_m2 is not None else None
                ),
                "permanent_water_pixels": int(np.sum(perm_water_mask)),
                "permanent_water_area_m2": (
                    round(perm_water_area_m2, 2) if perm_water_area_m2 is not None else None
                ),
                "inundated_water_pixels": int(np.sum(inundated_water_mask)),
                "inundated_water_area_m2": (
                    round(inundated_water_area_m2, 2)
                    if inundated_water_area_m2 is not None
                    else None
                ),
                "permanent_water_threshold": pw_threshold,
                "permanent_water_attribution": pw_attribution,
                "permanent_water_note": pw_note,
            }
        )

    # 7. Save metadata.json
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
