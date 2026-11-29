"""Geospatial exposure analysis service combining hazard regions with reference layers."""

import json
import logging
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import geopandas as gpd
import numpy as np
import pyproj
import shapely
from shapely.geometry import shape
from shapely.ops import unary_union
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from backend.app.core.config import REPO_ROOT, get_settings
from backend.app.core.errors import (
    AssessmentNotCompletedError,
    NotFoundError,
    NotGeoreferencedError,
)
from backend.app.database.models import (
    AssessmentModel,
    ExposureLayerSummaryModel,
    ExposureResultModel,
    GeoFeatureModel,
)
from backend.app.schemas.exposure import (
    DEFAULT_EXPOSURE_DISCLAIMER,
    ExposureFeatureResult,
    ExposureLayerSummary,
    ExposureReport,
)
from backend.app.schemas.layer import ALLOWED_LAYER_TYPES

logger = logging.getLogger("nirvyx.services.exposure")


def _create_projector(source_crs: str, target_crs: Any) -> Any:
    """Return a vectorized geometry transformation callable using pyproj Transformer."""
    transformer = pyproj.Transformer.from_crs(source_crs, target_crs, always_xy=True)

    def _transform_geom(geom: Any) -> Any:
        return shapely.transform(
            geom,
            lambda coords: np.column_stack(transformer.transform(coords[:, 0], coords[:, 1])),
        )

    return _transform_geom


