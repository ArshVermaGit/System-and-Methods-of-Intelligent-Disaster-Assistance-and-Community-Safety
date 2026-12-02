"""Prediction route handlers for flood and landslide hazard pipelines."""

import logging
import time
import uuid
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, UploadFile, status
from geoalchemy2.elements import WKTElement
from shapely.geometry import shape as shapely_shape
from sqlalchemy.orm import Session

from backend.app.core.auth import verify_team_member
from backend.app.core.config import get_settings
from backend.app.core.errors import (
    InferenceFailedError,
    InvalidInputError,
)
from backend.app.database.models import (
    AssessmentEventModel,
    AssessmentModel,
    DatasetModel,
)
from backend.app.database.repository import get_assessment
from backend.app.database.session import get_db
from backend.app.schemas.assessment import AssessmentResponse
from backend.app.services.flood_service import (
    load_flood_model,
    run_flood_prediction,
)
from backend.app.services.geospatial.outputs import generate_assessment_outputs
from backend.app.services.input_validation import (
    validate_flood_input,
    validate_landslide_input,
)
from backend.app.services.landslide_service import (
    load_landslide_model,
    run_landslide_prediction,
)
from backend.app.services.storage import save_uploaded_file_sync

logger = logging.getLogger("nirvyx.predict")
router = APIRouter(prefix="/api", tags=["Prediction"])


