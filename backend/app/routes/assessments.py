"""Read-only public route handlers for querying published hazard observations and GIS assets."""

import logging
import uuid
from datetime import datetime, timezone
from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query
from fastapi.responses import FileResponse
from sqlalchemy.exc import OperationalError, SQLAlchemyError
from sqlalchemy.orm import Session

from backend.app.core.config import get_settings
from backend.app.core.errors import DatabaseUnavailableError, NotFoundError, NotGeoreferencedError
from backend.app.database.repository import get_assessment, list_assessments
from backend.app.database.session import get_db, get_optional_db
from backend.app.schemas.assessment import (
    AssessmentListResponse,
    AssessmentResponse,
)
from backend.app.schemas.public import PublicApiResponse

logger = logging.getLogger("nirvyx.routes.assessments")
_ASSESSMENTS_SOURCE = "NIRVYX Satellite Observations"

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
    response_model=PublicApiResponse[AssessmentListResponse],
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
    db: Optional[Session] = Depends(get_optional_db),
) -> PublicApiResponse[AssessmentListResponse]:
    """Retrieve paginated published hazard observations, degrading cleanly if DB is down."""
    empty_payload = AssessmentListResponse(items=[], total=0, limit=limit, offset=offset)
    if db is None:
        return PublicApiResponse(
            available=False,
            data=empty_payload,
            source=_ASSESSMENTS_SOURCE,
            updatedAt=None,
        )

    try:
        items, total = list_assessments(
            db=db,
            hazard_type=hazard_type,
            status=status,
            publication_status="published",
            area_id=area_id,
            limit=limit,
            offset=offset,
        )
    except (DatabaseUnavailableError, OperationalError, SQLAlchemyError) as exc:
        logger.warning("Failed querying assessments from database: %s", exc)
        return PublicApiResponse(
            available=False,
            data=empty_payload,
            source=_ASSESSMENTS_SOURCE,
            updatedAt=None,
        )

    timestamps = [item.published_at or item.created_at for item in items]
    updated_at = max(timestamps) if timestamps else datetime.now(timezone.utc)
    return PublicApiResponse(
        available=True,
        data=AssessmentListResponse(
            items=items,
            total=total,
            limit=limit,
            offset=offset,
        ),
        source=_ASSESSMENTS_SOURCE,
        updatedAt=updated_at,
    )


@router.get(
    "/{assessment_id}",
    response_model=PublicApiResponse[Optional[AssessmentResponse]],
    summary="Get Published Assessment Details",
)
def get_assessment_by_id(
    assessment_id: uuid.UUID,
    db: Optional[Session] = Depends(get_optional_db),
) -> PublicApiResponse[Optional[AssessmentResponse]]:
    """Retrieve full details for a published observation, degrading cleanly if DB is down."""
    if db is None:
        return PublicApiResponse(
            available=False,
            data=None,
            source=_ASSESSMENTS_SOURCE,
            updatedAt=None,
        )

    try:
        assessment, _ = _get_published_assessment(db=db, assessment_id=assessment_id)
    except (DatabaseUnavailableError, OperationalError, SQLAlchemyError) as exc:
        logger.warning("Failed querying assessment %s from database: %s", assessment_id, exc)
        return PublicApiResponse(
            available=False,
            data=None,
            source=_ASSESSMENTS_SOURCE,
            updatedAt=None,
        )

    return PublicApiResponse(
        available=True,
        data=assessment,
        source=_ASSESSMENTS_SOURCE,
        updatedAt=assessment.published_at or assessment.created_at,
    )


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