def run_exposure_analysis(
    db: Session,
    assessment_id: uuid.UUID,
    layers: Optional[List[str]] = None,
) -> ExposureReport:
    """Execute exposure analysis for an assessment across specified or all layers.

    1. Validates assessment status is 'completed' and is georeferenced.
    2. Loads footprint and dissolved hazard mask geometry.
    3. Projects to local UTM CRS for metric calculations.
    4. Selects candidate intersecting features with PostGIS ST_Intersects.
    5. Calculates overlap values, coverage %, and exposure %.
    6. Persists exposure results and layer summaries in one transaction.
    """
    # 1. Fetch assessment
    stmt = select(
        AssessmentModel,
        func.ST_AsGeoJSON(AssessmentModel.location).label("footprint_geojson"),
    ).where(AssessmentModel.assessment_id == assessment_id)
    row = db.execute(stmt).first()
    if not row:
        raise NotFoundError(f"Assessment '{assessment_id}' not found.")

    assessment, footprint_geojson = row

    if assessment.status != "completed":
        raise AssessmentNotCompletedError(
            f"Assessment '{assessment_id}' is not completed (status: '{assessment.status}'). "
            "Exposure analysis can only be run on completed assessments."
        )

    if not assessment.is_georeferenced or not footprint_geojson:
        raise NotGeoreferencedError(
            f"Assessment '{assessment_id}' is not georeferenced. "
            "Exposure analysis requires a spatial reference and footprint."
        )

    # Determine layers to analyse
    target_layers = layers if layers is not None else ALLOWED_LAYER_TYPES
    target_layers = [lyr for lyr in target_layers if lyr in ALLOWED_LAYER_TYPES]

    # 2. Parse footprint geometry (EPSG:4326)
    footprint_dict = json.loads(footprint_geojson)
    footprint_geom = shape(footprint_dict)

    # Estimate accurate UTM CRS for metric measurements
    gdf_footprint = gpd.GeoDataFrame(geometry=[footprint_geom], crs="EPSG:4326")
    utm_crs = gdf_footprint.estimate_utm_crs()

    to_utm = _create_projector("EPSG:4326", utm_crs)
    footprint_utm = to_utm(footprint_geom)

    # 3. Load hazard mask geometry (EPSG:4326) from disk or summary
    hazard_utm = None
    settings = get_settings()
    mask_geojson_path = None
    candidate_paths = []
    if assessment.result_path:
        p_res = Path(assessment.result_path)
        candidate_paths.append(p_res / "mask.geojson")
        if not p_res.is_absolute():
            candidate_paths.append(REPO_ROOT / p_res / "mask.geojson")
            candidate_paths.append(settings.storage_path.parent / p_res / "mask.geojson")
    candidate_paths.append(
        settings.storage_path
        / assessment.hazard_type
        / str(assessment.assessment_id)
        / "mask.geojson"
    )

    for p in candidate_paths:
        if p.exists():
            mask_geojson_path = p
            break

    if mask_geojson_path and mask_geojson_path.exists():
        try:
            with open(mask_geojson_path, "r", encoding="utf-8") as f:
                mask_data = json.load(f)
            features = mask_data.get("features", [])
            hazard_shapes = [shape(feat["geometry"]) for feat in features if feat.get("geometry")]
            if hazard_shapes:
                hazard_geom = unary_union(hazard_shapes)
                if not hazard_geom.is_empty:
                    hazard_utm = to_utm(hazard_geom)
        except Exception as exc:
            logger.warning(f"Could not load mask.geojson for assessment '{assessment_id}': {exc}")
            hazard_utm = None

    now = datetime.now(timezone.utc)
    all_summary_models: List[ExposureLayerSummaryModel] = []
    all_result_models: List[ExposureResultModel] = []
    report_features: List[ExposureFeatureResult] = []
    report_summaries: List[ExposureLayerSummary] = []
    footprint_wkt = footprint_geom.wkt

    # 4. Iterate over target layers
    for lyr in target_layers:
        # Spatial candidate selection using indexed ST_Intersects
        candidate_stmt = select(
            GeoFeatureModel.id,
            GeoFeatureModel.name,
            GeoFeatureModel.layer_type,
            func.ST_GeometryType(GeoFeatureModel.geom).label("geom_type"),
            func.ST_AsGeoJSON(GeoFeatureModel.geom).label("geojson"),
        ).where(
            GeoFeatureModel.layer_type == lyr,
            func.ST_Intersects(
                GeoFeatureModel.geom,
                func.ST_GeomFromText(footprint_wkt, 4326),
            ),
        )
        candidate_rows = db.execute(candidate_stmt).all()

        if not candidate_rows:
            # no_data status per CONTRACTS.md Section 3
            summary_model = ExposureLayerSummaryModel(
                assessment_id=assessment_id,
                layer_type=lyr,
                data_status="no_data",
                features_tested=0,
                features_exposed=0,
                exposed_area_m2=0.0,
                exposed_length_m=0.0,
                computed_at=now,
            )
            all_summary_models.append(summary_model)
            report_summaries.append(
                ExposureLayerSummary(
                    layer_type=lyr,
                    data_status="no_data",
                    features_tested=0,
                    features_exposed=0,
                    exposed_area_m2=0.0,
                    exposed_length_m=0.0,
                    computed_at=now,
                )
            )
            continue

        # Layer has features inside the footprint -> data_status = analysed
        features_tested = len(candidate_rows)
        features_exposed = 0
        layer_exposed_area = 0.0
        layer_exposed_length = 0.0

        for r in candidate_rows:
            fid = r.id
            fname = r.name
            feat_geom_4326 = shape(json.loads(r.geojson))
            feat_geom_utm = to_utm(feat_geom_4326)

            gtype = feat_geom_utm.geom_type
            is_exposed = False
            exposed_val = 0.0
            exposure_pct = 0.0
            coverage_pct = 100.0

            if gtype in ("Polygon", "MultiPolygon"):
                measure = "area_m2"
                total_val = float(feat_geom_utm.area)
                if total_val > 0.0:
                    # Coverage %: share of feature inside the analysed raster footprint
                    inter_footprint = feat_geom_utm.intersection(footprint_utm)
                    cov_area = float(inter_footprint.area) if not inter_footprint.is_empty else 0.0
                    coverage_pct = min(100.0, max(0.0, (cov_area / total_val) * 100.0))

                    if hazard_utm is not None and not hazard_utm.is_empty:
                        inter_hazard = feat_geom_utm.intersection(hazard_utm)
                        # Touching-only contact produces 0 area overlap -> not exposed
                        exposed_val = float(inter_hazard.area) if not inter_hazard.is_empty else 0.0

                    # Exposure threshold: > 1e-4 m2
                    if exposed_val > 1e-4:
                        is_exposed = True
                        exposure_pct = min(100.0, max(0.0, (exposed_val / total_val) * 100.0))
                        features_exposed += 1
                        layer_exposed_area += exposed_val

            elif gtype in ("LineString", "MultiLineString"):
                measure = "length_m"
                total_val = float(feat_geom_utm.length)
                if total_val > 0.0:
                    inter_footprint = feat_geom_utm.intersection(footprint_utm)
                    cov_len = float(inter_footprint.length) if not inter_footprint.is_empty else 0.0
                    coverage_pct = min(100.0, max(0.0, (cov_len / total_val) * 100.0))

                    if hazard_utm is not None and not hazard_utm.is_empty:
                        inter_hazard = feat_geom_utm.intersection(hazard_utm)
                        # Touching-only contact produces 0 length overlap -> not exposed
                        exposed_val = (
                            float(inter_hazard.length) if not inter_hazard.is_empty else 0.0
                        )

                    if exposed_val > 1e-4:
                        is_exposed = True
                        exposure_pct = min(100.0, max(0.0, (exposed_val / total_val) * 100.0))
                        features_exposed += 1
                        layer_exposed_length += exposed_val

            elif gtype in ("Point", "MultiPoint"):
                measure = "point"
                total_val = 1.0
                coverage_pct = 100.0 if footprint_utm.intersects(feat_geom_utm) else 0.0
                if (
                    hazard_utm is not None
                    and not hazard_utm.is_empty
                    and hazard_utm.intersects(feat_geom_utm)
                ):
                    exposed_val = 1.0
                    exposure_pct = 100.0
                    is_exposed = True
                    features_exposed += 1
                else:
                    exposed_val = 0.0
                    exposure_pct = 0.0
                    is_exposed = False
            else:
                # Fallback for unexpected types
                measure = "point"
                total_val = 1.0
                exposed_val = 0.0
                exposure_pct = 0.0
                coverage_pct = 100.0
                is_exposed = False

            # Create exposure result model
            result_model = ExposureResultModel(
                assessment_id=assessment_id,
                layer_type=lyr,
                feature_id=fid,
                feature_name=fname,
                geometry_type=gtype,
                measure=measure,
                total_value=round(total_val, 2),
                exposed_value=round(exposed_val, 2),
                exposure_percent=round(exposure_pct, 2),
                coverage_percent=round(coverage_pct, 2),
                is_exposed=is_exposed,
                computed_at=now,
            )
            all_result_models.append(result_model)

            # Contract: report features lists exposed features only
            if is_exposed:
                report_features.append(
                    ExposureFeatureResult(
                        feature_id=fid,
                        layer_type=lyr,
                        name=fname,
                        geometry_type=gtype,
                        measure=measure,  # type: ignore[arg-type]
                        total_value=round(total_val, 2),
                        exposed_value=round(exposed_val, 2),
                        exposure_percent=round(exposure_pct, 2),
                        coverage_percent=round(coverage_pct, 2),
                        is_exposed=True,
                    )
                )

        summary_model = ExposureLayerSummaryModel(
            assessment_id=assessment_id,
            layer_type=lyr,
            data_status="analysed",
            features_tested=features_tested,
            features_exposed=features_exposed,
            exposed_area_m2=round(layer_exposed_area, 2),
            exposed_length_m=round(layer_exposed_length, 2),
            computed_at=now,
        )
        all_summary_models.append(summary_model)
        report_summaries.append(
            ExposureLayerSummary(
                layer_type=lyr,
                data_status="analysed",
                features_tested=features_tested,
                features_exposed=features_exposed,
                exposed_area_m2=round(layer_exposed_area, 2),
                exposed_length_m=round(layer_exposed_length, 2),
                computed_at=now,
            )
        )

    # 5. Persist in one single transaction (recompute replaces old rows for target_layers)
    db.execute(
        delete(ExposureResultModel).where(
            ExposureResultModel.assessment_id == assessment_id,
            ExposureResultModel.layer_type.in_(target_layers),
        )
    )
    db.execute(
        delete(ExposureLayerSummaryModel).where(
            ExposureLayerSummaryModel.assessment_id == assessment_id,
            ExposureLayerSummaryModel.layer_type.in_(target_layers),
        )
    )

    db.add_all(all_summary_models)
    db.add_all(all_result_models)
    db.commit()

    return ExposureReport(
        assessment_id=assessment_id,
        disclaimer=DEFAULT_EXPOSURE_DISCLAIMER,
        layers=report_summaries,
        features=report_features,
    )


