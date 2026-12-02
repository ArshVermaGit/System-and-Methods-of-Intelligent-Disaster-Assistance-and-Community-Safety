"""Copernicus Data Space Ecosystem (CDSE) Sentinel-1 fetch and processing service.

Integrates Sentinel-1 IW GRD dual-polarisation (VV+VH) satellite data via the
Copernicus Sentinel Hub Process and Catalog APIs.

Key Specifications:
- Terrain Correction / Orthorectification: Mandatory (`orthorectify: True`, `COPERNICUS_30` DEM)
- Backscatter Coefficient: Sigma0 Ellipsoid (`backCoeff: 'SIGMA0_ELLIPSOID'`)
- Linear to dB Conversion: 10 * log10(power)
- Output Resolution: 10m ground resolution in local UTM CRS matching Sen1Floods11
- Attribution: Contains modified Copernicus Sentinel data [2026] processed by NIRVYX
- Duplicate Prevention: Scene product IDs are checked against existing database records
- Review Workflow: All new fetched assessments start in 'pending_review'
"""

import logging
import math
import time
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pyproj
import rasterio
import requests
from rasterio.io import MemoryFile
from rasterio.merge import merge as rasterio_merge
from sqlalchemy.orm import Session

from backend.app.core.areas import MonitoredArea, get_monitored_areas
from backend.app.core.config import get_settings
from backend.app.core.errors import AppError, ModelUnavailableError
from backend.app.database.models import (
    AssessmentEventModel,
    AssessmentModel,
    DatasetModel,
)
from backend.app.services.flood_service import load_flood_model, run_flood_prediction
from backend.app.services.geospatial.outputs import generate_assessment_outputs
from backend.app.services.input_validation import validate_flood_input

logger = logging.getLogger("nirvyx.satellite.copernicus")

COPERNICUS_CREDIT = "Contains modified Copernicus Sentinel data [2026] processed by NIRVYX"

# Sentinel Hub evalscript returning VV and VH in linear power (Float32)
S1_EVALSCRIPT = """//VERSION=3
function setup() {
  return {
    input: ["VV", "VH", "dataMask"],
    output: { bands: 2, sampleType: "FLOAT32" }
  };
}

function evaluatePixel(samples) {
  if (samples.dataMask === 0) {
    return [NaN, NaN];
  }
  return [samples.VV, samples.VH];
}
"""


@dataclass
class Sentinel1SceneInfo:
    """Metadata describing a candidate Sentinel-1 scene from the catalog."""

    product_id: str
    acquisition_time: datetime
    orbit_direction: str
    bbox: Tuple[float, float, float, float]
    instrument_mode: str = "IW"
    polarizations: Tuple[str, str] = ("VV", "VH")


class CopernicusAuthClient:
    """OAuth2 client for Copernicus Data Space authentication."""

    def __init__(self):
        self._token: Optional[str] = None
        self._expires_at: float = 0.0

    def get_access_token(self) -> str:
        """Fetch or return cached access token from CDSE identity service."""
        settings = get_settings()
        client_id = settings.COPERNICUS_CLIENT_ID
        client_secret = settings.COPERNICUS_CLIENT_SECRET

        if not client_id or not client_secret:
            raise ModelUnavailableError(
                "Copernicus Data Space credentials "
                "(COPERNICUS_CLIENT_ID / COPERNICUS_CLIENT_SECRET) are not configured. "
                "Satellite automated fetching is unavailable until credentials are provided.",
                details={"service": "copernicus_data_space"},
            )

        now = time.time()
        if self._token and now < (self._expires_at - 60):
            return self._token

        try:
            resp = requests.post(
                settings.COPERNICUS_TOKEN_URL,
                data={
                    "grant_type": "client_credentials",
                    "client_id": client_id,
                    "client_secret": client_secret,
                },
                headers={"Content-Type": "application/x-www-form-urlencoded"},
                timeout=15,
            )
            if resp.status_code == 429:
                raise AppError(
                    code="COPERNICUS_QUOTA_EXCEEDED",
                    message="Copernicus Data Space token endpoint rate limit exceeded.",
                    status_code=429,
                    details={"retry_after": resp.headers.get("Retry-After")},
                )
            if resp.status_code != 200:
                raise AppError(
                    code="COPERNICUS_AUTH_FAILED",
                    message=f"Copernicus authentication failed ({resp.status_code}): {resp.text}",
                    status_code=502,
                )

            token_data = resp.json()
            self._token = token_data["access_token"]
            expires_in = token_data.get("expires_in", 300)
            self._expires_at = now + expires_in
            return self._token
        except requests.RequestException as exc:
            raise AppError(
                code="COPERNICUS_UNREACHABLE",
                message=f"Failed to connect to Copernicus token endpoint: {exc}",
                status_code=502,
            ) from exc


