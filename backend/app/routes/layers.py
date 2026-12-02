"""API endpoints for geographical reference layers per CONTRACTS.md Section 3."""

import json
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile, status
from sqlalchemy.orm import Session

from backend.app.core.areas import get_monitored_area
from backend.app.core.auth import verify_team_member
from backend.app.core.config import get_settings
from backend.app.core.errors import FileTooLargeError, InvalidInputError, NotFoundError
from backend.app.database.session import get_db
from backend.app.schemas.layer import (
    ALLOWED_LAYER_TYPES,
    OSM_COMPLETENESS_NOTE,
    OSM_ODBL_ATTRIBUTION,
    LayerFeatureCollection,
    LayerImportResponse,
    LayerSummaryResponse,
    OsmSyncRequest,
    OsmSyncResponse,
)
from backend.app.services.geospatial.layers import (
    import_geojson_layer,
    list_layers_summary,
    query_layer_features,
)
from backend.app.services.geospatial.osm_extract import sync_area_osm_layers

router = APIRouter(prefix="/api/layers", tags=["Layers"])


@router.get(
    "",
    response_model=List[LayerSummaryResponse],
    summary="List Layers Summary",
    description="Returns feature count and data sources for all supported reference layers.",
)
def get_layers(
    db: Session = Depends(get_db),
) -> List[LayerSummaryResponse]:
    """Retrieve summary of all reference layers."""
    return list_layers_summary(db)


@router.get(
    "/{layer_type}/features",
    response_model=LayerFeatureCollection,
    summary="Query Layer Features",
    description="Query features for a layer with optional bounding box and limit.",
)
def get_features(
    layer_type: str,
    bbox: Optional[str] = Query(
        None,
        description="Bounding box in EPSG:4326 format: west,south,east,north",
    ),
    limit: int = Query(
        1000,
        ge=1,
        le=5000,
        description="Maximum number of features to return (max 5000)",
    ),
    db: Session = Depends(get_db),
) -> LayerFeatureCollection:
    """Retrieve features for a layer with optional bbox filter."""
    if layer_type not in ALLOWED_LAYER_TYPES:
        raise InvalidInputError(
            f"Invalid layer_type '{layer_type}'. Allowed types: {', '.join(ALLOWED_LAYER_TYPES)}."
        )

    parsed_bbox = None
    if bbox:
        parts = bbox.split(",")
        if len(parts) != 4:
            raise InvalidInputError(
                "Parameter 'bbox' must contain 4 comma-separated values: west,south,east,north."
            )
        try:
            west, south, east, north = (float(p.strip()) for p in parts)
        except ValueError as exc:
            raise InvalidInputError("Bounding box coordinates must be valid numbers.") from exc

        if west < -180.0 or east > 180.0 or south < -90.0 or north > 90.0:
            raise InvalidInputError(
                "Bounding box coordinates out of range for EPSG:4326. "
                "Expected longitude in [-180, 180] and latitude in [-90, 90]."
            )
        if west > east:
            raise InvalidInputError(
                "Bounding box west longitude cannot be greater than east longitude."
            )
        if south > north:
            raise InvalidInputError(
                "Bounding box south latitude cannot be greater than north latitude."
            )

        parsed_bbox = (west, south, east, north)

    return query_layer_features(db, layer_type=layer_type, bbox=parsed_bbox, limit=limit)


@router.post(
    "",
    response_model=LayerImportResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Import GeoJSON Layer",
    description="Upload a GeoJSON FeatureCollection in EPSG:4326 to populate a layer (Team only).",
)
async def import_layer(
    file: UploadFile = File(..., description="GeoJSON FeatureCollection file"),
    layer_type: str = Form(..., description="Target layer type"),
    source: str = Form(
        ..., description="Data provenance attribution (e.g. © OpenStreetMap contributors)"
    ),
    extract_date: Optional[datetime] = Form(
        None, description="Optional ISO-8601 timestamp of the map extract"
    ),
    extract_provider: Optional[str] = Form(
        None, description="Optional extract provider name (e.g. OpenStreetMap Overpass API)"
    ),
    team_member: str = Depends(verify_team_member),
    db: Session = Depends(get_db),
) -> LayerImportResponse:
    """Validate and import a GeoJSON reference layer."""
    if layer_type not in ALLOWED_LAYER_TYPES:
        raise InvalidInputError(
            f"Invalid layer_type '{layer_type}'. Allowed types: {', '.join(ALLOWED_LAYER_TYPES)}."
        )

    clean_source = source.strip()
    if not clean_source:
        raise InvalidInputError("Source attribution parameter cannot be empty.")

    settings = get_settings()
    max_bytes = settings.max_upload_bytes
    chunks = []
    total_bytes = 0
    chunk_size = 64 * 1024

    while True:
        chunk = await file.read(chunk_size)
        if not chunk:
            break
        total_bytes += len(chunk)
        if total_bytes > max_bytes:
            raise FileTooLargeError(
                f"Uploaded GeoJSON file exceeds limit of {settings.MAX_UPLOAD_MB} MB.",
                details={"max_mb": settings.MAX_UPLOAD_MB, "received_bytes": total_bytes},
            )
        chunks.append(chunk)

    content = b"".join(chunks)

    try:
        data = json.loads(content.decode("utf-8"))
    except Exception as exc:
        raise InvalidInputError(f"Uploaded file is not valid JSON: {str(exc)}") from exc

    count = import_geojson_layer(
        db=db,
        layer_type=layer_type,
        source=clean_source,
        geojson_data=data,
        extract_date=extract_date,
        extract_provider=extract_provider,
    )

    return LayerImportResponse(
        layer_type=layer_type,
        feature_count=count,
        source=clean_source,
        extract_date=extract_date,
        extract_provider=extract_provider,
        attribution=OSM_ODBL_ATTRIBUTION,
        message=f"Successfully imported/updated {count} features for layer '{layer_type}'.",
    )


@router.post(
    "/sync-osm",
    response_model=OsmSyncResponse,
    summary="Sync Real OpenStreetMap Layers",
    description=(
        "Fetch real buildings, roads, settlements, hospitals/schools/emergency facilities, "
        "and boundaries from Overpass API for a configured monitoring area (Team only)."
    ),
)
def sync_osm_for_area(
    req: OsmSyncRequest,
    team_member: str = Depends(verify_team_member),
    db: Session = Depends(get_db),
) -> OsmSyncResponse:
    """Fetch and import real OSM layers for a configured area."""
    area = get_monitored_area(req.area_id)
    if not area:
        raise NotFoundError(f"Monitored area '{req.area_id}' not found.")

    settings = get_settings()
    save_dir = settings.storage_path.parent / "data" / "raw" / "osm" / area.area_id
    res = sync_area_osm_layers(
        db=db,
        area=area,
        layer_types=list(req.layers) if req.layers else None,
        save_dir=save_dir,
    )
    return OsmSyncResponse(
        area_id=res["area_id"],
        area_name=res["area_name"],
        extract_date=res["extract_date"],
        extract_provider=res["extract_provider"],
        attribution=res["attribution"],
        completeness_note=OSM_COMPLETENESS_NOTE,
        imported_counts=res["imported_counts"],
        errors=res["errors"],
    )
