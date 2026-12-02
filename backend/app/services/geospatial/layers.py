"""Service for importing, validating, and querying geographical reference layers."""

import json
import logging
from datetime import datetime
from typing import Any, Dict, List, Optional, Set, Tuple

from geoalchemy2.elements import WKTElement
from shapely.geometry import shape
from shapely.validation import explain_validity
from sqlalchemy import distinct, func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from backend.app.core.errors import InvalidGeometryError, InvalidInputError
from backend.app.database.models import GeoFeatureModel
from backend.app.schemas.layer import (
    ALLOWED_LAYER_TYPES,
    OSM_ODBL_ATTRIBUTION,
    GeoJSONFeature,
    LayerFeatureCollection,
    LayerSummaryResponse,
)

logger = logging.getLogger("nirvyx.services.layers")

ALLOWED_GEOMETRIES: Dict[str, Set[str]] = {
    "roads": {"LineString", "MultiLineString"},
    "buildings": {"Polygon", "MultiPolygon"},
    "settlements": {"Point", "MultiPoint", "Polygon", "MultiPolygon"},
    "admin_boundaries": {"Polygon", "MultiPolygon"},
    "infrastructure": {
        "Point",
        "MultiPoint",
        "LineString",
        "MultiLineString",
        "Polygon",
        "MultiPolygon",
    },
}


def validate_geojson_data(
    data: Dict[str, Any],
    layer_type: str,
) -> List[Dict[str, Any]]:
    """Validate GeoJSON structure, EPSG:4326 bounds, and geometry validity.

    Raises:
        InvalidInputError: If payload or layer_type is malformed.
        InvalidGeometryError: If any feature contains invalid geometry, listing
            feature index and exact reason per CONTRACTS.md.
    """
    if layer_type not in ALLOWED_LAYER_TYPES:
        raise InvalidInputError(
            f"Invalid layer_type '{layer_type}'. Allowed types: {', '.join(ALLOWED_LAYER_TYPES)}."
        )

    if not isinstance(data, dict):
        raise InvalidInputError("GeoJSON root must be a JSON object.")

    if data.get("type") != "FeatureCollection":
        raise InvalidInputError("GeoJSON must be a FeatureCollection.")

    features = data.get("features")
    if not isinstance(features, list):
        raise InvalidInputError("GeoJSON FeatureCollection must contain a 'features' array.")

    allowed_types = ALLOWED_GEOMETRIES[layer_type]
    invalid_features: List[Dict[str, Any]] = []
    validated_records: List[Dict[str, Any]] = []

    for idx, feature in enumerate(features):
        if not isinstance(feature, dict):
            invalid_features.append({"index": idx, "reason": "Feature item must be a JSON object."})
            continue

        geom_dict = feature.get("geometry")
        if not geom_dict or not isinstance(geom_dict, dict):
            invalid_features.append({"index": idx, "reason": "Missing or null geometry."})
            continue

        geom_type = geom_dict.get("type")
        if geom_type not in allowed_types:
            invalid_features.append(
                {
                    "index": idx,
                    "reason": (
                        f"Geometry type '{geom_type}' not allowed for layer '{layer_type}'. "
                        f"Allowed: {sorted(list(allowed_types))}."
                    ),
                }
            )
            continue

        try:
            geom_obj = shape(geom_dict)
        except Exception as exc:
            invalid_features.append(
                {"index": idx, "reason": f"Malformed geometry coordinates: {str(exc)}"}
            )
            continue

        if geom_obj.is_empty:
            invalid_features.append({"index": idx, "reason": "Geometry is empty."})
            continue

        # Coordinate bounds check for EPSG:4326
        minx, miny, maxx, maxy = geom_obj.bounds
        if minx < -180.0 or maxx > 180.0 or miny < -90.0 or maxy > 90.0:
            invalid_features.append(
                {
                    "index": idx,
                    "reason": (
                        f"Coordinates outside EPSG:4326 range (lng: [{minx:.4f}, {maxx:.4f}], "
                        f"lat: [{miny:.4f}, {maxy:.4f}]). Expected lng [-180, 180], lat [-90, 90]."
                    ),
                }
            )
            continue

        # Topological validity check (reject self-intersecting polygons, etc.)
        if not geom_obj.is_valid:
            reason = explain_validity(geom_obj)
            invalid_features.append({"index": idx, "reason": f"Invalid geometry: {reason}."})
            continue

        props = feature.get("properties") or {}
        source_fid = (
            str(feature.get("id"))
            if feature.get("id") is not None
            else str(props.get("id") or props.get("@id") or props.get("osm_id") or f"feature_{idx}")
        )
        name = props.get("name") or props.get("name:en") or props.get("ref") or None

        validated_records.append(
            {
                "index": idx,
                "name": str(name)[:255] if name else None,
                "source_feature_id": source_fid[:255],
                "properties": props,
                "geom_wkt": geom_obj.wkt,
            }
        )

    # If any feature was invalid, nothing is imported (no silent repair)
    if invalid_features:
        raise InvalidGeometryError(
            f"Found {len(invalid_features)} invalid feature(s) in upload for layer '{layer_type}'.",
            details={"invalid_features": invalid_features},
        )

    return validated_records


def _parse_optional_datetime(val: Any) -> Optional[datetime]:
    if not val:
        return None
    if isinstance(val, datetime):
        return val
    try:
        return datetime.fromisoformat(str(val).replace("Z", "+00:00"))
    except ValueError:
        return None


