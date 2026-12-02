"""Routes for satellite data querying, monitored area configuration, and fetching."""

from datetime import datetime, timedelta, timezone
from typing import List

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.app.core.areas import get_monitored_area, get_monitored_areas
from backend.app.core.auth import verify_team_member
from backend.app.core.errors import AppError, NotFoundError
from backend.app.database.repository import get_assessment
from backend.app.database.session import get_db
from backend.app.schemas.assessment import AssessmentResponse
from backend.app.services.satellite.copernicus import (
    fetch_and_assess_scene,
    is_scene_already_processed,
    search_sentinel1_scenes,
)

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


class SatelliteFetchRequest(BaseModel):
    area_id: str = Field(
        ...,
        description="ID of configured area to fetch data for (e.g. 'bhopal')",
    )
    days_back: int = Field(
        7,
        ge=1,
        le=30,
        description="How many days back to search for Sentinel-1 scenes",
    )
    max_scenes: int = Field(
        3,
        ge=1,
        le=10,
        description="Maximum number of scenes to attempt to process",
    )


class SatelliteFetchResponse(BaseModel):
    area_id: str
    area_name: str
    scenes_found: int
    processed_count: int
    skipped_count: int
    processed_assessments: List[AssessmentResponse]
    skipped_scenes: List[str]
    errors: List[str]


@router.get(
    "/areas",
    response_model=List[MonitoredAreaResponse],
    summary="List Monitored Areas",
    description="List all geographically configured Sentinel-1 monitoring areas.",
)
def list_monitored_areas() -> List[MonitoredAreaResponse]:
    areas = get_monitored_areas()
    return [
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


@router.post(
    "/fetch",
    response_model=SatelliteFetchResponse,
    summary="Fetch Sentinel-1 Scenes",
    description=(
        "Query Copernicus Sentinel Hub API, fetch new IW GRD scenes, and assess flood hazard "
        "(Team only)."
    ),
)
def fetch_satellite_data(
    req: SatelliteFetchRequest,
    team_member: str = Depends(verify_team_member),
    db: Session = Depends(get_db),
) -> SatelliteFetchResponse:
    area = get_monitored_area(req.area_id)
    if not area:
        raise NotFoundError(f"Monitored area '{req.area_id}' not found.")

    end_time = datetime.now(timezone.utc)
    start_time = end_time - timedelta(days=req.days_back)

    scenes = search_sentinel1_scenes(
        area=area,
        start_time=start_time,
        end_time=end_time,
        max_results=req.max_scenes,
    )

    processed: List[AssessmentResponse] = []
    skipped: List[str] = []
    errors: List[str] = []

    for scene in scenes:
        if is_scene_already_processed(db, scene.product_id):
            skipped.append(f"{scene.product_id} (already assessed)")
            continue

        try:
            assessment_model = fetch_and_assess_scene(scene=scene, area=area, db=db)
            if assessment_model:
                resp = get_assessment(db, assessment_model.assessment_id)
                if resp:
                    processed.append(resp)
            else:
                skipped.append(scene.product_id)
        except AppError as exc:
            errors.append(f"{scene.product_id}: {exc.message}")
            if exc.code == "COPERNICUS_QUOTA_EXCEEDED":
                break
        except Exception as exc:
            errors.append(f"{scene.product_id}: {str(exc)}")

    return SatelliteFetchResponse(
        area_id=area.area_id,
        area_name=area.name,
        scenes_found=len(scenes),
        processed_count=len(processed),
        skipped_count=len(skipped),
        processed_assessments=processed,
        skipped_scenes=skipped,
        errors=errors,
    )