def get_exposure_report(
    db: Session,
    assessment_id: uuid.UUID,
) -> ExposureReport:
    """Retrieve existing exposure report from database or raise errors if missing/incomplete."""
    # Check assessment existence and status
    assessment = db.get(AssessmentModel, assessment_id)
    if not assessment:
        raise NotFoundError(f"Assessment '{assessment_id}' not found.")

    if assessment.status != "completed":
        raise AssessmentNotCompletedError(
            f"Assessment '{assessment_id}' is not completed (status: '{assessment.status}')."
        )

    if not assessment.is_georeferenced:
        raise NotGeoreferencedError(f"Assessment '{assessment_id}' is not georeferenced.")

    # Fetch summaries
    summary_stmt = (
        select(ExposureLayerSummaryModel)
        .where(ExposureLayerSummaryModel.assessment_id == assessment_id)
        .order_by(ExposureLayerSummaryModel.layer_type.asc())
    )
    summary_rows = db.execute(summary_stmt).scalars().all()

    # Fetch exposed features only per contract
    features_stmt = (
        select(ExposureResultModel)
        .where(
            ExposureResultModel.assessment_id == assessment_id,
            ExposureResultModel.is_exposed.is_(True),
        )
        .order_by(ExposureResultModel.layer_type.asc(), ExposureResultModel.id.asc())
    )
    feature_rows = db.execute(features_stmt).scalars().all()

    summaries = [
        ExposureLayerSummary(
            layer_type=s.layer_type,
            data_status=s.data_status,  # type: ignore[arg-type]
            features_tested=s.features_tested,
            features_exposed=s.features_exposed,
            exposed_area_m2=s.exposed_area_m2,
            exposed_length_m=s.exposed_length_m,
            computed_at=s.computed_at,
        )
        for s in summary_rows
    ]

    features = [
        ExposureFeatureResult(
            feature_id=f.feature_id,
            layer_type=f.layer_type,
            name=f.feature_name,
            geometry_type=f.geometry_type,
            measure=f.measure,  # type: ignore[arg-type]
            total_value=f.total_value,
            exposed_value=f.exposed_value,
            exposure_percent=f.exposure_percent,
            coverage_percent=f.coverage_percent,
            is_exposed=f.is_exposed,
        )
        for f in feature_rows
    ]

    return ExposureReport(
        assessment_id=assessment_id,
        disclaimer=DEFAULT_EXPOSURE_DISCLAIMER,
        layers=summaries,
        features=features,
    )