# Global authentication client instance
_auth_client = CopernicusAuthClient()


def convert_linear_power_to_db(linear_array: np.ndarray) -> np.ndarray:
    """Convert Sentinel-1 linear backscatter power to decibels (dB) via 10*log10.

    Matches Google Earth Engine S1_GRD processing pipeline used for Sen1Floods11.
    Values <= 0 or non-finite are converted to NaN.
    """
    db_array = np.full_like(linear_array, fill_value=np.nan, dtype=np.float32)
    valid_mask = np.isfinite(linear_array) & (linear_array > 0.0)

    # 10 * log10(power)
    db_array[valid_mask] = 10.0 * np.log10(linear_array[valid_mask])
    return db_array


def estimate_utm_epsg(bbox_wgs84: Tuple[float, float, float, float]) -> int:
    """Determine the UTM EPSG code from a WGS84 bounding box (west, south, east, north)."""
    west, south, east, north = bbox_wgs84
    center_lon = (west + east) / 2.0
    center_lat = (south + north) / 2.0
    zone = int(math.floor((center_lon + 180.0) / 6.0) + 1)
    return (32600 if center_lat >= 0.0 else 32700) + zone


def project_bbox_to_utm(
    bbox_wgs84: Tuple[float, float, float, float],
    utm_epsg: Optional[int] = None,
) -> Tuple[Tuple[float, float, float, float], int]:
    """Project a WGS84 bbox into metric UTM coordinates, snapped to a 10m grid."""
    epsg = utm_epsg or estimate_utm_epsg(bbox_wgs84)
    transformer = pyproj.Transformer.from_crs(
        "EPSG:4326",
        f"EPSG:{epsg}",
        always_xy=True,
    )
    west, south, east, north = bbox_wgs84
    xs, ys = transformer.transform([west, east, west, east], [south, south, north, north])
    minx = math.floor(min(xs) / 10.0) * 10.0
    miny = math.floor(min(ys) / 10.0) * 10.0
    maxx = math.ceil(max(xs) / 10.0) * 10.0
    maxy = math.ceil(max(ys) / 10.0) * 10.0
    return (minx, miny, maxx, maxy), epsg


def split_utm_bbox_into_tiles(
    utm_bbox: Tuple[float, float, float, float],
    resolution_m: float = 10.0,
    max_dim_px: int = 2400,
) -> List[Tuple[float, float, float, float]]:
    """Split a metric UTM bbox into sub-tiles respecting Sentinel Hub's 2500px limit."""
    minx, miny, maxx, maxy = utm_bbox
    max_span_m = max_dim_px * resolution_m
    tiles: List[Tuple[float, float, float, float]] = []

    x = minx
    while x < maxx:
        x_end = min(x + max_span_m, maxx)
        y = miny
        while y < maxy:
            y_end = min(y + max_span_m, maxy)
            tiles.append((x, y, x_end, y_end))
            y = y_end
        x = x_end
    return tiles


def build_process_payload(
    utm_bbox: Tuple[float, float, float, float],
    utm_epsg: int,
    acquisition_time: datetime,
    resolution_m: int = 10,
) -> Dict[str, Any]:
    """Build a Copernicus Sentinel Hub Process API payload for orthorectified 10m S1 GRD."""
    # Narrow window (+/- 2 hours) targets the exact overpass without mixing dates
    window_start = (acquisition_time - timedelta(hours=2)).strftime("%Y-%m-%dT%H:%M:%SZ")
    window_end = (acquisition_time + timedelta(hours=2)).strftime("%Y-%m-%dT%H:%M:%SZ")

    return {
        "input": {
            "bounds": {
                "bbox": list(utm_bbox),
                "properties": {
                    "crs": f"http://www.opengis.net/def/crs/EPSG/0/{utm_epsg}",
                },
            },
            "data": [
                {
                    "type": "sentinel-1-grd",
                    "dataFilter": {
                        "timeRange": {
                            "from": window_start,
                            "to": window_end,
                        },
                        "acquisitionMode": "IW",
                        "polarization": "DV",
                        "resolution": "HIGH",
                    },
                    "processing": {
                        "orthorectify": True,
                        "backCoeff": "SIGMA0_ELLIPSOID",
                        "demInstance": "COPERNICUS_30",
                    },
                }
            ],
        },
        "output": {
            "resx": resolution_m,
            "resy": resolution_m,
            "responses": [{"identifier": "default", "format": {"type": "image/tiff"}}],
        },
        "evalscript": S1_EVALSCRIPT,
    }


