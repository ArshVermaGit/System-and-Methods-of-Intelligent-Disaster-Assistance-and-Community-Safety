#!/usr/bin/env python3
"""Fetch real OpenStreetMap layers via Overpass API for configured monitoring areas.

Records extract date and ODbL 1.0 attribution, and optionally imports directly
into PostgreSQL/PostGIS.
"""

import argparse
import json
import logging
import sys
import time
from pathlib import Path
from typing import Tuple

REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from backend.app.core.areas import get_monitored_area, get_monitored_areas  # noqa: E402
from backend.app.database.session import get_db_sessionmaker  # noqa: E402
from backend.app.services.geospatial.osm_extract import (  # noqa: E402
    LAYER_QUERIES,
    MAX_BBOX_AREA_DEG2,
    fetch_osm_layer_geojson,
    sync_area_osm_layers,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)
logger = logging.getLogger("nirvyx.fetch_osm")


def fetch_bbox_to_dir(
    bbox: Tuple[float, float, float, float],
    layers: list[str],
    output_dir: Path,
    timeout: int = 60,
) -> int:
    output_dir.mkdir(parents=True, exist_ok=True)
    total = 0
    for idx, lyr in enumerate(layers):
        if lyr not in LAYER_QUERIES:
            logger.warning("Unknown layer '%s', skipping.", lyr)
            continue
        fc, ext_date = fetch_osm_layer_geojson(layer_type=lyr, bbox=bbox, timeout=timeout)
        out_path = output_dir / f"{lyr}.geojson"
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(fc, f)
        count = len(fc["features"])
        total += count
        logger.info(
            "Saved %d features for '%s' (extract_date=%s) -> %s",
            count,
            lyr,
            ext_date.isoformat(),
            out_path,
        )
        if idx < len(layers) - 1:
            time.sleep(1.0)
    return total


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Fetch OpenStreetMap reference layers for NIRVYX hazard exposure assessment."
    )
    parser.add_argument(
        "--area-id",
        type=str,
        default=None,
        help="Configured monitoring area ID (e.g. 'bhopal').",
    )
    parser.add_argument(
        "--all-areas",
        action="store_true",
        help="Fetch OpenStreetMap data for all enabled monitoring areas.",
    )
    parser.add_argument(
        "--bbox",
        type=str,
        default="77.20,23.10,77.55,23.35",
        help="Custom WGS84 bounding box: west,south,east,north (used if --area-id not set).",
    )
    parser.add_argument(
        "--layers",
        type=str,
        default="roads,buildings,settlements,infrastructure,admin_boundaries",
        help="Comma-separated layer types to fetch.",
    )
    parser.add_argument(
        "--output-dir",
        type=str,
        default="data/raw/osm",
        help="Base output directory to save downloaded GeoJSON files.",
    )
    parser.add_argument(
        "--import-db",
        action="store_true",
        help="Also import fetched layers directly into PostgreSQL/PostGIS.",
    )
    parser.add_argument(
        "--timeout",
        type=int,
        default=60,
        help="Overpass query timeout in seconds.",
    )

    args = parser.parse_args()
    requested_layers = [lyr.strip() for lyr in args.layers.split(",") if lyr.strip()]
    base_dir = Path(args.output_dir)

    if args.all_areas or args.area_id:
        areas = (
            [a for a in get_monitored_areas().values() if a.enabled]
            if args.all_areas
            else [get_monitored_area(args.area_id)]
        )
        valid_areas = [a for a in areas if a is not None]
        if not valid_areas:
            logger.error("No matching monitoring area found.")
            sys.exit(1)

        if args.import_db:
            session_factory = get_db_sessionmaker()
            with session_factory() as db:
                for area in valid_areas:
                    res = sync_area_osm_layers(
                        db=db,
                        area=area,
                        layer_types=requested_layers,
                        save_dir=base_dir / area.area_id,
                        timeout=args.timeout,
                    )
                    logger.info("Area '%s' sync complete: %s", area.area_id, res)
        else:
            for area in valid_areas:
                fetch_bbox_to_dir(
                    bbox=area.bbox,
                    layers=requested_layers,
                    output_dir=base_dir / area.area_id,
                    timeout=args.timeout,
                )
        return

    parts = [float(p.strip()) for p in args.bbox.split(",")]
    if len(parts) != 4:
        logger.error("Bounding box must be 4 comma-separated values: west,south,east,north")
        sys.exit(1)

    west, south, east, north = parts
    area_deg2 = (east - west) * (north - south)
    if area_deg2 > MAX_BBOX_AREA_DEG2:
        logger.error(
            "BBox area %.2f deg² exceeds safety limit of %.2f deg².",
            area_deg2,
            MAX_BBOX_AREA_DEG2,
        )
        sys.exit(1)

    total = fetch_bbox_to_dir(
        bbox=(west, south, east, north),
        layers=requested_layers,
        output_dir=base_dir,
        timeout=args.timeout,
    )
    logger.info("Done! Fetched %d features across %d layers.", total, len(requested_layers))


if __name__ == "__main__":
    main()
