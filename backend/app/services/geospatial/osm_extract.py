"""OpenStreetMap extraction and normalization service using Overpass API.

Fetches real buildings, roads, settlements, hospitals, schools, emergency
facilities, and administrative boundaries for configured monitoring areas,
recording the extract date and ODbL 1.0 attribution.
"""

import json
import logging
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import requests
from shapely.geometry import LineString, MultiPolygon, Polygon, mapping
from shapely.ops import linemerge, polygonize
from sqlalchemy.orm import Session

from backend.app.core.areas import MonitoredArea
from backend.app.schemas.layer import (
    ALLOWED_LAYER_TYPES,
    OSM_ODBL_ATTRIBUTION,
)
from backend.app.services.geospatial.layers import import_geojson_layer

logger = logging.getLogger("nirvyx.services.osm_extract")

OVERPASS_ENDPOINT = "https://overpass-api.de/api/interpreter"
OVERPASS_ENDPOINTS: List[str] = [
    OVERPASS_ENDPOINT,
    "https://overpass.kumi.systems/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
]
OSM_EXTRACT_PROVIDER = "OpenStreetMap Overpass API"
USER_AGENT = (
    "NIRVYX-Disaster-Assessment/1.0 "
    "(Student project at VIT Bhopal University; https://www.openstreetmap.org/copyright)"
)
MAX_BBOX_AREA_DEG2 = 0.5

LAYER_QUERIES: Dict[str, str] = {
    "roads": 'way["highway"]({s},{w},{n},{e});',
    "buildings": 'way["building"]({s},{w},{n},{e});',
    "settlements": (
        'node["place"~"^(city|town|village|hamlet|suburb|neighbourhood)$"]({s},{w},{n},{e});'
        'way["place"~"^(city|town|village|hamlet|suburb|neighbourhood)$"]({s},{w},{n},{e});'
    ),
    "infrastructure": (
        'node["amenity"~"^(hospital|clinic|doctors|school|college|university|police|fire_station)$"]'
        "({s},{w},{n},{e});"
        'way["amenity"~"^(hospital|clinic|doctors|school|college|university|police|fire_station)$"]'
        "({s},{w},{n},{e});"
        'node["emergency"]({s},{w},{n},{e});'
        'way["emergency"]({s},{w},{n},{e});'
        'node["social_facility"="shelter"]({s},{w},{n},{e});'
        'way["social_facility"="shelter"]({s},{w},{n},{e});'
        'way["bridge"="yes"]({s},{w},{n},{e});'
        'node["power"="substation"]({s},{w},{n},{e});'
        'way["power"="substation"]({s},{w},{n},{e});'
    ),
    "admin_boundaries": (
        'relation["boundary"="administrative"]["admin_level"~"^(4|6|8)$"]({s},{w},{n},{e});'
    ),
}


def classify_facility_category(tags: Dict[str, Any]) -> Optional[str]:
    """Derive a plain facility category for infrastructure and public buildings."""
    amenity = str(tags.get("amenity", "")).lower()
    building = str(tags.get("building", "")).lower()
    emergency = str(tags.get("emergency", "")).lower()
    social = str(tags.get("social_facility", "")).lower()

    if amenity in ("hospital", "clinic", "doctors") or building == "hospital":
        return "hospital"
    if amenity in ("school", "college", "university") or building in ("school", "university"):
        return "school"
    if amenity in ("police", "fire_station") or bool(emergency) or social == "shelter":
        return "emergency"
    if str(tags.get("bridge", "")).lower() == "yes":
        return "bridge"
    if str(tags.get("power", "")).lower() == "substation":
        return "power"
    return None


