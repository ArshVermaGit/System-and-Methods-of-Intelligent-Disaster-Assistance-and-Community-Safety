"""Read-only routes for configured monitoring areas."""

from typing import List

from fastapi import APIRouter
from pydantic import BaseModel

from backend.app.core.areas import get_monitored_areas
from backend.app.schemas.public import PublicApiResponse

router = APIRouter(prefix="/api/satellite", tags=["Satellite"])


class MonitoredAreaResponse(BaseModel):
    area_id: str
    name: str
    state: str
    country: str
    bbox: List[float]
    center: List[float]
    description: str
    enabled: bool


@router.get(
    "/areas",
    response_model=PublicApiResponse[List[MonitoredAreaResponse]],
    summary="List Monitored Areas",
    description="List all geographically configured Sentinel-1 monitoring areas.",
)
def list_monitored_areas() -> PublicApiResponse[List[MonitoredAreaResponse]]:
    areas = get_monitored_areas()
    items = [
        MonitoredAreaResponse(
            area_id=a.area_id,
            name=a.name,
            state=a.state,
            country=a.country,
            bbox=list(a.bbox),
            center=list(a.center),
            description=a.description,
            enabled=a.enabled,
        )
        for a in areas.values()
    ]
    return PublicApiResponse(
        available=True,
        data=items,
        source="NIRVYX Configured Monitoring Areas",
        updatedAt=None,
    )
