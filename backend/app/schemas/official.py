"""Pydantic schemas for Official Alerts (NDMA SACHET CAP), Helplines, Safety, and Portals."""

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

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


class OfficialPortalLink(BaseModel):
    """Verified external official disaster agency portal link."""

    model_config = ConfigDict(extra="ignore")

    id: str
    name: str
    description: str
    url: str
    secondary_url: Optional[str] = None
    feed_url: Optional[str] = None
    access_mode: Literal["live_feed", "link_only"]
    coverage_note: str
    last_checked: str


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
    official_portals: List[OfficialPortalLink] = Field(default_factory=list)


class HelplineEntry(BaseModel):
    """Verified emergency helpline number entry."""

    model_config = ConfigDict(extra="ignore")

    number: str
    tel_href: str
    service: str
    region: str
    source_name: str
    source_url: str
    secondary_source_url: Optional[str] = None
    last_checked: str
    is_primary: bool = False


class SafetySourceLink(BaseModel):
    name: str
    url: str


class SafetyGroup(BaseModel):
    heading: str
    items: List[str]


class SafetySection(BaseModel):
    """Summarised safety guidance backed by official source URL and review date."""

    model_config = ConfigDict(extra="ignore")

    id: str
    title: str
    summary_label: str
    sources: List[SafetySourceLink]
    last_checked: str
    review_status: str
    groups: List[SafetyGroup]


class OfficialInfoResponse(BaseModel):
    """Combined versioned official helplines, safety guidance, portals, and model evaluation."""

    model_config = ConfigDict(extra="ignore")

    version: str
    last_checked: str
    helplines: List[HelplineEntry]
    official_portals: List[OfficialPortalLink]
    safety_sections: List[SafetySection]
    flood_evaluation: Optional[Dict[str, Any]] = None