def search_sentinel1_scenes(
    area: MonitoredArea,
    start_time: datetime,
    end_time: datetime,
    max_results: int = 5,
) -> List[Sentinel1SceneInfo]:
    """Search Copernicus Catalog API for available Sentinel-1 IW GRD scenes over an area."""
    settings = get_settings()
    token = _auth_client.get_access_token()

    west, south, east, north = area.bbox
    start_iso = start_time.strftime("%Y-%m-%dT%H:%M:%SZ")
    end_iso = end_time.strftime("%Y-%m-%dT%H:%M:%SZ")

    payload = {
        "collections": ["sentinel-1-grd"],
        "bbox": [west, south, east, north],
        "datetime": f"{start_iso}/{end_iso}",
        "limit": max_results,
        "query": {
            "sar:instrument_mode": {"eq": "IW"},
            "sar:polarizations": {"contains": "VH"},
        },
    }

    try:
        resp = requests.post(
            settings.COPERNICUS_SH_CATALOG_URL,
            json=payload,
            headers={
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json",
            },
            timeout=20,
        )
        if resp.status_code == 429:
            logger.warning("Copernicus Catalog quota/rate limit exceeded (HTTP 429).")
            raise AppError(
                code="COPERNICUS_QUOTA_EXCEEDED",
                message="Copernicus Catalog API quota exceeded. Stopping satellite polling.",
                status_code=429,
                details={"retry_after": resp.headers.get("Retry-After")},
            )
        if resp.status_code != 200:
            logger.error("Catalog search error (%s): %s", resp.status_code, resp.text)
            return []

        data = resp.json()
        features = data.get("features", [])
        scenes: List[Sentinel1SceneInfo] = []

        for feat in features:
            props = feat.get("properties", {})
            acq_str = props.get("datetime")
            if not acq_str:
                continue

            try:
                acq_dt = datetime.fromisoformat(acq_str.replace("Z", "+00:00"))
            except ValueError:
                continue

            orbit_dir = props.get(
                "sat:orbit_state", props.get("orbitDirection", "DESCENDING")
            ).upper()
            bbox_feat = tuple(feat.get("bbox", area.bbox))

            scenes.append(
                Sentinel1SceneInfo(
                    product_id=feat["id"],
                    acquisition_time=acq_dt,
                    orbit_direction=orbit_dir,
                    bbox=bbox_feat,  # type: ignore
                )
            )

        return scenes
    except AppError:
        raise
    except Exception as exc:
        logger.warning("Error querying Copernicus catalog: %s", exc)
        return []


def is_scene_already_processed(db: Session, product_id: str) -> bool:
    """Check if a satellite scene has already been assessed (skip duplicates)."""
    existing = (
        db.query(AssessmentModel)
        .filter(
            AssessmentModel.product_id == product_id,
            AssessmentModel.status.in_(["completed", "processing"]),
        )
        .first()
    )
    return existing is not None


