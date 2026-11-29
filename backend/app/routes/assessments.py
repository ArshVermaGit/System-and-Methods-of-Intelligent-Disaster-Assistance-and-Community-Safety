"""Assessment route handlers for querying history, records, and GIS assets."""

import uuid
from typing import Any, Dict, Literal, Optional

from fastapi import APIRouter, Depends, Query
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from backend.app.core.config import get_settings
from backend.app.core.errors import NotFoundError, NotGeoreferencedError
from backend.app.database.repository import get_assessment, list_assessments
from backend.app.database.session import get_db
from backend.app.schemas.assessment import (
    AssessmentListResponse,
    AssessmentResponse,
)
from backend.app.schemas.exposure import ExposureComputeRequest, ExposureReport
from backend.app.services.geospatial.exposure import (
    get_exposure_geojson,
    get_exposure_report,
    run_exposure_analysis,
)

router = APIRouter(prefix="/api/assessments", tags=["Assessments"])


@router.get(
    "",
    response_model=AssessmentListResponse,
    summary="List Assessments",
)
def get_assessments(
    hazard_type: Optional[Literal["flood", "landslide"]] = Query(
        None,
        description="Filter by hazard category (flood or landslide)",
    ),
    status: Optional[Literal["processing", "completed", "failed"]] = Query(
        None,
        description="Filter by assessment execution status",
    ),
    limit: int = Query(
        20,
        ge=1,
        le=100,
        description="Number of records to return (max 100)",
    ),
    offset: int = Query(
        0,
        ge=0,
        description="Number of records to skip for pagination",
    ),
    db: Session = Depends(get_db),
):
    """Retrieve paginated assessment history, ordered newest first."""
    items, total = list_assessments(
        db=db,
        hazard_type=hazard_type,
        status=status,
        limit=limit,
        offset=offset,
    )
    return AssessmentListResponse(
        items=items,
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/{assessment_id}",
    response_model=AssessmentResponse,
    summary="Get Assessment Details",
)
def get_assessment_by_id(
    assessment_id: uuid.UUID,
    db: Session = Depends(get_db),
):
    """Retrieve full details, summary metrics, and asset links for an assessment."""
    assessment = get_assessment(db=db, assessment_id=assessment_id)
    if not assessment:
        raise NotFoundError(
            message=f"Assessment '{assessment_id}' was not found.",
            details={"assessment_id": str(assessment_id)},
        )
    return assessment


@router.get(
    "/{assessment_id}/overlay.png",
    summary="Download Transparent Overlay PNG",
)
def get_assessment_overlay(
    assessment_id: uuid.UUID,
    db: Session = Depends(get_db),
):
    """Download transparent RGBA PNG overlay for map rendering."""
    assessment = get_assessment(db=db, assessment_id=assessment_id)
    if not assessment:
        raise NotFoundError(f"Assessment '{assessment_id}' was not found.")

    if not assessment.result_path:
        raise NotFoundError("Assessment has no output artifacts recorded.")

    settings = get_settings()
    base_dir = settings.storage_path.parent / assessment.result_path
    png_path = base_dir / "overlay.png"

    if not png_path.exists():
        raise NotFoundError(f"Overlay image for assessment '{assessment_id}' was not found.")

    return FileResponse(png_path, media_type="image/png")


@router.get(
    "/{assessment_id}/mask.geojson",
    summary="Download Hazard Mask GeoJSON",
)
def get_assessment_mask_geojson(
    assessment_id: uuid.UUID,
    db: Session = Depends(get_db),
):
    """Download polygonized EPSG:4326 hazard mask GeoJSON (georeferenced inputs only)."""
    assessment = get_assessment(db=db, assessment_id=assessment_id)
    if not assessment:
        raise NotFoundError(f"Assessment '{assessment_id}' was not found.")

    if not assessment.is_georeferenced:
        raise NotGeoreferencedError(
            "Assessment was run on non-georeferenced input; GeoJSON vector mask is not available.",
            details={"assessment_id": str(assessment_id)},
        )

    if not assessment.result_path:
        raise NotFoundError("Assessment has no output artifacts recorded.")

    settings = get_settings()
    base_dir = settings.storage_path.parent / assessment.result_path
    geojson_path = base_dir / "mask.geojson"

    if not geojson_path.exists():
        raise NotFoundError(f"GeoJSON mask for assessment '{assessment_id}' was not found.")

    return FileResponse(geojson_path, media_type="application/geo+json")


@router.get(
    "/{assessment_id}/files/{kind}",
    summary="Download Mask or Probability GeoTIFF",
)
def get_assessment_file(
    assessment_id: uuid.UUID,
    kind: str,
    db: Session = Depends(get_db),
):
    """Download raster file asset (kind: 'mask' or 'probability')."""
    if kind not in ("mask", "probability"):
        raise NotFoundError(
            f"Invalid file kind '{kind}'. Supported kinds: 'mask', 'probability'.",
            details={"kind": kind, "allowed": ["mask", "probability"]},
        )

    assessment = get_assessment(db=db, assessment_id=assessment_id)
    if not assessment:
        raise NotFoundError(f"Assessment '{assessment_id}' was not found.")

    if not assessment.result_path:
        raise NotFoundError("Assessment has no output artifacts recorded.")

    settings = get_settings()
    base_dir = settings.storage_path.parent / assessment.result_path
    tif_path = base_dir / f"{kind}.tif"

    if not tif_path.exists():
        raise NotFoundError(f"File '{kind}.tif' for assessment '{assessment_id}' was not found.")

    filename = f"{assessment.hazard_type}_{assessment_id}_{kind}.tif"
    return FileResponse(tif_path, media_type="image/tiff", filename=filename)


@router.post(
    "/{assessment_id}/exposure",
    response_model=ExposureReport,
    summary="Compute Exposure Analysis",
    description="Calculate exposure for an assessment across specified or all layers.",
)
def compute_assessment_exposure(
    assessment_id: uuid.UUID,
    body: Optional[ExposureComputeRequest] = None,
    db: Session = Depends(get_db),
) -> ExposureReport:
    """Trigger exposure analysis for an assessment."""
    target_layers = body.layers if body else None
    return run_exposure_analysis(db=db, assessment_id=assessment_id, layers=target_layers)


@router.get(
    "/{assessment_id}/exposure",
    response_model=ExposureReport,
    summary="Get Exposure Report",
    description="Retrieve the latest exposure assessment report.",
)
def get_assessment_exposure(
    assessment_id: uuid.UUID,
    db: Session = Depends(get_db),
) -> ExposureReport:
    """Retrieve exposure report for an assessment, computing it if not yet performed."""
    report = get_exposure_report(db=db, assessment_id=assessment_id)
    if not report.layers:
        # Not yet computed; compute now
        report = run_exposure_analysis(db=db, assessment_id=assessment_id)
    return report


@router.get(
    "/{assessment_id}/exposure.geojson",
    summary="Get Exposed Features GeoJSON",
    description="Retrieve exposed features as an EPSG:4326 GeoJSON FeatureCollection.",
)
def get_assessment_exposure_geojson(
    assessment_id: uuid.UUID,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Retrieve GeoJSON FeatureCollection of exposed features."""
    report = get_exposure_report(db=db, assessment_id=assessment_id)
    if not report.layers:
        run_exposure_analysis(db=db, assessment_id=assessment_id)
    return get_exposure_geojson(db=db, assessment_id=assessment_id)
