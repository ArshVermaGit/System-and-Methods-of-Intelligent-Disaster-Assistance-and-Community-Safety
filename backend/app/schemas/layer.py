"""Pydantic schemas for geographical reference layers matching CONTRACTS.md."""

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

OSM_ODBL_ATTRIBUTION = (
    "© OpenStreetMap contributors, licensed under the Open Data Commons "
    "Open Database License (ODbL 1.0)"
)
OSM_COMPLETENESS_NOTE = (
    "OpenStreetMap is crowd-sourced and may be incomplete, particularly for rural "
    "buildings, unmapped roads, and smaller local facilities."
)

LayerType = Literal[
    "roads",
    "buildings",
    "settlements",
    "admin_boundaries",
    "infrastructure",
]

ALLOWED_LAYER_TYPES: List[str] = [
    "roads",
    "buildings",
    "settlements",
    "admin_boundaries",
    "infrastructure",
]


class LayerSummaryResponse(BaseModel):
    """Summary of features, sources, and extract provenance for a single layer type."""

    model_config = ConfigDict(extra="ignore")

    layer_type: str
    feature_count: int = Field(..., ge=0)
    sources: List[str] = Field(default_factory=list)
    extract_date: Optional[datetime] = None
    extract_provider: Optional[str] = None
    attribution: str = OSM_ODBL_ATTRIBUTION


class LayerImportResponse(BaseModel):
    """Result of importing a GeoJSON layer file."""

    model_config = ConfigDict(extra="ignore")

    layer_type: str
    feature_count: int = Field(..., ge=0)
    source: str
    extract_date: Optional[datetime] = None
    extract_provider: Optional[str] = None
    attribution: str = OSM_ODBL_ATTRIBUTION
    message: str


class OsmSyncRequest(BaseModel):
    """Request payload for syncing real OpenStreetMap layers for a configured area."""

    model_config = ConfigDict(extra="ignore")

    area_id: str = Field(..., description="Configured monitoring area ID (e.g. 'bhopal')")
    layers: Optional[List[LayerType]] = Field(
        None,
        description="Subset of layers to fetch. Defaults to all 5 layers.",
    )


class OsmSyncResponse(BaseModel):
    """Summary of real OpenStreetMap extract synchronization for a monitoring area."""

    model_config = ConfigDict(extra="ignore")

    area_id: str
    area_name: str
    extract_date: Optional[datetime] = None
    extract_provider: str
    attribution: str = OSM_ODBL_ATTRIBUTION
    completeness_note: str = OSM_COMPLETENESS_NOTE
    imported_counts: Dict[str, int]
    errors: List[str] = Field(default_factory=list)


class GeoJSONFeature(BaseModel):
    """Individual GeoJSON feature representation."""

    model_config = ConfigDict(extra="ignore")

    type: Literal["Feature"] = "Feature"
    id: Optional[Any] = None
    properties: Dict[str, Any] = Field(default_factory=dict)
    geometry: Dict[str, Any]


class LayerFeatureCollection(BaseModel):
    """GeoJSON FeatureCollection returned by the features endpoint with truncation flag."""

    model_config = ConfigDict(extra="ignore")

    type: Literal["FeatureCollection"] = "FeatureCollection"
    features: List[GeoJSONFeature] = Field(default_factory=list)
    truncated: bool = False