def _download_calibrated_geotiff(
    scene: Sentinel1SceneInfo,
    area: MonitoredArea,
    dest_path: Any,
) -> Tuple[int, int, Any]:
    """Download orthorectified Sentinel-1 linear power tiles, mosaic, and save as dB GeoTIFF."""
    settings = get_settings()
    token = _auth_client.get_access_token()

    utm_bbox, utm_epsg = project_bbox_to_utm(area.bbox)
    tiles = split_utm_bbox_into_tiles(utm_bbox, resolution_m=10.0, max_dim_px=2400)

    memfiles: List[MemoryFile] = []
    datasets: List[Any] = []
    try:
        for tile_bbox in tiles:
            payload = build_process_payload(
                utm_bbox=tile_bbox,
                utm_epsg=utm_epsg,
                acquisition_time=scene.acquisition_time,
                resolution_m=10,
            )
            resp = requests.post(
                settings.COPERNICUS_SH_PROCESS_URL,
                json=payload,
                headers={
                    "Authorization": f"Bearer {token}",
                    "Accept": "image/tiff",
                },
                timeout=90,
            )
            if resp.status_code == 429:
                logger.warning(
                    "Copernicus Process API quota exceeded while downloading '%s'.",
                    scene.product_id,
                )
                raise AppError(
                    code="COPERNICUS_QUOTA_EXCEEDED",
                    message="Copernicus Process API quota exceeded.",
                    status_code=429,
                    details={"retry_after": resp.headers.get("Retry-After")},
                )
            if resp.status_code != 200:
                logger.error(
                    "Sentinel Hub Process API error (%s) for scene '%s': %s",
                    resp.status_code,
                    scene.product_id,
                    resp.text,
                )
                raise AppError(
                    code="COPERNICUS_FETCH_FAILED",
                    message=(
                        f"Sentinel Hub Process API returned error ({resp.status_code}): {resp.text}"
                    ),
                    status_code=502,
                )

            mf = MemoryFile(resp.content)
            memfiles.append(mf)
            datasets.append(mf.open())

        if len(datasets) == 1:
            raw_linear = datasets[0].read().astype(np.float32)
            out_crs = datasets[0].crs
            out_transform = datasets[0].transform
        else:
            mosaic, out_transform = rasterio_merge(datasets)
            raw_linear = mosaic.astype(np.float32)
            out_crs = datasets[0].crs

        height, width = raw_linear.shape[1], raw_linear.shape[2]
        calibrated_db = convert_linear_power_to_db(raw_linear)

        with rasterio.open(
            dest_path,
            "w",
            driver="GTiff",
            height=height,
            width=width,
            count=2,
            dtype=rasterio.float32,
            crs=out_crs,
            transform=out_transform,
            nodata=np.nan,
        ) as dst:
            dst.write(calibrated_db[0], 1)
            dst.write(calibrated_db[1], 2)
            dst.descriptions = ("VV", "VH")

        return height, width, out_crs
    finally:
        for ds in datasets:
            try:
                ds.close()
            except Exception:
                pass
        for mf in memfiles:
            try:
                mf.close()
            except Exception:
                pass


def fetch_and_assess_scene(
    scene: Sentinel1SceneInfo,
    area: MonitoredArea,
    db: Session,
) -> Optional[AssessmentModel]:
    """Fetch orthorectified Sentinel-1 scene, convert to dB, and execute assessment.

    Follows CONTRACTS.md request order:
    1. Check for duplicates.
    2. Request orthorectified 10m SIGMA0_ELLIPSOID data from Sentinel Hub.
    3. Convert linear power to dB (10*log10).
    4. Save as calibrated GeoTIFF and validate input.
    5. Run prediction and save outputs.
    6. Record assessment with publication_status="pending_review".
    """
    settings = get_settings()

    if is_scene_already_processed(db, scene.product_id):
        logger.info(
            "Skipping duplicate scene '%s': already processed for area '%s'.",
            scene.product_id,
            area.name,
        )
        return None

    # Verify model is ready before fetching imagery
    load_flood_model()

    uploads_dir = settings.storage_path / "uploads"
    uploads_dir.mkdir(parents=True, exist_ok=True)
    saved_filename = f"sentinel1_{scene.product_id}_{uuid.uuid4().hex[:8]}.tif"
    saved_path = uploads_dir / saved_filename

    try:
        height, width, _ = _download_calibrated_geotiff(scene, area, saved_path)

        raster_input = validate_flood_input(saved_path)
        prediction_result, model_version, applied_threshold = run_flood_prediction(raster_input)

        assessment_id = uuid.uuid4()
        dataset = DatasetModel(
            original_filename=saved_filename,
            stored_path=str(saved_path),
            sha256="cdse_" + scene.product_id,
            size_bytes=saved_path.stat().st_size,
            format="GeoTIFF",
            band_count=2,
            width=width,
            height=height,
            crs=raster_input.crs,
        )
        db.add(dataset)
        db.flush()

        processing_settings = {
            "orthorectified": True,
            "dem_instance": "COPERNICUS_30",
            "back_coeff": "SIGMA0_ELLIPSOID",
            "resolution_mode": "HIGH",
            "calibration": "10*log10(power)",
            "ground_resolution_m": 10,
            "speckle_filter": None,
        }

        assessment = AssessmentModel(
            assessment_id=assessment_id,
            hazard_type="flood",
            source_name=f"Copernicus Sentinel-1 ({area.name})",
            acquisition_time=scene.acquisition_time,
            status="processing",
            publication_status="pending_review",
            product_id=scene.product_id,
            orbit_direction=scene.orbit_direction,
            processing_settings=processing_settings,
            area_id=area.area_id,
            copernicus_credit=COPERNICUS_CREDIT,
            is_georeferenced=True,
            dataset_id=dataset.id,
        )
        db.add(assessment)
        db.flush()

        artifacts = generate_assessment_outputs(
            assessment_id=str(assessment_id),
            hazard_type="flood",
            validated_input=raster_input,
            prediction=prediction_result,
            threshold=applied_threshold,
        )

        assessment.status = "completed"
        assessment.model_version = model_version
        assessment.result_path = artifacts.relative_result_path
        assessment.summary = artifacts.summary

        event = AssessmentEventModel(
            assessment_id=assessment_id,
            status="completed",
            message="Sentinel-1 scene successfully fetched and processed (pending review).",
        )
        db.add(event)
        db.commit()
        db.refresh(assessment)

        logger.info(
            "Successfully processed Sentinel-1 scene '%s' for area '%s' "
            "(Assessment ID: %s, Status: pending_review).",
            scene.product_id,
            area.name,
            assessment_id,
        )
        return assessment
    except Exception:
        logger.error(
            "Failed to process Sentinel-1 scene '%s' for area '%s'.",
            scene.product_id,
            area.name,
            exc_info=True,
        )
        db.rollback()
        saved_path.unlink(missing_ok=True)
        raise


