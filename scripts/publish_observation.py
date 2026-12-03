#!/usr/bin/env python3
"""Local CLI tool for importing, processing, reviewing, and publishing flood observations.

Replaces the removed HTTP Team/Admin area so all data mutations happen strictly
via local CLI access rather than over HTTP.

Usage:
    python scripts/publish_observation.py import \
        --file path/to/scene.tif \
        --source-name "Copernicus Sentinel-1 Bhopal" \
        --acquisition-time "2026-08-14T06:30:00Z" \
        --area-id bhopal

    python scripts/publish_observation.py list [--status pending_review|published|withdrawn|all]
    python scripts/publish_observation.py inspect --id <assessment-uuid>
    python scripts/publish_observation.py publish --id <assessment-uuid>
    python scripts/publish_observation.py withdraw --id <assessment-uuid>
"""

import argparse
import hashlib
import json
import logging
import shutil
import sys
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from geoalchemy2.elements import WKTElement
from shapely.geometry import shape as shapely_shape
from sqlalchemy.orm import Session

from backend.app.core.config import get_settings
from backend.app.core.logging import setup_logging
from backend.app.database.models import AssessmentModel, DatasetModel
from backend.app.database.session import get_db_sessionmaker
from backend.app.services.flood_service import load_flood_model, run_flood_prediction
from backend.app.services.geospatial.outputs import generate_assessment_outputs
from backend.app.services.input_validation import validate_flood_input

logger = logging.getLogger("nirvyx.scripts.publish_observation")


def _parse_iso_datetime(value: str) -> datetime:
    dt = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt


def _sha256_file(path: Path) -> str:
    hasher = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(64 * 1024), b""):
            hasher.update(chunk)
    return hasher.hexdigest()


def import_and_process(
    db: Session,
    file_path: Path,
    source_name: str,
    acquisition_time: datetime,
    area_id: Optional[str] = "bhopal",
    product_id: Optional[str] = None,
    orbit_direction: Optional[str] = None,
) -> AssessmentModel:
    """Validate, ingest, run flood inference, and persist an observation as pending_review."""
    if not file_path.exists():
        raise FileNotFoundError(f"Input file not found: {file_path}")

    settings = get_settings()
    uploads_dir = settings.storage_path / "uploads"
    uploads_dir.mkdir(parents=True, exist_ok=True)

    raster_input = validate_flood_input(file_path)
    load_flood_model()

    suffix = file_path.suffix.lower() if file_path.suffix else ".tif"
    dest_path = uploads_dir / f"flood_{uuid.uuid4().hex}{suffix}"
    shutil.copy2(file_path, dest_path)

    sha256_hex = _sha256_file(dest_path)
    file_size = dest_path.stat().st_size

    assessment_id = uuid.uuid4()
    dataset = DatasetModel(
        original_filename=file_path.name,
        stored_path=str(dest_path),
        sha256=sha256_hex,
        size_bytes=file_size,
        format=raster_input.format,
        band_count=raster_input.channels,
        width=raster_input.width,
        height=raster_input.height,
        crs=raster_input.crs,
        footprint=(
            WKTElement(shapely_shape(raster_input.footprint_geojson).wkt, srid=4326)
            if raster_input.footprint_geojson
            else None
        ),
    )
    db.add(dataset)
    db.flush()

    assessment = AssessmentModel(
        assessment_id=assessment_id,
        hazard_type="flood",
        source_name=source_name,
        acquisition_time=acquisition_time,
        status="processing",
        publication_status="pending_review",
        product_id=product_id,
        orbit_direction=orbit_direction,
        area_id=area_id,
        copernicus_credit=settings.COPERNICUS_DATA_CREDIT,
        is_georeferenced=raster_input.is_georeferenced,
        dataset_id=dataset.id,
    )
    db.add(assessment)
    db.commit()

    start_time = time.perf_counter()
    try:
        prediction, model_version, applied_threshold = run_flood_prediction(raster_input)
        artifacts = generate_assessment_outputs(
            assessment_id=str(assessment_id),
            hazard_type="flood",
            validated_input=raster_input,
            prediction=prediction,
            threshold=applied_threshold,
        )
        duration_ms = int((time.perf_counter() - start_time) * 1000)

        assessment.status = "completed"
        assessment.processing_duration_ms = duration_ms
        assessment.model_version = model_version
        assessment.result_path = artifacts.relative_result_path
        assessment.summary = artifacts.summary
        if artifacts.location_geojson:
            assessment.location = WKTElement(
                shapely_shape(artifacts.location_geojson).wkt, srid=4326
            )
        db.commit()
        db.refresh(assessment)
        return assessment
    except Exception as exc:
        duration_ms = int((time.perf_counter() - start_time) * 1000)
        assessment.status = "failed"
        assessment.processing_duration_ms = duration_ms
        assessment.error_code = "INFERENCE_FAILED"
        assessment.error_message = str(exc)
        db.commit()
        raise


def list_observations(db: Session, pub_status: str = "all") -> list[AssessmentModel]:
    """Query flood observations for CLI review."""
    query = db.query(AssessmentModel).filter(AssessmentModel.hazard_type == "flood")
    if pub_status != "all":
        query = query.filter(AssessmentModel.publication_status == pub_status)
    return query.order_by(AssessmentModel.created_at.desc()).all()


