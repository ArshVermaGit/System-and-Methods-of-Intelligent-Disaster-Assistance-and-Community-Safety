"""Read-only public route handlers for querying published hazard observations and GIS assets."""

import uuid
from typing import Literal, Optional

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

router = APIRouter(prefix="/api/assessments", tags=["Assessments"])


def _get_published_assessment(
    db: Session,
    assessment_id: uuid.UUID,
) -> tuple[AssessmentResponse, Optional[str]]:
    """Return assessment if published; else raise 404."""
    result = get_assessment(db=db, assessment_id=assessment_id, include_result_path=True)
    if not result:
        raise NotFoundError(
            message=f"Assessment '{assessment_id}' was not found.",
            details={"assessment_id": str(assessment_id)},
        )
    assessment, result_path = result
    if assessment.publication_status != "published":
        raise NotFoundError(
            message=f"Assessment '{assessment_id}' was not found.",
            details={"assessment_id": str(assessment_id)},
        )
    return assessment, result_path


@router.get(
    "",
    response_model=AssessmentListResponse,
    summary="List Published Observations",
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
    area_id: Optional[str] = Query(
        None,
        description="Filter by monitored area ID",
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
    """Retrieve paginated published hazard observations, ordered newest first."""
    items, total = list_assessments(
        db=db,
        hazard_type=hazard_type,
        status=status,
        publication_status="published",
        area_id=area_id,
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
    summary="Get Published Assessment Details",
)
def get_assessment_by_id(
    assessment_id: uuid.UUID,
    db: Session = Depends(get_db),
):
    """Retrieve full details, summary metrics, and asset links for a published observation."""
    assessment, _ = _get_published_assessment(db=db, assessment_id=assessment_id)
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
    _, result_path = _get_published_assessment(db=db, assessment_id=assessment_id)

    if not result_path:
        raise NotFoundError("Assessment has no output artifacts recorded.")

    settings = get_settings()
    base_dir = settings.storage_path.parent / result_path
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
    assessment, result_path = _get_published_assessment(db=db, assessment_id=assessment_id)

    if not assessment.is_georeferenced:
        raise NotGeoreferencedError(
            "Assessment was run on non-georeferenced input; GeoJSON vector mask is not available.",
            details={"assessment_id": str(assessment_id)},
        )

    if not result_path:
        raise NotFoundError("Assessment has no output artifacts recorded.")

    settings = get_settings()
    base_dir = settings.storage_path.parent / result_path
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

    assessment, result_path = _get_published_assessment(db=db, assessment_id=assessment_id)

    if not result_path:
        raise NotFoundError("Assessment has no output artifacts recorded.")

    settings = get_settings()
    base_dir = settings.storage_path.parent / result_path
    tif_path = base_dir / f"{kind}.tif"

    if not tif_path.exists():
        raise NotFoundError(f"File '{kind}.tif' for assessment '{assessment_id}' was not found.")

    filename = f"{assessment.hazard_type}_{assessment_id}_{kind}.tif"
    return FileResponse(tif_path, media_type="image/tiff", filename=filename)
