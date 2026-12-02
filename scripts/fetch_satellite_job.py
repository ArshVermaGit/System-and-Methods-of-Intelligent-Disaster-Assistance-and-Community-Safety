"""Server-side job runner for automated Copernicus Sentinel-1 flood assessment.

Iterates over each configured area in `backend.app.core.areas`, fetches new
Sentinel-1 IW GRD dual-polarisation (VV+VH) scenes, runs flood segmentation,
and persists new assessments as `pending_review`.

Usage:
    python scripts/fetch_satellite_job.py [--days-back 7] [--max-scenes 2] [--force]
"""

import argparse
import json
import logging
import sys

from backend.app.core.config import get_settings
from backend.app.core.logging import setup_logging
from backend.app.database.session import get_db_sessionmaker
from backend.app.services.satellite.copernicus import run_satellite_fetch_job


def main() -> int:
    parser = argparse.ArgumentParser(description="Run Copernicus Sentinel-1 ingestion job.")
    parser.add_argument("--days-back", type=int, default=7, help="Lookback window in days.")
    parser.add_argument(
        "--max-scenes",
        type=int,
        default=2,
        help="Maximum scenes to process per monitoring area.",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Run even if SATELLITE_AUTOMATION_ENABLED / verification flags are False.",
    )
    args = parser.parse_args()

    settings = get_settings()
    setup_logging(settings.LOG_LEVEL)
    logger = logging.getLogger("nirvyx.scripts.fetch_satellite_job")

    if not settings.DATABASE_URL:
        logger.error("DATABASE_URL is not configured.")
        return 1

    session_factory = get_db_sessionmaker(settings.DATABASE_URL)
    db = session_factory()
    try:
        report = run_satellite_fetch_job(
            db=db,
            days_back=args.days_back,
            max_scenes_per_area=args.max_scenes,
            require_automation_flag=not args.force,
        )
        print(json.dumps(report, indent=2))
        if report["status"] == "disabled":
            return 2
        if report["errors"]:
            return 1
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    sys.exit(main())
