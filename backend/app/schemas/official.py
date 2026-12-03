"""Pydantic schemas for Official Alerts (NDMA SACHET CAP)."""

from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


class OfficialAlertItem(BaseModel):
    """Individual official CAP 1.2 alert from NDMA SACHET."""

    model_config = ConfigDict(extra="ignore")

    identifier: str
    sender: str
    sent: Optional[datetime] = None
    status: str
    msg_type: str
    category: Optional[str] = None
    event: Optional[str] = None
    urgency: Optional[str] = None
    severity: Optional[str] = None
    certainty: Optional[str] = None
    effective: Optional[datetime] = None
    onset: Optional[datetime] = None
    expires: Optional[datetime] = None
    headline: str
    description: Optional[str] = None
    instruction: Optional[str] = None
    area_desc: List[str] = Field(default_factory=list)
    language: Optional[str] = None
    source_url: str


class OfficialAlertsResponse(BaseModel):
    """Response envelope for NDMA SACHET official alerts endpoint."""

    model_config = ConfigDict(extra="ignore")

    source_name: str = "NDMA SACHET CAP Feed"
    source_url: str = "https://sachet.ndma.gov.in/cap_public_website/rss/rss_india.xml"
    portal_url: str = "https://sachet.ndma.gov.in/About"
    feed_status: Literal["ok", "unavailable"]
    area_id: Optional[str] = None
    area_name: Optional[str] = None
    scope: Literal["area", "all"] = "area"
    last_checked: datetime
    etag: Optional[str] = None
    cached: bool = False
    active_count: int = 0
    alerts: List[OfficialAlertItem] = Field(default_factory=list)
    error_message: Optional[str] = None
