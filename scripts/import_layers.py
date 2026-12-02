#!/usr/bin/env python3
"""Import reference geographical layers (GeoJSON) into PostgreSQL/PostGIS.

Attribution: Data © OpenStreetMap contributors, ODbL 1.0.
"""

import argparse
import json
import logging
import sys
from pathlib import Path

# Add repo root to sys.path so backend modules can be imported
REPO_ROOT = Path(__file__).resolve().parent.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from backend.app.database.session import get_db_sessionmaker  # noqa: E402
from backend.app.schemas.layer import ALLOWED_LAYER_TYPES  # noqa: E402
from backend.app.services.geospatial.layers import import_geojson_layer  # noqa: E402

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)
logger = logging.getLogger("nirvyx.import_layers")

DEFAULT_SOURCE = "© OpenStreetMap contributors"


def import_file(
    file_path: Path,
    layer_type: str,
    source: str = DEFAULT_SOURCE,
) -> int:
    """Read a GeoJSON file and import into database."""
    if not file_path.exists():
        logger.error(f"File not found: {file_path}")
        return 0

    if layer_type not in ALLOWED_LAYER_TYPES:
        logger.error(
            f"Invalid layer_type '{layer_type}'. Allowed types: {', '.join(ALLOWED_LAYER_TYPES)}"
        )
        return 0

    logger.info(f"Loading '{file_path}' as layer '{layer_type}'...")
    try:
        with open(file_path, "r", encoding="utf-8") as f:
            data = json.load(f)
    except Exception as exc:
        logger.error(f"Failed to read or parse JSON from '{file_path}': {exc}")
        return 0

    session_factory = get_db_sessionmaker()
    with session_factory() as db:
        count = import_geojson_layer(
            db=db,
            layer_type=layer_type,
            source=data.get("attribution") or source,
            geojson_data=data,
        )

    logger.info(f"Successfully imported/updated {count} features for '{layer_type}'.")
    return count


def import_directory(
    dir_path: Path,
    source: str = DEFAULT_SOURCE,
) -> int:
    """Scan directory for <layer_type>.geojson files and import each."""
    if not dir_path.exists():
        logger.error(f"Directory not found: {dir_path}")
        return 0

    total_imported = 0
    for layer_type in ALLOWED_LAYER_TYPES:
        file_path = dir_path / f"{layer_type}.geojson"
        if file_path.exists():
            count = import_file(file_path, layer_type, source)
            total_imported += count

    return total_imported


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Import reference GeoJSON layers into PostgreSQL/PostGIS database."
    )
    parser.add_argument(
        "--file",
        type=str,
        default=None,
        help="Path to single GeoJSON file to import",
    )
    parser.add_argument(
        "--layer",
        type=str,
        default=None,
        help="Layer type (roads, buildings, settlements, admin_boundaries, infrastructure)",
    )
    parser.add_argument(
        "--dir",
        type=str,
        default="data/raw/osm",
        help="Directory containing <layer_type>.geojson files to import in batch",
    )
    parser.add_argument(
        "--source",
        type=str,
        default=DEFAULT_SOURCE,
        help="Provenance source attribution (default: '© OpenStreetMap contributors')",
    )

    args = parser.parse_args()

    if args.file:
        if not args.layer:
            logger.error("--layer must be specified when importing a single --file.")
            sys.exit(1)
        import_file(Path(args.file), args.layer, args.source)
    else:
        import_directory(Path(args.dir), args.source)


if __name__ == "__main__":
    main()
