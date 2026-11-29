"""Pydantic schemas for Assessment API endpoints matching CONTRACTS.md Section 3."""

import uuid
from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


class AssessmentSummary(BaseModel):
    """Statistical summary of hazard detection."""

    model_config = ConfigDict(extra="ignore")

    hazard_pixel_count: int = Field(..., ge=0)
    valid_pixel_count: int = Field(..., ge=0)
    hazard_fraction: float = Field(..., ge=0.0, le=1.0)
    hazard_area_m2: Optional[float] = None
    threshold: float = Field(0.5, ge=0.0, le=1.0)


class AssessmentLinks(BaseModel):
    """Relative API paths to raster, mask, and overlay assets."""

    model_config = ConfigDict(extra="ignore")

    overlay: Optional[str] = None
    mask_geojson: Optional[str] = None
    mask: Optional[str] = None
    probability: Optional[str] = None


class AssessmentErrorInfo(BaseModel):
    """Failure error envelope inside assessment."""

    model_config = ConfigDict(extra="ignore")

    code: str
    message: str


class AssessmentResponse(BaseModel):
    """Full assessment record representation matching CONTRACTS.md Section 3."""

    model_config = ConfigDict(extra="ignore")

    assessment_id: uuid.UUID
    hazard_type: Literal["flood", "landslide"]
    status: Literal["processing", "completed", "failed"]
    source_name: str
    acquisition_time: Optional[datetime] = None
    processing_time: datetime
    processing_duration_ms: Optional[int] = None
    model_version: Optional[str] = None
    is_mock: bool = False
    is_georeferenced: bool = True
    location: Optional[Dict[str, Any]] = None
    bounds: Optional[List[float]] = None  # [west, south, east, north]
    overlay_bounds: Optional[List[List[float]]] = None  # [[south, west], [north, east]]
    result_path: Optional[str] = None
    summary: Optional[AssessmentSummary] = None
    links: AssessmentLinks = Field(default_factory=AssessmentLinks)
    error: Optional[AssessmentErrorInfo] = None
    created_at: datetime


class AssessmentListResponse(BaseModel):
    """Paginated list of assessment history items."""

    model_config = ConfigDict(extra="ignore")

    items: List[AssessmentResponse]
    total: int
    limit: int
    offset: int