def run_satellite_fetch_job(
    db: Session,
    days_back: int = 7,
    max_scenes_per_area: int = 2,
    require_automation_flag: bool = True,
) -> Dict[str, Any]:
    """Server-side job that polls Copernicus Sentinel Hub for each enabled monitoring area.

    Respects SATELLITE_AUTOMATION_ENABLED / COPERNICUS_BACKSCATTER_VERIFIED flags, skips
    duplicate scenes, logs errors, stops immediately on HTTP 429 quota limits, and never
    reuses an old assessment as a new result.
    """
    settings = get_settings()
    if require_automation_flag and not (
        settings.SATELLITE_AUTOMATION_ENABLED and settings.COPERNICUS_BACKSCATTER_VERIFIED
    ):
        msg = (
            "Automated Sentinel-1 ingestion is disabled until same-scene backscatter parity "
            "between Copernicus Sentinel Hub and GEE S1_GRD is verified "
            "(COPERNICUS_BACKSCATTER_VERIFIED=True and SATELLITE_AUTOMATION_ENABLED=True)."
        )
        logger.info(msg)
        return {
            "status": "disabled",
            "reason": msg,
            "areas": [],
            "total_processed": 0,
            "total_skipped": 0,
            "errors": [],
        }

    end_time = datetime.now(timezone.utc)
    start_time = end_time - timedelta(days=days_back)

    area_reports: List[Dict[str, Any]] = []
    total_processed = 0
    total_skipped = 0
    errors: List[str] = []
    quota_halted = False

    for area in get_monitored_areas().values():
        if not area.enabled or quota_halted:
            continue

        area_entry: Dict[str, Any] = {
            "area_id": area.area_id,
            "area_name": area.name,
            "scenes_found": 0,
            "processed": [],
            "skipped": [],
        }
        try:
            scenes = search_sentinel1_scenes(
                area=area,
                start_time=start_time,
                end_time=end_time,
                max_results=max_scenes_per_area,
            )
            area_entry["scenes_found"] = len(scenes)

            for scene in scenes:
                if is_scene_already_processed(db, scene.product_id):
                    area_entry["skipped"].append(scene.product_id)
                    total_skipped += 1
                    continue
                try:
                    assessment = fetch_and_assess_scene(scene=scene, area=area, db=db)
                    if assessment:
                        area_entry["processed"].append(str(assessment.assessment_id))
                        total_processed += 1
                except AppError as exc:
                    if exc.code == "COPERNICUS_QUOTA_EXCEEDED":
                        quota_halted = True
                        errors.append(f"{area.area_id}/{scene.product_id}: {exc.message}")
                        break
                    errors.append(f"{area.area_id}/{scene.product_id}: {exc.message}")
                except Exception as exc:
                    errors.append(f"{area.area_id}/{scene.product_id}: {str(exc)}")
        except AppError as exc:
            if exc.code == "COPERNICUS_QUOTA_EXCEEDED":
                quota_halted = True
            errors.append(f"{area.area_id}: {exc.message}")
        except Exception as exc:
            errors.append(f"{area.area_id}: {str(exc)}")

        area_reports.append(area_entry)

    return {
        "status": "quota_halted" if quota_halted else "completed",
        "areas": area_reports,
        "total_processed": total_processed,
        "total_skipped": total_skipped,
        "errors": errors,
    }