@router.post(
    "/flood/predict",
    response_model=AssessmentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Predict Flood Hazard",
)
def predict_flood(
    file: UploadFile = File(..., description="2-band GeoTIFF (VV, VH)"),
    source_name: str = Form(..., description="Identifying name of the source raster"),
    acquisition_time: Optional[datetime] = Form(
        None,
        description="Raster acquisition timestamp (required for manual upload)",
    ),
    product_id: Optional[str] = Form(None, description="Optional Sentinel-1 product ID"),
    orbit_direction: Optional[str] = Form(None, description="ASCENDING or DESCENDING"),
    area_id: Optional[str] = Form("bhopal", description="Configured monitoring area ID"),
    team_member: str = Depends(verify_team_member),
    db: Session = Depends(get_db),
):
    """Execute flood segmentation following CONTRACTS.md request order:

    validate input -> check model -> check database -> create processing row ->
    run inference -> mark completed or failed.
    """
    settings = get_settings()

    # 1. Validate input and check model availability
    saved_path, sha256_hex, file_size = save_uploaded_file_sync(file, prefix="flood_")
    try:
        raster_input = validate_flood_input(saved_path)
        load_flood_model()
    except Exception:
        saved_path.unlink(missing_ok=True)
        raise

    if acquisition_time is None:
        saved_path.unlink(missing_ok=True)
        raise InvalidInputError(
            message="acquisition_time is required for manual flood assessments.",
            details={"required_format": "ISO 8601 (e.g. 2026-05-15T10:30:00Z)"},
        )

    # 3. Create dataset & initial processing row in database
    assessment_id = uuid.uuid4()
    dataset = DatasetModel(
        original_filename=file.filename or "unknown.tif",
        stored_path=str(saved_path),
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

    event_init = AssessmentEventModel(
        assessment_id=assessment_id,
        status="processing",
        message="Flood assessment initialized.",
    )
    db.add(event_init)
    db.commit()

    # 4. Run inference and generate outputs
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

        # Update assessment as completed
        assessment.status = "completed"
        assessment.processing_duration_ms = duration_ms
        assessment.model_version = model_version
        assessment.result_path = artifacts.relative_result_path
        assessment.summary = artifacts.summary
        if artifacts.location_geojson:
            assessment.location = WKTElement(
                shapely_shape(artifacts.location_geojson).wkt, srid=4326
            )

        event_done = AssessmentEventModel(
            assessment_id=assessment_id,
            status="completed",
            message="Flood inference and GIS outputs completed successfully.",
        )
        db.add(event_done)
        db.commit()

    except Exception as exc:
        logger.exception("Flood assessment %s failed: %s", assessment_id, exc)
        duration_ms = int((time.perf_counter() - start_time) * 1000)
        assessment.status = "failed"
        assessment.processing_duration_ms = duration_ms
        assessment.error_code = "INFERENCE_FAILED"
        assessment.error_message = str(exc)

        event_fail = AssessmentEventModel(
            assessment_id=assessment_id,
            status="failed",
            message=str(exc),
        )
        db.add(event_fail)
        db.commit()
        if isinstance(exc, InferenceFailedError):
            raise
        raise InferenceFailedError("Hazard assessment failed during model execution.") from exc

    return get_assessment(db, assessment_id)


@router.post(
    "/landslide/predict",
    response_model=AssessmentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Predict Landslide Hazard",
)
def predict_landslide(
    file: UploadFile = File(..., description="14-band GeoTIFF or HDF5 patch"),
    source_name: str = Form(..., description="Identifying name of the source raster"),
    acquisition_time: Optional[datetime] = Form(None, description="Raster acquisition timestamp"),
    team_member: str = Depends(verify_team_member),
    db: Session = Depends(get_db),
):
    """Execute landslide segmentation following CONTRACTS.md request order:

    validate input -> check model -> check database -> create processing row ->
    run inference -> mark completed or failed.
    """
    # 1. Validate input and check model availability
    saved_path, sha256_hex, file_size = save_uploaded_file_sync(file, prefix="landslide_")
    try:
        raster_input = validate_landslide_input(saved_path)
        load_landslide_model()
    except Exception:
        saved_path.unlink(missing_ok=True)
        raise

    # 3. Create dataset & initial processing row in database
    assessment_id = uuid.uuid4()
    dataset = DatasetModel(
        original_filename=file.filename or "unknown.tif",
        stored_path=str(saved_path),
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
        hazard_type="landslide",
        source_name=source_name,
        acquisition_time=acquisition_time,
        status="processing",
        is_georeferenced=raster_input.is_georeferenced,
        dataset_id=dataset.id,
    )
    db.add(assessment)

    event_init = AssessmentEventModel(
        assessment_id=assessment_id,
        status="processing",
        message="Landslide assessment initialized.",
    )
    db.add(event_init)
    db.commit()

    # 4. Run inference and generate outputs
    start_time = time.perf_counter()
    try:
        prediction, model_version = run_landslide_prediction(raster_input)
        artifacts = generate_assessment_outputs(
            assessment_id=str(assessment_id),
            hazard_type="landslide",
            validated_input=raster_input,
            prediction=prediction,
        )
        duration_ms = int((time.perf_counter() - start_time) * 1000)

        # Update assessment as completed
        assessment.status = "completed"
        assessment.processing_duration_ms = duration_ms
        assessment.model_version = model_version
        assessment.result_path = artifacts.relative_result_path
        assessment.summary = artifacts.summary
        if artifacts.location_geojson:
            assessment.location = WKTElement(
                shapely_shape(artifacts.location_geojson).wkt, srid=4326
            )

        event_done = AssessmentEventModel(
            assessment_id=assessment_id,
            status="completed",
            message="Landslide inference and GIS outputs completed successfully.",
        )
        db.add(event_done)
        db.commit()

    except Exception as exc:
        logger.exception("Landslide assessment %s failed: %s", assessment_id, exc)
        duration_ms = int((time.perf_counter() - start_time) * 1000)
        assessment.status = "failed"
        assessment.processing_duration_ms = duration_ms
        assessment.error_code = "INFERENCE_FAILED"
        assessment.error_message = str(exc)

        event_fail = AssessmentEventModel(
            assessment_id=assessment_id,
            status="failed",
            message=str(exc),
        )
        db.add(event_fail)
        db.commit()
        if isinstance(exc, InferenceFailedError):
            raise
        raise InferenceFailedError("Hazard assessment failed during model execution.") from exc

    return get_assessment(db, assessment_id)
