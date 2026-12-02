"""Team-only administrative routes for diagnostics, workflow counts, logs, and Hindi review."""

from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from backend.app.core.auth import verify_team_member
from backend.app.core.config import REPO_ROOT, Settings, get_settings
from backend.app.database.models import AssessmentEventModel, AssessmentModel
from backend.app.database.session import get_db
from backend.app.routes.system import build_system_info_payload
from backend.app.schemas.admin import (
    AdminAuthVerifyResponse,
    AdminEventLogItem,
    AdminOverviewResponse,
    AssessmentCountsSummary,
    HindiApprovalRequest,
    HindiTranslationReviewInfo,
    SourceHealthSummary,
)
from backend.app.services.official.sachet import get_sachet_cache
from backend.app.services.official.translations import (
    get_hindi_translation_state,
    set_hindi_translation_approval,
)

router = APIRouter(prefix="/api/admin", tags=["Team Admin"])


@router.post(
    "/auth/verify",
    response_model=AdminAuthVerifyResponse,
    summary="Verify Team Credentials",
)
def verify_admin_credentials(
    team_member: str = Depends(verify_team_member),
) -> AdminAuthVerifyResponse:
    """Validate X-Team-Key / Bearer credentials on the server."""
    return AdminAuthVerifyResponse(authenticated=True, role=team_member)


@router.get(
    "/overview",
    response_model=AdminOverviewResponse,
    summary="Team Admin Dashboard Overview",
)
def get_admin_overview(
    _team_member: str = Depends(verify_team_member),
    settings: Settings = Depends(get_settings),
    db: Session = Depends(get_db),
) -> AdminOverviewResponse:
    """Return full internal status, counts, source health, logs, and translation state."""
    sys_info = build_system_info_payload(settings)

    total = db.query(func.count(AssessmentModel.assessment_id)).scalar() or 0
    published = (
        db.query(func.count(AssessmentModel.assessment_id))
        .filter(AssessmentModel.publication_status == "published")
        .scalar()
        or 0
    )
    pending = (
        db.query(func.count(AssessmentModel.assessment_id))
        .filter(AssessmentModel.publication_status == "pending_review")
        .scalar()
        or 0
    )
    withdrawn = (
        db.query(func.count(AssessmentModel.assessment_id))
        .filter(AssessmentModel.publication_status == "withdrawn")
        .scalar()
        or 0
    )
    completed = (
        db.query(func.count(AssessmentModel.assessment_id))
        .filter(AssessmentModel.status == "completed")
        .scalar()
        or 0
    )
    failed = (
        db.query(func.count(AssessmentModel.assessment_id))
        .filter(AssessmentModel.status == "failed")
        .scalar()
        or 0
    )

    counts = AssessmentCountsSummary(
        total=int(total),
        published=int(published),
        pending_review=int(pending),
        withdrawn=int(withdrawn),
        completed=int(completed),
        failed=int(failed),
    )

    sachet_cache = get_sachet_cache()
    jrc_dir = REPO_ROOT / settings.PERMANENT_WATER_DATA_DIR
    jrc_tiles = len(list(jrc_dir.glob("*.tif"))) if jrc_dir.exists() else 0

    source_health = SourceHealthSummary(
        sachet_status=sachet_cache._feed_status,
        sachet_last_checked=sachet_cache._last_checked,
        sachet_etag=sachet_cache._etag,
        copernicus_configured=bool(
            settings.COPERNICUS_CLIENT_ID and settings.COPERNICUS_CLIENT_SECRET
        ),
        copernicus_backscatter_verified=bool(settings.COPERNICUS_BACKSCATTER_VERIFIED),
        satellite_automation_enabled=bool(settings.SATELLITE_AUTOMATION_ENABLED),
        jrc_permanent_water_tiles=jrc_tiles,
    )

    events = (
        db.query(AssessmentEventModel)
        .order_by(AssessmentEventModel.created_at.desc())
        .limit(25)
        .all()
    )
    recent_logs = [
        AdminEventLogItem(
            id=ev.id,
            assessment_id=str(ev.assessment_id),
            status=ev.status,
            message=ev.message,
            created_at=ev.created_at,
        )
        for ev in events
    ]

    return AdminOverviewResponse(
        system_info=sys_info,
        assessment_counts=counts,
        source_health=source_health,
        recent_logs=recent_logs,
        hindi_translation=get_hindi_translation_state(),
    )


@router.get(
    "/translations/hi",
    response_model=HindiTranslationReviewInfo,
    summary="Inspect Machine-Drafted Hindi Translations",
)
def get_admin_hindi_translations(
    _team_member: str = Depends(verify_team_member),
) -> HindiTranslationReviewInfo:
    """Retrieve machine-drafted Hindi translations with human-review status."""
    return get_hindi_translation_state()


@router.post(
    "/translations/hi/approve",
    response_model=HindiTranslationReviewInfo,
    summary="Approve or Unpublish Hindi Translation Pack",
)
def approve_hindi_translations(
    body: HindiApprovalRequest,
    team_member: str = Depends(verify_team_member),
) -> HindiTranslationReviewInfo:
    """Explicitly mark Hindi translation as human-reviewed and published, or revert."""
    return set_hindi_translation_approval(
        approved=body.approved,
        reviewer=body.reviewer or team_member,
    )
