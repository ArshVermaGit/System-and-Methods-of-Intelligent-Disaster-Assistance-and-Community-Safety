"""System diagnostic (team-only) and safe public configuration routes."""

from fastapi import APIRouter, Depends

from backend.app.core.auth import verify_team_member
from backend.app.core.config import Settings, get_settings
from backend.app.database.session import get_db_status
from backend.app.schemas.admin import PublicConfigResponse
from backend.app.schemas.system import SystemInfoResponse
from backend.app.services.flood_service import get_flood_model_status
from backend.app.services.landslide_service import get_landslide_model_status
from backend.app.services.official.translations import get_hindi_translation_state

router = APIRouter(tags=["System Info"])


def build_system_info_payload(settings: Settings) -> dict:
    """Build full system diagnostic info (restricted to authenticated team endpoints)."""
    db_status = get_db_status()
    if db_status == "ready":
        db_message = "PostgreSQL + PostGIS operational and responsive."
    elif db_status == "not_configured":
        db_message = "Database connection URL not configured."
    else:
        db_message = "Database configured but unreachable."

    database_status = {
        "status": db_status,
        "message": db_message,
    }

    models_status = {
        "flood": get_flood_model_status(),
        "landslide": get_landslide_model_status(),
    }

    limits = {
        "max_upload_mb": settings.MAX_UPLOAD_MB,
        "max_pixels": settings.MAX_PIXELS,
    }

    input_specs = {
        "flood": {
            "format": "GeoTIFF (.tif/.tiff)",
            "channels": 2,
            "description": "Band 1: VV polarization, Band 2: VH polarization (dB backscatter)",
        },
        "landslide": {
            "format": "GeoTIFF (.tif/.tiff) or HDF5 (.h5)",
            "channels": 14,
            "description": "B1–B12 Sentinel-2 MSI bands, B13 slope, B14 DEM",
        },
    }

    disclaimer = (
        "NIRVYX supports preparedness and decision-making; "
        "it does not forecast future events and does not replace official warning authorities. "
        "Geographical overlap indicates potential exposure only."
    )

    return {
        "application": settings.APPLICATION_NAME,
        "version": settings.VERSION,
        "environment": settings.ENVIRONMENT,
        "database": database_status,
        "models": models_status,
        "limits": limits,
        "input_specs": input_specs,
        "disclaimer": disclaimer,
    }


@router.get(
    "/api/public/config",
    response_model=PublicConfigResponse,
    summary="Public Safe Configuration",
)
def get_public_config(settings: Settings = Depends(get_settings)) -> PublicConfigResponse:
    """Return non-sensitive public metadata without DB, counts, device, or file paths."""
    hindi_state = get_hindi_translation_state()
    return PublicConfigResponse(
        application=settings.APPLICATION_NAME,
        version=settings.VERSION,
        observation_staleness_days=settings.OBSERVATION_STALENESS_DAYS,
        flood_model_version=settings.FLOOD_MODEL_VERSION,
        disclaimer=(
            "NIRVYX supports preparedness and decision-making; "
            "it does not forecast future events and does not replace official warning authorities. "
            "Geographical overlap indicates potential exposure only."
        ),
        hindi_published=hindi_state.published,
        hindi_review_status=hindi_state.review_status,
    )


@router.get(
    "/api/system/info",
    response_model=SystemInfoResponse,
    summary="System and Component Info (Team only)",
)
def get_system_info(
    _team_member: str = Depends(verify_team_member),
    settings: Settings = Depends(get_settings),
):
    """Return diagnostic system info, model availability, and database status to team users."""
    return build_system_info_payload(settings)
