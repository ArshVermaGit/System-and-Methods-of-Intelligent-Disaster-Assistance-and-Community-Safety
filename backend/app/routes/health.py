"""Health check and status route handlers."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends

from backend.app.core.config import Settings, get_settings
from backend.app.schemas.health import (
    ApiHealthResponse,
    LegacyHealthResponse,
    LegacyRootResponse,
)
from backend.app.schemas.public import PublicApiResponse

router = APIRouter(tags=["Health & Status"])

_API_SOURCE = "NIRVYX API"


@router.get(
    "/",
    response_model=PublicApiResponse[LegacyRootResponse],
    summary="Root API Info",
)
def get_root() -> PublicApiResponse[LegacyRootResponse]:
    """Return legacy root information wrapped in the standard public envelope."""
    return PublicApiResponse(
        available=True,
        data=LegacyRootResponse(
            project="System and Methods of Intelligent Disaster Assistance and Community Safety",
            phase="EPICS Phase I",
            status="operational",
            docs="/docs",
        ),
        source=_API_SOURCE,
        updatedAt=datetime.now(timezone.utc),
    )


@router.get(
    "/health",
    response_model=PublicApiResponse[LegacyHealthResponse],
    summary="Legacy Health Check",
)
def get_legacy_health(
    settings: Settings = Depends(get_settings),
) -> PublicApiResponse[LegacyHealthResponse]:
    """Return legacy /health endpoint status wrapped in the standard public envelope."""
    return PublicApiResponse(
        available=True,
        data=LegacyHealthResponse(
            status="healthy",
            service="backend",
            environment=settings.ENVIRONMENT,
        ),
        source=_API_SOURCE,
        updatedAt=datetime.now(timezone.utc),
    )


@router.get(
    "/api/health",
    response_model=PublicApiResponse[ApiHealthResponse],
    summary="API Health",
)
def get_api_health(
    settings: Settings = Depends(get_settings),
) -> PublicApiResponse[ApiHealthResponse]:
    """Return API health status independently of database or feed availability."""
    return PublicApiResponse(
        available=True,
        data=ApiHealthResponse(
            status="running",
            application="NIRVYX",
            version=settings.VERSION,
            environment=settings.ENVIRONMENT,
        ),
        source=_API_SOURCE,
        updatedAt=datetime.now(timezone.utc),
    )
