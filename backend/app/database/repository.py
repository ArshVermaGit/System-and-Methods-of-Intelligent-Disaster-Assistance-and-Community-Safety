"""Repository operations for database persistence and querying."""

import json
import uuid
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.app.core.config import get_settings
from backend.app.database.models import AssessmentModel
from backend.app.schemas.assessment import (
    AssessmentErrorInfo,
    AssessmentLinks,
    AssessmentResponse,
    AssessmentSummary,
)


def model_to_response(
    model: AssessmentModel,
    geojson_str: Optional[str] = None,
    bounds_tuple: Optional[
        Tuple[
            Optional[float],
            Optional[float],
            Optional[float],
            Optional[float],
        ]
    ] = None,
) -> AssessmentResponse:
    """Convert an AssessmentModel into an AssessmentResponse matching CONTRACTS.md."""
    location_dict: Optional[Dict[str, Any]] = None
    if geojson_str:
        try:
            location_dict = json.loads(geojson_str)
        except Exception:
            location_dict = None

    bounds: Optional[List[float]] = None
    overlay_bounds: Optional[List[List[float]]] = None

    if bounds_tuple and all(v is not None for v in bounds_tuple):
        xmin, ymin, xmax, ymax = bounds_tuple
        if xmin is not None and ymin is not None and xmax is not None and ymax is not None:
            bounds = [float(xmin), float(ymin), float(xmax), float(ymax)]
            overlay_bounds = [[float(ymin), float(xmin)], [float(ymax), float(xmax)]]

    # Prefer exact reprojected grid overlay_bounds from metadata.json when available
    if model.result_path:
        try:
            settings = get_settings()
            meta_path = settings.storage_path.parent / model.result_path / "metadata.json"
            if meta_path.exists():
                with open(meta_path, "r", encoding="utf-8") as f:
                    meta = json.load(f)
                    if meta.get("overlay_bounds"):
                        overlay_bounds = meta["overlay_bounds"]
        except Exception:
            pass

    summary_obj: Optional[AssessmentSummary] = None
    if model.status == "completed" and model.summary:
        try:
            summary_obj = AssessmentSummary(**model.summary)
        except Exception:
            summary_obj = None

    aid = str(model.assessment_id)
    if model.status == "completed":
        links = AssessmentLinks(
            overlay=f"/api/assessments/{aid}/overlay.png",
            mask_geojson=(
                f"/api/assessments/{aid}/mask.geojson" if model.is_georeferenced else None
            ),
            mask=f"/api/assessments/{aid}/files/mask",
            probability=f"/api/assessments/{aid}/files/probability",
        )
    else:
        links = AssessmentLinks()

    error_obj: Optional[AssessmentErrorInfo] = None
    if model.error_code:
        error_obj = AssessmentErrorInfo(
            code=model.error_code,
            message=model.error_message or "Unknown error",
        )

    return AssessmentResponse(
        assessment_id=model.assessment_id,
        hazard_type=model.hazard_type,  # type: ignore[arg-type]
        status=model.status,  # type: ignore[arg-type]
        publication_status=getattr(model, "publication_status", "pending_review"),  # type: ignore[arg-type]
        product_id=getattr(model, "product_id", None),
        orbit_direction=getattr(model, "orbit_direction", None),
        processing_settings=getattr(model, "processing_settings", None),
        area_id=getattr(model, "area_id", None),
        published_at=getattr(model, "published_at", None),
        published_by=getattr(model, "published_by", None),
        withdrawn_at=getattr(model, "withdrawn_at", None),
        withdrawn_by=getattr(model, "withdrawn_by", None),
        withdrawal_reason=getattr(model, "withdrawal_reason", None),
        copernicus_credit=getattr(model, "copernicus_credit", None),
        source_name=model.source_name,
        acquisition_time=model.acquisition_time,
        processing_time=model.processing_time,
        processing_duration_ms=model.processing_duration_ms,
        model_version=model.model_version,
        is_georeferenced=model.is_georeferenced,
        location=location_dict,
        bounds=bounds,
        overlay_bounds=overlay_bounds,
        result_path=model.result_path,
        summary=summary_obj,
        links=links,
        error=error_obj,
        created_at=model.created_at,
    )


def get_assessment(
    db: Session,
    assessment_id: uuid.UUID,
) -> Optional[AssessmentResponse]:
    """Retrieve an assessment by its unique assessment_id."""
    stmt = select(
        AssessmentModel,
        func.ST_AsGeoJSON(AssessmentModel.location).label("geojson"),
        func.ST_XMin(AssessmentModel.location).label("xmin"),
        func.ST_YMin(AssessmentModel.location).label("ymin"),
        func.ST_XMax(AssessmentModel.location).label("xmax"),
        func.ST_YMax(AssessmentModel.location).label("ymax"),
    ).where(AssessmentModel.assessment_id == assessment_id)

    row = db.execute(stmt).first()
    if not row:
        return None

    model, geojson_str, xmin, ymin, xmax, ymax = row
    return model_to_response(model, geojson_str, (xmin, ymin, xmax, ymax))


def list_assessments(
    db: Session,
    hazard_type: Optional[str] = None,
    status: Optional[str] = None,
    publication_status: Optional[str] = None,
    area_id: Optional[str] = None,
    limit: int = 20,
    offset: int = 0,
) -> Tuple[List[AssessmentResponse], int]:
    """Query assessments with optional filtering, newest first.

    Returns:
        (items, total_count)
    """
    base_filter = []
    if hazard_type:
        base_filter.append(AssessmentModel.hazard_type == hazard_type)
    if status:
        base_filter.append(AssessmentModel.status == status)
    if publication_status:
        base_filter.append(AssessmentModel.publication_status == publication_status)
    if area_id:
        base_filter.append(AssessmentModel.area_id == area_id)

    count_stmt = select(func.count(AssessmentModel.assessment_id))
    if base_filter:
        count_stmt = count_stmt.where(*base_filter)
    total = db.scalar(count_stmt) or 0

    stmt = select(
        AssessmentModel,
        func.ST_AsGeoJSON(AssessmentModel.location).label("geojson"),
        func.ST_XMin(AssessmentModel.location).label("xmin"),
        func.ST_YMin(AssessmentModel.location).label("ymin"),
        func.ST_XMax(AssessmentModel.location).label("xmax"),
        func.ST_YMax(AssessmentModel.location).label("ymax"),
    )
    if base_filter:
        stmt = stmt.where(*base_filter)

    stmt = stmt.order_by(AssessmentModel.created_at.desc()).offset(offset).limit(limit)

    rows = db.execute(stmt).all()
    items = [
        model_to_response(model, geojson_str, (xmin, ymin, xmax, ymax))
        for model, geojson_str, xmin, ymin, xmax, ymax in rows
    ]
    return items, total


def create_assessment(
    db: Session,
    assessment: AssessmentModel,
) -> AssessmentModel:
    """Persist a new assessment record."""
    db.add(assessment)
    db.commit()
    db.refresh(assessment)
    return assessment
