"""Pydantic schemas for geographical reference layers matching CONTRACTS.md."""

from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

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
    """Summary of features and sources for a single layer type."""

    model_config = ConfigDict(extra="ignore")

    layer_type: str
    feature_count: int = Field(..., ge=0)
    sources: List[str] = Field(default_factory=list)


class LayerImportResponse(BaseModel):
    """Result of importing a GeoJSON layer file."""

    model_config = ConfigDict(extra="ignore")

    layer_type: str
    feature_count: int = Field(..., ge=0)
    source: str
    message: str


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
