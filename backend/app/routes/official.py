"""Routes for official government alerts (NDMA SACHET CAP), helplines, and safety guidance."""

import json
from typing import Literal, Optional

from fastapi import APIRouter, Query

from backend.app.core.config import REPO_ROOT
from backend.app.schemas.official import OfficialAlertsResponse, OfficialInfoResponse
from backend.app.services.official.sachet import CONTENT_PATH, get_sachet_cache

router = APIRouter(prefix="/api/official", tags=["Official Information"])

FLOOD_EVAL_PATH = REPO_ROOT / "docs" / "flood_model_evaluation.json"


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


@router.get(
    "/info",
    response_model=OfficialInfoResponse,
    summary="Get Official Helplines, Portals & Safety Guidance",
    description=(
        "Returns verified helplines, official agency links (NDMA SACHET, IMD, CWC, GSI), "
        "summarised safety guidance with last-checked dates, and flood evaluation status."
    ),
)
def get_official_info() -> OfficialInfoResponse:
    """Serve versioned helplines, safety guidance, and model evaluation metadata."""
    with open(CONTENT_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)

    flood_eval = None
    if FLOOD_EVAL_PATH.exists():
        try:
            with open(FLOOD_EVAL_PATH, "r", encoding="utf-8") as ef:
                flood_eval = json.load(ef)
        except Exception:
            flood_eval = None

    return OfficialInfoResponse(
        version=data["version"],
        last_checked=data["last_checked"],
        helplines=data["helplines"],
        official_portals=data["official_portals"],
        safety_sections=data["safety_sections"],
        flood_evaluation=flood_eval,
    )
