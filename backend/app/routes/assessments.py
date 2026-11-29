"""Assessment route handlers for querying assessment history and detail records."""

import uuid
from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from backend.app.core.errors import NotFoundError
from backend.app.database.repository import get_assessment, list_assessments
from backend.app.database.session import get_db
from backend.app.schemas.assessment import (
    AssessmentListResponse,
    AssessmentResponse,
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
