"""Pydantic schemas for Official Alerts (NDMA SACHET CAP)."""

from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

from backend.app.schemas.public import PublicApiResponse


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


class OfficialAlertsData(BaseModel):
    """Payload inside the consistent public envelope for NDMA SACHET official alerts."""

    model_config = ConfigDict(extra="ignore")

    source_name: str = "NDMA SACHET CAP Feed"
    source_url: str = "https://sachet.ndma.gov.in/cap_public_website/rss/rss_india.xml"
    portal_url: str = "https://sachet.ndma.gov.in/About"
    area_id: Optional[str] = None
    area_name: Optional[str] = None
    scope: Literal["area", "all"] = "area"
    etag: Optional[str] = None
    cached: bool = False
    active_count: int = 0
    alerts: List[OfficialAlertItem] = Field(default_factory=list)
    message: Optional[str] = None


OfficialAlertsResponse = PublicApiResponse[OfficialAlertsData]
