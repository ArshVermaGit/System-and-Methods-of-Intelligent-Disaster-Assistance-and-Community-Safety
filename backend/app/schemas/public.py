"""Shared public API response envelope schema for all NIRVYX JSON endpoints."""

from datetime import datetime
from typing import Generic, Optional, TypeVar

from pydantic import BaseModel, ConfigDict, Field

DataT = TypeVar("DataT")


class PublicApiResponse(BaseModel, Generic[DataT]):
    """Consistent envelope returned by all public JSON endpoints.

    Guarantees `available`, `data`, `source`, and `updatedAt` fields so
    empty results (`available=True`, empty `data`) are always distinct
    from upstream or database failures (`available=False`).
    """

    model_config = ConfigDict(extra="ignore")

    available: bool = Field(
        ...,
        description="True when the backing data source responded cleanly, even with zero records.",
    )
    data: DataT = Field(..., description="Endpoint-specific payload.")
    source: str = Field(..., description="Human-readable name of the data source.")
    updatedAt: Optional[datetime] = Field(
        None,
        description="UTC timestamp of last real fetch or observation update; null if unavailable.",
    )
