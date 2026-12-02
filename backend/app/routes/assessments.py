"""Assessment route handlers for querying history, records, and GIS assets."""

import uuid
from datetime import datetime, timezone
from typing import Any, Dict, Literal, Optional

from fastapi import APIRouter, Depends, Query
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from backend.app.core.auth import get_optional_team_member, verify_team_member
from backend.app.core.config import get_settings
from backend.app.core.errors import NotFoundError, NotGeoreferencedError
from backend.app.database.models import AssessmentEventModel, AssessmentModel
from backend.app.database.repository import get_assessment, list_assessments
from backend.app.database.session import get_db
from backend.app.schemas.assessment import (
    AssessmentListResponse,
    AssessmentResponse,
    ReviewActionRequest,
)
from backend.app.schemas.exposure import ExposureComputeRequest, ExposureReport
from backend.app.services.geospatial.exposure import (
    get_exposure_geojson,
    get_exposure_report,
    run_exposure_analysis,
)

router = APIRouter(prefix="/api/assessments", tags=["Assessments"])


def _sanitize_assessment(assessment: AssessmentResponse, is_team: bool) -> AssessmentResponse:
    """Remove internal storage paths and staff identifiers from public responses."""
    if is_team:
        return assessment
    return assessment.model_copy(
        update={
            "result_path": None,
            "published_by": None,
            "withdrawn_by": None,
        }
    )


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
    publication_status: Optional[Literal["pending_review", "published", "withdrawn"]] = Query(
        None,
        description="Filter by publication status",
    ),
    area_id: Optional[str] = Query(
        None,
        description="Filter by monitored area ID",
    ),
    include_pending: bool = Query(
        False,
        description="Include pending_review assessments (requires team authentication)",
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
    is_team: bool = Depends(get_optional_team_member),
    db: Session = Depends(get_db),
):
    """Retrieve paginated assessment history, ordered newest first."""
    effective_pub_status = publication_status
    if not is_team:
        effective_pub_status = "published"
    elif not effective_pub_status and not include_pending:
        pass

    items, total = list_assessments(
        db=db,
        hazard_type=hazard_type,
        status=status,
        publication_status=effective_pub_status,
        area_id=area_id,
        limit=limit,
        offset=offset,
    )
    return AssessmentListResponse(
        items=[_sanitize_assessment(item, is_team) for item in items],
        total=total,
        limit=limit,
        offset=offset,
    )


def _get_accessible_assessment(
    db: Session,
    assessment_id: uuid.UUID,
    is_team: bool,
) -> AssessmentResponse:
    """Return assessment if published or caller is authenticated team; else raise 404."""
    assessment = get_assessment(db=db, assessment_id=assessment_id)
    if not assessment or (assessment.publication_status != "published" and not is_team):
        raise NotFoundError(
            message=f"Assessment '{assessment_id}' was not found.",
            details={"assessment_id": str(assessment_id)},
        )
    return assessment


@router.get(
    "/{assessment_id}",
    response_model=AssessmentResponse,
    summary="Get Assessment Details",
)
def get_assessment_by_id(
    assessment_id: uuid.UUID,
    is_team: bool = Depends(get_optional_team_member),
    db: Session = Depends(get_db),
):
    """Retrieve full details, summary metrics, and asset links for an assessment."""
    assessment = _get_accessible_assessment(db=db, assessment_id=assessment_id, is_team=is_team)
    return _sanitize_assessment(assessment, is_team)


@router.post(
    "/{assessment_id}/publish",
    response_model=AssessmentResponse,
    summary="Publish Assessment",
    description="Publish an assessment after review (Team only).",
)
def publish_assessment(
    assessment_id: uuid.UUID,
    review_data: Optional[ReviewActionRequest] = None,
    team_member: str = Depends(verify_team_member),
    db: Session = Depends(get_db),
) -> AssessmentResponse:
    row = db.query(AssessmentModel).filter(AssessmentModel.assessment_id == assessment_id).first()
    if not row:
        raise NotFoundError(f"Assessment '{assessment_id}' not found.")

    reviewer = (
        review_data.reviewer if review_data and review_data.reviewer else team_member
    ) or "team"
    row.publication_status = "published"
    row.published_at = datetime.now(timezone.utc)
    row.published_by = reviewer
    db.commit()
    db.refresh(row)

    event = AssessmentEventModel(
        assessment_id=row.assessment_id,
        status=row.status,
        message=f"Assessment published by {reviewer}",
    )
    db.add(event)
    db.commit()

    res = get_assessment(db=db, assessment_id=assessment_id)
    if not res:
        raise NotFoundError(f"Assessment '{assessment_id}' not found.")
    return res