def query_overpass(
    ql_query: str,
    timeout: int = 60,
    max_retries: int = 3,
    endpoint: Optional[str] = None,
) -> Dict[str, Any]:
    """Execute Overpass QL query with identifying User-Agent, mirror fallback, and retry."""
    payload = {"data": f"[out:json][timeout:{timeout}];({ql_query});out geom;"}
    headers = {
        "User-Agent": USER_AGENT,
        "Accept": "application/json",
    }
    endpoints = [endpoint] if endpoint else OVERPASS_ENDPOINTS

    last_exc: Optional[Exception] = None
    for target_url in endpoints:
        for attempt in range(1, max_retries + 1):
            try:
                resp = requests.post(
                    target_url,
                    data=payload,
                    headers=headers,
                    timeout=timeout + 10,
                )
                if resp.status_code == 429:
                    retry_after = int(resp.headers.get("Retry-After", attempt * 5))
                    if attempt < max_retries:
                        logger.warning(
                            "Overpass (%s) rate limited (429); waiting %ss...",
                            target_url,
                            retry_after,
                        )
                        time.sleep(retry_after)
                        continue
                    last_exc = RuntimeError(f"Rate limit exceeded on {target_url} (HTTP 429).")
                    break
                resp.raise_for_status()
                return resp.json()
            except (requests.RequestException, ValueError) as exc:
                last_exc = exc
                logger.warning(
                    "Overpass request to %s attempt %s/%s failed: %s",
                    target_url,
                    attempt,
                    max_retries,
                    exc,
                )
                if attempt < max_retries:
                    time.sleep(attempt * 2)

    raise RuntimeError(f"Overpass API query failed across all endpoints: {last_exc}") from last_exc


def parse_overpass_extract_date(data: Dict[str, Any]) -> datetime:
    """Extract authoritative OSM base timestamp from Overpass response metadata."""
    ts_str = (data.get("osm3s") or {}).get("timestamp_osm_base")
    if ts_str:
        try:
            return datetime.fromisoformat(str(ts_str).replace("Z", "+00:00"))
        except ValueError:
            pass
    return datetime.now(timezone.utc)