def get_exposure_geojson(
    db: Session,
    assessment_id: uuid.UUID,
) -> Dict[str, Any]:
    """Retrieve exposed features as a GeoJSON FeatureCollection."""
    assessment = db.get(AssessmentModel, assessment_id)
    if not assessment:
        raise NotFoundError(f"Assessment '{assessment_id}' not found.")

    if assessment.status != "completed":
        raise AssessmentNotCompletedError(
            f"Assessment '{assessment_id}' is not completed (status: '{assessment.status}')."
        )

    if not assessment.is_georeferenced:
        raise NotGeoreferencedError(f"Assessment '{assessment_id}' is not georeferenced.")

    stmt = (
        select(
            ExposureResultModel,
            func.ST_AsGeoJSON(GeoFeatureModel.geom).label("geojson"),
        )
        .join(GeoFeatureModel, ExposureResultModel.feature_id == GeoFeatureModel.id)
        .where(
            ExposureResultModel.assessment_id == assessment_id,
            ExposureResultModel.is_exposed.is_(True),
        )
    )
    rows = db.execute(stmt).all()

    features_json = []
    for exp, geojson_str in rows:
        geom_dict = json.loads(geojson_str) if geojson_str else {}
        features_json.append(
            {
                "type": "Feature",
                "id": exp.feature_id,
                "geometry": geom_dict,
                "properties": {
                    "feature_id": exp.feature_id,
                    "layer_type": exp.layer_type,
                    "name": exp.feature_name,
                    "geometry_type": exp.geometry_type,
                    "measure": exp.measure,
                    "total_value": exp.total_value,
                    "exposed_value": exp.exposed_value,
                    "exposure_percent": exp.exposure_percent,
                    "coverage_percent": exp.coverage_percent,
                    "is_exposed": exp.is_exposed,
                },
            }
        )

    return {
        "type": "FeatureCollection",
        "features": features_json,
    }
