#!/usr/bin/env python3
"""Fetch reference geographical layers from OpenStreetMap via Overpass API.

Attribution: Data © OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright).
"""

import argparse
import json
import logging
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

# Add repo root to sys.path so backend modules can be imported
REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)
logger = logging.getLogger("nirvyx.fetch_osm")

OVERPASS_ENDPOINT = "https://overpass-api.de/api/interpreter"
USER_AGENT = (
    "NIRVYX-Disaster-Assessment/1.0 "
    "(System and Methods of Intelligent Disaster Assistance and Community Safety; "
    "EPICS Phase I, VIT Bhopal)"
)
ATTRIBUTION = "© OpenStreetMap contributors"
MAX_BBOX_AREA_DEG2 = 0.5  # Max bbox area in square degrees to prevent Overpass overload

LAYER_QUERIES = {
    "roads": 'way["highway"]({s},{w},{n},{e});',
    "buildings": 'way["building"]({s},{w},{n},{e});',
    "settlements": 'node["place"~"^(city|town|village|hamlet)$"]({s},{w},{n},{e});',
    "infrastructure": (
        'node["amenity"~"^(hospital|clinic|school|police|fire_station|shelter)$"]({s},{w},{n},{e});'
        'way["amenity"~"^(hospital|clinic|school|police|fire_station|shelter)$"]({s},{w},{n},{e});'
        'way["bridge"="yes"]({s},{w},{n},{e});'
        'node["power"="substation"]({s},{w},{n},{e});'
        'way["power"="substation"]({s},{w},{n},{e});'
    ),
    "admin_boundaries": (
        'relation["boundary"="administrative"]["admin_level"~"^(4|6|8)$"]({s},{w},{n},{e});'
    ),
}


def query_overpass(
    ql_query: str,
    timeout: int = 30,
    max_retries: int = 3,
) -> Dict[str, Any]:
    """Execute Overpass QL query with user agent and exponential backoff retry."""
    encoded_data = urllib.parse.urlencode(
        {"data": f"[out:json][timeout:{timeout}];({ql_query});out geom;"}
    ).encode("utf-8")

    req = urllib.request.Request(
        OVERPASS_ENDPOINT,
        data=encoded_data,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "application/json",
        },
    )

    for attempt in range(1, max_retries + 1):
        try:
            with urllib.request.urlopen(req, timeout=timeout + 5) as resp:
                raw_json = resp.read().decode("utf-8")
                return json.loads(raw_json)
        except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError) as exc:
            logger.warning(f"Overpass request attempt {attempt}/{max_retries} failed: {exc}")
            if attempt < max_retries:
                sleep_time = attempt * 3
                logger.info(f"Retrying in {sleep_time}s...")
                time.sleep(sleep_time)
            else:
                raise RuntimeError(
                    f"Overpass API query failed after {max_retries} attempts: {exc}"
                ) from exc

    return {}


def element_to_geojson_feature(
    elem: Dict[str, Any],
    layer_type: str,
) -> Optional[Dict[str, Any]]:
    """Convert an Overpass element with geometry into a GeoJSON Feature."""
    elem_type = elem.get("type")
    elem_id = elem.get("id")
    tags = elem.get("tags") or {}

    properties = dict(tags)
    properties["osm_id"] = elem_id
    properties["osm_type"] = elem_type
    properties["source"] = ATTRIBUTION
    properties["layer_type"] = layer_type
    if "name" in tags:
        properties["name"] = tags["name"]

    if elem_type == "node":
        lat = elem.get("lat")
        lon = elem.get("lon")
        if lat is None or lon is None:
            return None
        geometry = {"type": "Point", "coordinates": [float(lon), float(lat)]}
        return {
            "type": "Feature",
            "id": f"node/{elem_id}",
            "properties": properties,
            "geometry": geometry,
        }

    elif elem_type == "way":
        geom_coords = elem.get("geometry")
        if not geom_coords or len(geom_coords) < 2:
            return None

        coords = [[float(pt["lon"]), float(pt["lat"])] for pt in geom_coords]

        # Buildings or closed polygon ways
        is_closed = coords[0] == coords[-1] and len(coords) >= 4
        if layer_type in ("buildings", "admin_boundaries") or (is_closed and "building" in tags):
            if not is_closed:
                coords.append(coords[0])
            geometry = {"type": "Polygon", "coordinates": [coords]}
        else:
            geometry = {"type": "LineString", "coordinates": coords}

        return {
            "type": "Feature",
            "id": f"way/{elem_id}",
            "properties": properties,
            "geometry": geometry,
        }

    elif elem_type == "relation":
        # Relation parsing (multipolygons / admin boundaries)
        # If relations are complex, extract outer member rings or skip with notice
        members = elem.get("members", [])
        outer_coords: List[List[float]] = []
        for m in members:
            if m.get("role") == "outer" and m.get("geometry"):
                for pt in m["geometry"]:
                    outer_coords.append([float(pt["lon"]), float(pt["lat"])])

        if outer_coords and len(outer_coords) >= 4:
            if outer_coords[0] != outer_coords[-1]:
                outer_coords.append(outer_coords[0])
            return {
                "type": "Feature",
                "id": f"relation/{elem_id}",
                "properties": properties,
                "geometry": {
                    "type": "Polygon",
                    "coordinates": [outer_coords],
                },
            }
        else:
            logger.debug(f"Skipping relation/{elem_id}: complex rings cannot be cleanly assembled.")
            return None

    return None


