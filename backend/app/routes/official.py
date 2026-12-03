"""Routes for official government alerts (NDMA SACHET CAP)."""

from typing import Literal, Optional

from fastapi import APIRouter, Query

from backend.app.schemas.official import OfficialAlertsResponse
from backend.app.services.official.sachet import get_sachet_cache

router = APIRouter(prefix="/api/official", tags=["Official Information"])


@router.get(
    "/alerts",
    response_model=OfficialAlertsResponse,
    summary="Get Official NDMA SACHET Alerts",
    description=(
        "Fetch active CAP 1.2 alerts from NDMA SACHET with ETag (If-None-Match) caching, "
        "expiry filtering, Update/Cancel resolution, and explicit failure reporting."
    ),
)
def get_official_alerts(
    area_id: Optional[str] = Query(
        "bhopal",
        description="Monitored area ID to filter alerts by (ignored if scope='all')",
    ),
    scope: Literal["area", "all"] = Query(
        "area",
        description=(
            "Return alerts matching the selected monitoring area or all India active CAP alerts"
        ),
    ),
    refresh: bool = Query(
        False,
        description="Bypass local TTL cache and revalidate against SACHET with If-None-Match",
    ),
) -> OfficialAlertsResponse:
    """Retrieve official alerts from NDMA SACHET CAP RSS feed."""
    return get_sachet_cache().get_alerts(
        area_id=area_id,
        scope=scope,
        force_refresh=refresh,
    )