def import_geojson_layer(
    db: Session,
    layer_type: str,
    source: str,
    geojson_data: Dict[str, Any],
    extract_date: Optional[datetime] = None,
    extract_provider: Optional[str] = None,
) -> int:
    """Import or update GeoJSON layer features in batched upserts within one transaction.

    Returns:
        Number of features imported/updated.
    """
    records = validate_geojson_data(geojson_data, layer_type)
    if not records:
        return 0

    resolved_extract_date = (
        extract_date
        or _parse_optional_datetime(geojson_data.get("extract_date"))
        or _parse_optional_datetime((geojson_data.get("osm3s") or {}).get("timestamp_osm_base"))
    )
    resolved_provider = extract_provider or geojson_data.get("extract_provider")

    insert_rows = [
        {
            "layer_type": layer_type,
            "name": r["name"],
            "source": source,
            "source_feature_id": r["source_feature_id"],
            "extract_date": resolved_extract_date,
            "extract_provider": resolved_provider,
            "properties": r["properties"],
            "geom": WKTElement(r["geom_wkt"], srid=4326),
        }
        for r in records
    ]

    # Batch upserts to stay well below PostgreSQL bind-parameter limits on large OSM extracts
    batch_size = 1000
    for start in range(0, len(insert_rows), batch_size):
        batch = insert_rows[start : start + batch_size]
        stmt = pg_insert(GeoFeatureModel).values(batch)
        stmt = stmt.on_conflict_do_update(
            index_elements=["layer_type", "source", "source_feature_id"],
            set_={
                "name": stmt.excluded.name,
                "extract_date": stmt.excluded.extract_date,
                "extract_provider": stmt.excluded.extract_provider,
                "properties": stmt.excluded.properties,
                "geom": stmt.excluded.geom,
                "imported_at": func.now(),
            },
        )
        db.execute(stmt)

    db.commit()
    logger.info(
        f"Imported/updated {len(insert_rows)} features for layer '{layer_type}' from '{source}'."
    )
    return len(insert_rows)


def list_layers_summary(db: Session) -> List[LayerSummaryResponse]:
    """Retrieve summary of all layer types, their feature counts, sources, and extract info."""
    results: List[LayerSummaryResponse] = []

    stmt = select(
        GeoFeatureModel.layer_type,
        func.count(GeoFeatureModel.id).label("count"),
        func.array_agg(distinct(GeoFeatureModel.source)).label("sources"),
        func.max(GeoFeatureModel.extract_date).label("extract_date"),
        func.array_agg(distinct(GeoFeatureModel.extract_provider)).label("providers"),
    ).group_by(GeoFeatureModel.layer_type)

    rows = db.execute(stmt).all()
    data_by_type = {}
    for row in rows:
        providers = [p for p in (row.providers or []) if p]
        data_by_type[row.layer_type] = (
            row.count,
            [s for s in (row.sources or []) if s],
            row.extract_date,
            providers[0] if providers else None,
        )

    # Ensure all 5 standard layers are returned even if count is 0
    for layer in ALLOWED_LAYER_TYPES:
        if layer in data_by_type:
            count, sources, ext_date, ext_prov = data_by_type[layer]
            results.append(
                LayerSummaryResponse(
                    layer_type=layer,
                    feature_count=count,
                    sources=sources,
                    extract_date=ext_date,
                    extract_provider=ext_prov,
                    attribution=OSM_ODBL_ATTRIBUTION,
                )
            )
        else:
            results.append(
                LayerSummaryResponse(
                    layer_type=layer,
                    feature_count=0,
                    sources=[],
                    extract_date=None,
                    extract_provider=None,
                    attribution=OSM_ODBL_ATTRIBUTION,
                )
            )

    return results


def query_layer_features(
    db: Session,
    layer_type: str,
    bbox: Optional[Tuple[float, float, float, float]] = None,
    limit: int = 1000,
) -> LayerFeatureCollection:
    """Retrieve features for a layer with optional bounding box and limit."""
    if layer_type not in ALLOWED_LAYER_TYPES:
        raise InvalidInputError(
            f"Invalid layer_type '{layer_type}'. Allowed types: {', '.join(ALLOWED_LAYER_TYPES)}."
        )

    filters = [GeoFeatureModel.layer_type == layer_type]

    if bbox:
        west, south, east, north = bbox
        envelope = func.ST_MakeEnvelope(west, south, east, north, 4326)
        filters.append(func.ST_Intersects(GeoFeatureModel.geom, envelope))

    # Total matching features count
    count_stmt = select(func.count(GeoFeatureModel.id)).where(*filters)
    total_count = db.scalar(count_stmt) or 0

    # Query up to limit
    stmt = (
        select(
            GeoFeatureModel.id,
            GeoFeatureModel.name,
            GeoFeatureModel.source,
            GeoFeatureModel.source_feature_id,
            GeoFeatureModel.properties,
            func.ST_AsGeoJSON(GeoFeatureModel.geom).label("geojson"),
        )
        .where(*filters)
        .limit(limit)
    )

    rows = db.execute(stmt).all()
    features: List[GeoJSONFeature] = []

    for r in rows:
        geom_dict = json.loads(r.geojson) if r.geojson else {}
        props = dict(r.properties or {})
        props.update(
            {
                "id": r.id,
                "name": r.name,
                "source": r.source,
                "source_feature_id": r.source_feature_id,
                "layer_type": layer_type,
            }
        )
        features.append(
            GeoJSONFeature(
                type="Feature",
                id=r.id,
                properties=props,
                geometry=geom_dict,
            )
        )

    return LayerFeatureCollection(
        type="FeatureCollection",
        features=features,
        truncated=total_count > limit,
    )