def _assemble_relation_polygon(members: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """Safely assemble outer way segments of an OSM relation into valid polygon GeoJSON."""
    lines: List[LineString] = []
    for member in members:
        if member.get("role") in ("outer", "") and member.get("geometry"):
            coords = [(float(pt["lon"]), float(pt["lat"])) for pt in member["geometry"]]
            if len(coords) >= 2:
                lines.append(LineString(coords))

    if not lines:
        return None

    merged = linemerge(lines)
    polys = list(polygonize(merged))
    valid_polys = [p for p in polys if p.is_valid and not p.is_empty and p.area > 0]
    if not valid_polys:
        return None

    geom_obj: Polygon | MultiPolygon = (
        valid_polys[0] if len(valid_polys) == 1 else MultiPolygon(valid_polys)
    )
    if not geom_obj.is_valid:
        return None
    return mapping(geom_obj)


def element_to_geojson_feature(
    elem: Dict[str, Any],
    layer_type: str,
) -> Optional[Dict[str, Any]]:
    """Convert an Overpass element with geometry into a valid GeoJSON Feature."""
    elem_type = elem.get("type")
    elem_id = elem.get("id")
    tags = elem.get("tags") or {}

    properties = dict(tags)
    properties["osm_id"] = elem_id
    properties["osm_type"] = elem_type
    properties["source"] = OSM_ODBL_ATTRIBUTION
    properties["layer_type"] = layer_type
    if "name" in tags:
        properties["name"] = tags["name"]

    facility_cat = classify_facility_category(tags)
    if facility_cat:
        properties["facility_category"] = facility_cat

    if elem_type == "node":
        lat = elem.get("lat")
        lon = elem.get("lon")
        if lat is None or lon is None:
            return None
        lng_f, lat_f = float(lon), float(lat)
        if not (-180.0 <= lng_f <= 180.0 and -90.0 <= lat_f <= 90.0):
            return None
        return {
            "type": "Feature",
            "id": f"node/{elem_id}",
            "properties": properties,
            "geometry": {"type": "Point", "coordinates": [lng_f, lat_f]},
        }

    if elem_type == "way":
        geom_coords = elem.get("geometry")
        if not geom_coords or len(geom_coords) < 2:
            return None

        coords = [(float(pt["lon"]), float(pt["lat"])) for pt in geom_coords]
        is_closed = coords[0] == coords[-1] and len(coords) >= 4
        wants_polygon = layer_type in ("buildings", "admin_boundaries") or (
            layer_type in ("settlements", "infrastructure") and is_closed and "bridge" not in tags
        )

        if wants_polygon:
            ring = list(coords)
            if ring[0] != ring[-1]:
                ring.append(ring[0])
            if len(ring) < 4:
                return None
            poly = Polygon(ring)
            if not poly.is_valid or poly.is_empty or poly.area <= 0:
                return None
            geom_json = mapping(poly)
        else:
            line = LineString(coords)
            if not line.is_valid or line.is_empty:
                return None
            geom_json = mapping(line)

        return {
            "type": "Feature",
            "id": f"way/{elem_id}",
            "properties": properties,
            "geometry": geom_json,
        }

    if elem_type == "relation":
        geom_json = _assemble_relation_polygon(elem.get("members", []))
        if not geom_json:
            return None
        return {
            "type": "Feature",
            "id": f"relation/{elem_id}",
            "properties": properties,
            "geometry": geom_json,
        }

    return None


def fetch_osm_layer_geojson(
    layer_type: str,
    bbox: Tuple[float, float, float, float],
    timeout: int = 60,
    endpoint: Optional[str] = None,
) -> Tuple[Dict[str, Any], datetime]:
    """Fetch a single OSM layer for a WGS84 bounding box and wrap as FeatureCollection."""
    if layer_type not in LAYER_QUERIES:
        raise ValueError(f"Unsupported OSM layer type: {layer_type}")

    west, south, east, north = bbox
    area_deg2 = (east - west) * (north - south)
    if area_deg2 > MAX_BBOX_AREA_DEG2:
        raise ValueError(
            f"Bounding box area {area_deg2:.3f} deg^2 exceeds safety limit {MAX_BBOX_AREA_DEG2}."
        )

    ql = LAYER_QUERIES[layer_type].format(w=west, s=south, e=east, n=north)
    raw = query_overpass(ql, timeout=timeout, endpoint=endpoint)
    extract_date = parse_overpass_extract_date(raw)

    features: List[Dict[str, Any]] = []
    seen_ids = set()
    for elem in raw.get("elements", []):
        feat = element_to_geojson_feature(elem, layer_type)
        if feat and feat["id"] not in seen_ids:
            seen_ids.add(feat["id"])
            features.append(feat)

    fc: Dict[str, Any] = {
        "type": "FeatureCollection",
        "name": f"OSM_{layer_type}",
        "attribution": OSM_ODBL_ATTRIBUTION,
        "extract_date": extract_date.isoformat(),
        "extract_provider": OSM_EXTRACT_PROVIDER,
        "features": features,
    }
    return fc, extract_date


def sync_area_osm_layers(
    db: Session,
    area: MonitoredArea,
    layer_types: Optional[List[str]] = None,
    save_dir: Optional[Path] = None,
    timeout: int = 60,
) -> Dict[str, Any]:
    """Fetch real OpenStreetMap layers for a monitoring area and import into PostGIS."""
    targets = [lyr for lyr in (layer_types or ALLOWED_LAYER_TYPES) if lyr in ALLOWED_LAYER_TYPES]
    imported_counts: Dict[str, int] = {}
    errors: List[str] = []
    latest_extract_date: Optional[datetime] = None

    if save_dir is not None:
        save_dir.mkdir(parents=True, exist_ok=True)

    for idx, lyr in enumerate(targets):
        try:
            fc, ext_date = fetch_osm_layer_geojson(
                layer_type=lyr,
                bbox=area.bbox,
                timeout=timeout,
            )
            if latest_extract_date is None or ext_date > latest_extract_date:
                latest_extract_date = ext_date

            if save_dir is not None:
                out_file = save_dir / f"{lyr}.geojson"
                with open(out_file, "w", encoding="utf-8") as f:
                    json.dump(fc, f)

            count = import_geojson_layer(
                db=db,
                layer_type=lyr,
                source=OSM_ODBL_ATTRIBUTION,
                geojson_data=fc,
                extract_date=ext_date,
                extract_provider=OSM_EXTRACT_PROVIDER,
            )
            imported_counts[lyr] = count

            if idx < len(targets) - 1:
                time.sleep(1.0)
        except Exception as exc:
            logger.error("Failed to sync OSM layer '%s' for '%s': %s", lyr, area.area_id, exc)
            errors.append(f"{lyr}: {exc}")

    return {
        "area_id": area.area_id,
        "area_name": area.name,
        "extract_date": latest_extract_date,
        "extract_provider": OSM_EXTRACT_PROVIDER,
        "attribution": OSM_ODBL_ATTRIBUTION,
        "imported_counts": imported_counts,
        "errors": errors,
    }
