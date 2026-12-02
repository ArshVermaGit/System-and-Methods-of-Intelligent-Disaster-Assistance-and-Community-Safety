"""Pydantic schemas for Exposure Analysis endpoints matching CONTRACTS.md Section 3."""

import uuid
from datetime import datetime
from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

from backend.app.schemas.layer import OSM_COMPLETENESS_NOTE, OSM_ODBL_ATTRIBUTION

DEFAULT_EXPOSURE_DISCLAIMER = (
    "Geographical overlap indicates potential exposure. "
    "It does not prove damage or inaccessibility. "
    "Overlap does not indicate structural damage, road closure, or a safe route; "
    "OpenStreetMap data may be incomplete."
)


class ExposureComputeRequest(BaseModel):
    """Optional request body to trigger exposure analysis for specific layers."""

    model_config = ConfigDict(extra="ignore")

    layers: Optional[List[str]] = Field(
        None,
        description="List of layer types to analyse. If omitted or null, all layers are analysed.",
    )


class ExposureLayerSummary(BaseModel):
    """Aggregate potential exposure status for a single geographical layer."""

    model_config = ConfigDict(extra="ignore")

    layer_type: str
    data_status: Literal["analysed", "no_data"]
    features_tested: int = Field(..., ge=0)
    features_exposed: int = Field(..., ge=0)
    exposed_area_m2: float = Field(0.0, ge=0.0)
    exposed_length_m: float = Field(0.0, ge=0.0)
    extract_date: Optional[datetime] = None
    extract_provider: Optional[str] = None
    computed_at: datetime


class ExposureFeatureResult(BaseModel):
    """Per-feature potential exposure result indicating degree of hazard overlap."""

    model_config = ConfigDict(extra="ignore")

    feature_id: Optional[int] = None
    layer_type: str
    name: Optional[str] = None
    facility_category: Optional[str] = None
    geometry_type: str
    measure: Literal["area_m2", "length_m", "point"]
    total_value: float = Field(..., ge=0.0)
    exposed_value: float = Field(..., ge=0.0)
    exposure_percent: float = Field(..., ge=0.0, le=100.0)
    coverage_percent: float = Field(100.0, ge=0.0, le=100.0)
    is_exposed: bool = True


class ExposureReport(BaseModel):
    """Full potential exposure report for an assessment."""

    model_config = ConfigDict(extra="ignore")

    assessment_id: uuid.UUID
    disclaimer: str = Field(DEFAULT_EXPOSURE_DISCLAIMER)
    attribution: str = Field(OSM_ODBL_ATTRIBUTION)
    completeness_note: str = Field(OSM_COMPLETENESS_NOTE)
    hazard_scope: str = Field("Water outside usual water bodies (potential inundation)")
    facility_counts: Dict[str, int] = Field(default_factory=dict)
    layers: List[ExposureLayerSummary] = Field(default_factory=list)
    features: List[ExposureFeatureResult] = Field(default_factory=list)