def fetch_and_save_layer(
    layer_type: str,
    bbox: Tuple[float, float, float, float],
    output_dir: Path,
    timeout: int = 30,
) -> int:
    """Fetch one layer and save as GeoJSON FeatureCollection."""
    west, south, east, north = bbox
    ql = LAYER_QUERIES[layer_type].format(w=west, s=south, e=east, n=north)

    logger.info(f"Querying Overpass API for layer '{layer_type}'...")
    data = query_overpass(ql, timeout=timeout)
    elements = data.get("elements", [])

    features = []
    for elem in elements:
        feat = element_to_geojson_feature(elem, layer_type)
        if feat:
            features.append(feat)

    output_file = output_dir / f"{layer_type}.geojson"
    fc = {
        "type": "FeatureCollection",
        "name": f"OSM_{layer_type}",
        "crs": {
            "type": "name",
            "properties": {"name": "urn:ogc:def:crs:OGC:1.3:CRS84"},
        },
        "attribution": ATTRIBUTION,
        "features": features,
    }

    with open(output_file, "w", encoding="utf-8") as f:
        json.dump(fc, f, indent=2)

    logger.info(f"Saved {len(features)} features for '{layer_type}' -> {output_file}")
    return len(features)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Fetch OpenStreetMap reference layers for NIRVYX hazard exposure assessment."
    )
    parser.add_argument(
        "--bbox",
        type=str,
        default="77.38,23.22,77.44,23.28",  # Bhopal center sample area
        help="Bounding box in format: west,south,east,north",
    )
    parser.add_argument(
        "--layers",
        type=str,
        default="roads,buildings,settlements,infrastructure,admin_boundaries",
        help="Comma-separated layer types to fetch",
    )
    parser.add_argument(
        "--output-dir",
        type=str,
        default="data/raw/osm",
        help="Directory to save downloaded GeoJSON files",
    )
    parser.add_argument(
        "--timeout",
        type=int,
        default=30,
        help="Overpass query timeout in seconds",
    )

    args = parser.parse_args()

    parts = [float(p.strip()) for p in args.bbox.split(",")]
    if len(parts) != 4:
        logger.error("Bounding box must be 4 comma-separated values: west,south,east,north")
        sys.exit(1)

    west, south, east, north = parts
    area_deg2 = (east - west) * (north - south)
    if area_deg2 > MAX_BBOX_AREA_DEG2:
        logger.error(
            f"BBox area {area_deg2:.2f} deg² exceeds safety limit of {MAX_BBOX_AREA_DEG2} deg²."
        )
        sys.exit(1)

    out_dir = Path(args.output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    requested_layers = [lyr.strip() for lyr in args.layers.split(",") if lyr.strip()]

    total_fetched = 0
    for lyr in requested_layers:
        if lyr not in LAYER_QUERIES:
            logger.warning(f"Unknown layer '{lyr}', skipping.")
            continue
        try:
            count = fetch_and_save_layer(
                lyr,
                (west, south, east, north),
                out_dir,
                timeout=args.timeout,
            )
            total_fetched += count
            # Be polite to the public Overpass server between queries
            time.sleep(1.0)
        except Exception as exc:
            logger.error(f"Failed to fetch layer '{lyr}': {exc}")

    logger.info(f"Done! Fetched {total_fetched} features across {len(requested_layers)} layers.")


if __name__ == "__main__":
    main()
