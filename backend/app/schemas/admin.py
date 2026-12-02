"""Pydantic schemas for public non-sensitive configuration and team-only admin endpoints."""

from datetime import datetime
from typing import Dict, List, Optional

from pydantic import BaseModel, Field

from backend.app.schemas.system import SystemInfoResponse


class PublicConfigResponse(BaseModel):
    """Non-sensitive public configuration without internal DB, paths, device, or counts."""

    application: str = "NIRVYX"
    version: str = "1.0.0"
    observation_staleness_days: int
    flood_model_version: str
    disclaimer: str
    hindi_published: bool = False
    hindi_review_status: str = "needs_human_review"


class AdminAuthVerifyResponse(BaseModel):
    """Team authentication check response."""

    authenticated: bool = True
    role: str = "team_member"


class AssessmentCountsSummary(BaseModel):
    """Assessment workflow counts exposed strictly to authenticated team members."""

    total: int = 0
    published: int = 0
    pending_review: int = 0
    withdrawn: int = 0
    completed: int = 0
    failed: int = 0


class SourceHealthSummary(BaseModel):
    """External data source readiness and cache diagnostics for team operators."""

    sachet_status: str
    sachet_last_checked: Optional[datetime] = None
    sachet_etag: Optional[str] = None
    copernicus_configured: bool
    copernicus_backscatter_verified: bool
    satellite_automation_enabled: bool
    jrc_permanent_water_tiles: int = 0


class AdminEventLogItem(BaseModel):
    """Sanitized server assessment event log entry."""

    id: int
    assessment_id: str
    status: str
    message: Optional[str] = None
    created_at: datetime


class HindiTranslationReviewInfo(BaseModel):
    """Hindi translation publication and human-review status."""

    review_status: str = "needs_human_review"
    published: bool = False
    note: str
    approved_by: Optional[str] = None
    approved_at: Optional[datetime] = None
    strings: Dict[str, str] = Field(default_factory=dict)


class HindiApprovalRequest(BaseModel):
    """Team action to approve/publish or revert machine-drafted Hindi translation."""

    approved: bool
    reviewer: Optional[str] = Field(None, max_length=128)


class AdminOverviewResponse(BaseModel):
    """Combined team-only diagnostics, counts, source health, logs, and translation status."""

    system_info: SystemInfoResponse
    assessment_counts: AssessmentCountsSummary
    source_health: SourceHealthSummary
    recent_logs: List[AdminEventLogItem] = Field(default_factory=list)
    hindi_translation: HindiTranslationReviewInfo