def set_publication_status(
    db: Session,
    assessment_id: uuid.UUID,
    target_status: str,
) -> AssessmentModel:
    """Transition an observation to 'published' or 'withdrawn'."""
    row = db.query(AssessmentModel).filter(AssessmentModel.assessment_id == assessment_id).first()
    if not row:
        raise ValueError(f"Assessment '{assessment_id}' not found.")

    if target_status == "published" and row.status != "completed":
        raise ValueError(
            f"Cannot publish assessment '{assessment_id}' because status is '{row.status}'."
        )

    row.publication_status = target_status
    if target_status == "published":
        row.published_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(row)
    return row


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Local CLI for importing, processing, reviewing, and publishing flood scenes."
    )
    sub = parser.add_subparsers(dest="command", required=True)

    p_import = sub.add_parser("import", help="Import and process a 2-band Sentinel-1 GeoTIFF.")
    p_import.add_argument("--file", required=True, type=Path, help="Path to 2-band GeoTIFF.")
    p_import.add_argument("--source-name", required=True, help="Human-readable scene label.")
    p_import.add_argument(
        "--acquisition-time",
        required=True,
        help="ISO-8601 acquisition timestamp (e.g. 2026-08-14T06:30:00Z).",
    )
    p_import.add_argument(
        "--area-id", default="bhopal", help="Monitored area ID (default: bhopal)."
    )
    p_import.add_argument("--product-id", default=None, help="Optional Sentinel-1 product ID.")
    p_import.add_argument(
        "--orbit-direction",
        default=None,
        choices=["ASCENDING", "DESCENDING"],
        help="Optional satellite orbit pass direction.",
    )

    p_list = sub.add_parser("list", help="List flood observations for review.")
    p_list.add_argument(
        "--status",
        default="all",
        choices=["pending_review", "published", "withdrawn", "all"],
        help="Filter by publication status.",
    )

    p_inspect = sub.add_parser("inspect", help="Show full summary JSON for one observation.")
    p_inspect.add_argument("--id", required=True, help="Assessment UUID.")

    p_publish = sub.add_parser("publish", help="Publish a completed observation to the public UI.")
    p_publish.add_argument("--id", required=True, help="Assessment UUID.")

    p_withdraw = sub.add_parser("withdraw", help="Withdraw an observation from public view.")
    p_withdraw.add_argument("--id", required=True, help="Assessment UUID.")

    args = parser.parse_args()
    settings = get_settings()
    setup_logging(settings.LOG_LEVEL)

    if not settings.DATABASE_URL:
        logger.error("DATABASE_URL is not configured.")
        return 1

    session_factory = get_db_sessionmaker(settings.DATABASE_URL)
    db = session_factory()
    try:
        if args.command == "import":
            acq = _parse_iso_datetime(args.acquisition_time)
            row = import_and_process(
                db=db,
                file_path=args.file,
                source_name=args.source_name,
                acquisition_time=acq,
                area_id=args.area_id,
                product_id=args.product_id,
                orbit_direction=args.orbit_direction,
            )
            print(
                json.dumps(
                    {
                        "assessment_id": str(row.assessment_id),
                        "status": row.status,
                        "publication_status": row.publication_status,
                        "area_id": row.area_id,
                        "summary": row.summary,
                    },
                    indent=2,
                )
            )
            return 0

        if args.command == "list":
            rows = list_observations(db=db, pub_status=args.status)
            payload = [
                {
                    "assessment_id": str(r.assessment_id),
                    "source_name": r.source_name,
                    "area_id": r.area_id,
                    "acquisition_time": (
                        r.acquisition_time.isoformat() if r.acquisition_time else None
                    ),
                    "status": r.status,
                    "publication_status": r.publication_status,
                    "inundated_water_area_m2": (r.summary or {}).get("inundated_water_area_m2"),
                }
                for r in rows
            ]
            print(json.dumps(payload, indent=2))
            return 0

        if args.command == "inspect":
            aid = uuid.UUID(args.id)
            row = db.query(AssessmentModel).filter(AssessmentModel.assessment_id == aid).first()
            if not row:
                logger.error("Assessment '%s' not found.", aid)
                return 1
            print(
                json.dumps(
                    {
                        "assessment_id": str(row.assessment_id),
                        "hazard_type": row.hazard_type,
                        "source_name": row.source_name,
                        "area_id": row.area_id,
                        "acquisition_time": (
                            row.acquisition_time.isoformat() if row.acquisition_time else None
                        ),
                        "status": row.status,
                        "publication_status": row.publication_status,
                        "published_at": row.published_at.isoformat() if row.published_at else None,
                        "model_version": row.model_version,
                        "result_path": row.result_path,
                        "summary": row.summary,
                    },
                    indent=2,
                )
            )
            return 0

        if args.command == "publish":
            row = set_publication_status(db, uuid.UUID(args.id), "published")
            print(
                f"Published assessment {row.assessment_id} ({row.source_name}) "
                f"at {row.published_at.isoformat() if row.published_at else ''}."
            )
            return 0

        if args.command == "withdraw":
            row = set_publication_status(db, uuid.UUID(args.id), "withdrawn")
            print(f"Withdrew assessment {row.assessment_id} ({row.source_name}).")
            return 0

        return 1
    except Exception as exc:
        logger.error("Operation failed: %s", exc)
        return 1
    finally:
        db.close()


if __name__ == "__main__":
    sys.exit(main())