@router.post(
    "/{assessment_id}/withdraw",
    response_model=AssessmentResponse,
    summary="Withdraw Assessment",
    description="Withdraw an assessment with reason (Team only).",
)
def withdraw_assessment(
    assessment_id: uuid.UUID,
    review_data: ReviewActionRequest,
    team_member: str = Depends(verify_team_member),
    db: Session = Depends(get_db),
) -> AssessmentResponse:
    row = db.query(AssessmentModel).filter(AssessmentModel.assessment_id == assessment_id).first()
    if not row:
        raise NotFoundError(f"Assessment '{assessment_id}' not found.")

    reviewer = review_data.reviewer or team_member or "team"
    row.publication_status = "withdrawn"
    row.withdrawn_at = datetime.now(timezone.utc)
    row.withdrawn_by = reviewer
    row.withdrawal_reason = review_data.reason or "Withdrawn by reviewer"
    db.commit()
    db.refresh(row)

    event = AssessmentEventModel(
        assessment_id=row.assessment_id,
        status=row.status,
        message=f"Assessment withdrawn by {reviewer}: {row.withdrawal_reason}",
    )
    db.add(event)
    db.commit()

    res = get_assessment(db=db, assessment_id=assessment_id)
    if not res:
        raise NotFoundError(f"Assessment '{assessment_id}' not found.")
    return res


@router.get(
    "/{assessment_id}/overlay.png",
    summary="Download Transparent Overlay PNG",
)
def get_assessment_overlay(
    assessment_id: uuid.UUID,
    is_team: bool = Depends(get_optional_team_member),
    db: Session = Depends(get_db),
):
    """Download transparent RGBA PNG overlay for map rendering."""
    assessment = _get_accessible_assessment(db=db, assessment_id=assessment_id, is_team=is_team)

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
    is_team: bool = Depends(get_optional_team_member),
    db: Session = Depends(get_db),
):
    """Download polygonized EPSG:4326 hazard mask GeoJSON (georeferenced inputs only)."""
    assessment = _get_accessible_assessment(db=db, assessment_id=assessment_id, is_team=is_team)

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
    is_team: bool = Depends(get_optional_team_member),
    db: Session = Depends(get_db),
):
    """Download raster file asset (kind: 'mask' or 'probability')."""
    if kind not in ("mask", "probability"):
        raise NotFoundError(
            f"Invalid file kind '{kind}'. Supported kinds: 'mask', 'probability'.",
            details={"kind": kind, "allowed": ["mask", "probability"]},
        )

    assessment = _get_accessible_assessment(db=db, assessment_id=assessment_id, is_team=is_team)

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
    team_member: str = Depends(verify_team_member),
    db: Session = Depends(get_db),
) -> ExposureReport:
    """Trigger exposure analysis for an assessment (Team only)."""
    _get_accessible_assessment(db=db, assessment_id=assessment_id, is_team=True)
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
    is_team: bool = Depends(get_optional_team_member),
    db: Session = Depends(get_db),
) -> ExposureReport:
    """Retrieve exposure report for an assessment, computing it if not yet performed."""
    _get_accessible_assessment(db=db, assessment_id=assessment_id, is_team=is_team)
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
    is_team: bool = Depends(get_optional_team_member),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Retrieve GeoJSON FeatureCollection of exposed features."""
    _get_accessible_assessment(db=db, assessment_id=assessment_id, is_team=is_team)
    report = get_exposure_report(db=db, assessment_id=assessment_id)
    if not report.layers:
        run_exposure_analysis(db=db, assessment_id=assessment_id)
    return get_exposure_geojson(db=db, assessment_id=assessment_id)
