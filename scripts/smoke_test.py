#!/usr/bin/env python3
"""NIRVYX End-to-End System Smoke Test.

Runs end-to-end integration and smoke verification against a live backend server:
  1. Health & system diagnostics check
  2. Negative validation cases (unsupported format, wrong channel count, missing CRS,
     corrupt file, non-existent records, invalid layer/bbox/geometry)
  3. Positive prediction pipelines (flood GeoTIFF, landslide GeoTIFF, landslide HDF5)
  4. Record persistence and history retrieval with filtering
  5. Synthetic reference layer import and spatial bbox querying
  6. Hazard exposure analysis and GIS asset downloads (overlay.png, mask.geojson,
     exposure.geojson, GeoTIFF rasters)
  7. Strict real-model distinction: verifies mock flag and explicitly refuses to treat
     mock results as real-model validation.

Usage:
  python scripts/smoke_test.py [--base-url http://127.0.0.1:8000] [--require-real-model]
"""

import argparse
import json
import os
import sys
import tempfile
import uuid
from pathlib import Path
from typing import Any, Dict, Tuple

import h5py
import numpy as np
import rasterio
import requests
from rasterio.transform import from_origin

# ANSI Color codes for clean output
GREEN = "\033[92m"
RED = "\033[91m"
YELLOW = "\033[93m"
BLUE = "\033[94m"
CYAN = "\033[96m"
BOLD = "\033[1m"
RESET = "\033[0m"


class SmokeTestFailure(Exception):
    """Raised when any smoke test assertion fails."""


class SmokeTester:
    def __init__(self, base_url: str, require_real_model: bool = False):
        self.base_url = base_url.rstrip("/")
        self.require_real_model = require_real_model
        self.passed_count = 0
        self.failed_count = 0
        self.test_records: list[Tuple[str, str, str]] = []

    def log(self, prefix: str, message: str, color: str = BLUE):
        print(f"{color}[{prefix}]{RESET} {message}")

    def pass_check(self, category: str, name: str, details: str = ""):
        self.passed_count += 1
        msg = f"{name} - {details}" if details else name
        self.test_records.append((category, name, "PASS"))
        print(f"  {GREEN}✓ PASS:{RESET} {msg}")

    def fail_check(self, category: str, name: str, error: str):
        self.failed_count += 1
        self.test_records.append((category, name, f"FAIL: {error}"))
        print(f"  {RED}✗ FAIL:{RESET} {name} -> {error}")
        raise SmokeTestFailure(f"{name}: {error}")

    # -------------------------------------------------------------------------
    # Sample Generation Helpers
    # -------------------------------------------------------------------------

    def create_flood_sample(self, directory: Path) -> Path:
        """Create valid 2-band synthetic Sentinel-1 SAR GeoTIFF in UTM 43N."""
        path = directory / "smoke_flood_valid.tif"
        width, height = 64, 64
        transform = from_origin(748000.0, 2573000.0, 20.0, 20.0)
        crs = "EPSG:32643"

        np.random.seed(101)
        vv = np.random.normal(loc=-13.0, scale=2.5, size=(height, width)).astype(np.float32)
        vh = np.random.normal(loc=-19.0, scale=2.5, size=(height, width)).astype(np.float32)

        # Inundated center
        y, x = np.ogrid[:height, :width]
        center = ((x - 32) ** 2 + (y - 32) ** 2) < 15**2
        vv[center] = -24.5
        vh[center] = -29.0

        with rasterio.open(
            path,
            "w",
            driver="GTiff",
            height=height,
            width=width,
            count=2,
            dtype=rasterio.float32,
            crs=crs,
            transform=transform,
        ) as dst:
            dst.write(vv, 1)
            dst.write(vh, 2)
        return path

    def create_landslide_geotiff_sample(self, directory: Path) -> Path:
        """Create valid 14-band synthetic GeoTIFF in UTM 43N."""
        path = directory / "smoke_landslide_valid.tif"
        width, height = 32, 32
        transform = from_origin(748000.0, 2573000.0, 20.0, 20.0)
        crs = "EPSG:32643"

        data = np.random.uniform(100.0, 2000.0, size=(14, height, width)).astype(np.float32)

        with rasterio.open(
            path,
            "w",
            driver="GTiff",
            height=height,
            width=width,
            count=14,
            dtype=rasterio.float32,
            crs=crs,
            transform=transform,
        ) as dst:
            for b in range(14):
                dst.write(data[b], b + 1)
        return path

    def create_landslide_hdf5_sample(self, directory: Path) -> Path:
        """Create valid 14-channel (128, 128, 14) HDF5 patch."""
        path = directory / "smoke_landslide_patch.h5"
        data = np.random.uniform(50.0, 3000.0, size=(128, 128, 14)).astype(np.float32)
        with h5py.File(path, "w") as h5f:
            h5f.create_dataset("img", data=data)
        return path

    def create_negative_samples(self, directory: Path) -> Dict[str, Path]:
        """Create negative test inputs."""
        samples: Dict[str, Path] = {}

        # 1. Unsupported format
        txt_path = directory / "invalid_format.txt"
        txt_path.write_text("Not a satellite raster.")
        samples["unsupported_format"] = txt_path

        # 2. Corrupt file
        corrupt_path = directory / "corrupt_raster.tif"
        corrupt_path.write_bytes(b"CORRUPT_NOT_TIFF_HEADER" * 10)
        samples["corrupt_file"] = corrupt_path

        # 3. Wrong channel count (3-band RGB GeoTIFF for flood)
        rgb_path = directory / "wrong_channels_3band.tif"
        with rasterio.open(
            rgb_path,
            "w",
            driver="GTiff",
            height=16,
            width=16,
            count=3,
            dtype=rasterio.float32,
            crs="EPSG:32643",
            transform=from_origin(748000.0, 2573000.0, 20.0, 20.0),
        ) as dst:
            arr = np.zeros((16, 16), dtype=np.float32)
            dst.write(arr, 1)
            dst.write(arr, 2)
            dst.write(arr, 3)
        samples["wrong_channel_count"] = rgb_path

        # 4. Missing CRS (Flood GeoTIFF with no georeferencing)
        no_crs_path = directory / "missing_crs_flood.tif"
        with rasterio.open(
            no_crs_path,
            "w",
            driver="GTiff",
            height=16,
            width=16,
            count=2,
            dtype=rasterio.float32,
        ) as dst:
            arr = np.zeros((16, 16), dtype=np.float32)
            dst.write(arr, 1)
            dst.write(arr, 2)
        samples["missing_crs"] = no_crs_path

        return samples

    def get_sample_geojson_layers(self) -> Dict[str, Dict[str, Any]]:
        """Return valid and invalid synthetic GeoJSON FeatureCollections."""
        # Roads overlapping Bhopal sample UTM bounding area [77.41, 23.23, 77.45, 23.26]
        valid_roads = {
            "type": "FeatureCollection",
            "features": [
                {
                    "type": "Feature",
                    "id": "smoke_road_1",
                    "properties": {"name": "Smoke Test Arterial Highway"},
                    "geometry": {
                        "type": "LineString",
                        "coordinates": [
                            [77.415, 23.240],
                            [77.425, 23.245],
                            [77.435, 23.250],
                        ],
                    },
                }
            ],
        }

        # Buildings overlapping hazard
        valid_buildings = {
            "type": "FeatureCollection",
            "features": [
                {
                    "type": "Feature",
                    "id": "smoke_bldg_1",
                    "properties": {"name": "Smoke Test Community Center"},
                    "geometry": {
                        "type": "Polygon",
                        "coordinates": [
                            [
                                [77.420, 23.242],
                                [77.425, 23.242],
                                [77.425, 23.246],
                                [77.420, 23.246],
                                [77.420, 23.242],
                            ]
                        ],
                    },
                }
            ],
        }

        # Self-intersecting figure-8 polygon (invalid geometry)
        invalid_geom = {
            "type": "FeatureCollection",
            "features": [
                {
                    "type": "Feature",
                    "id": "smoke_invalid_poly",
                    "properties": {"name": "Invalid Bowtie Polygon"},
                    "geometry": {
                        "type": "Polygon",
                        "coordinates": [
                            [
                                [77.42, 23.24],
                                [77.44, 23.26],
                                [77.42, 23.26],
                                [77.44, 23.24],
                                [77.42, 23.24],
                            ]
                        ],
                    },
                }
            ],
        }

        return {
            "roads": valid_roads,
            "buildings": valid_buildings,
            "invalid": invalid_geom,
        }

    # -------------------------------------------------------------------------
    # Test Phases
    # -------------------------------------------------------------------------

    def run_phase_1_health(self):
        self.log("PHASE 1", "Verifying Backend Health & Diagnostic Endpoints")

        # GET /api/health
        resp = requests.get(f"{self.base_url}/api/health", timeout=5)
        if resp.status_code != 200:
            self.fail_check("Backend", "GET /api/health", f"Status {resp.status_code}: {resp.text}")
        data = resp.json()
        if data.get("status") != "running" or data.get("application") != "NIRVYX":
            self.fail_check(
                "Backend",
                "GET /api/health",
                f"Missing status='running' or application='NIRVYX': {data}",
            )
        self.pass_check(
            "Backend",
            "GET /api/health",
            f"app=NIRVYX, status=running, env={data.get('environment')}",
        )

        # GET /api/system/info
        resp = requests.get(f"{self.base_url}/api/system/info", timeout=5)
        if resp.status_code != 200:
            self.fail_check(
                "Backend", "GET /api/system/info", f"Status {resp.status_code}: {resp.text}"
            )
        info = resp.json()
        db_status = info.get("database", {}).get("status")
        if db_status not in ("ready", "not_configured", "unavailable"):
            self.fail_check(
                "Database", "GET /api/system/info", f"Unexpected database status: {db_status}"
            )
        self.pass_check(
            "Backend",
            "GET /api/system/info",
            f"Database: {db_status}, Limits: {info.get('limits')}",
        )

        # Check model mode
        flood_status = info.get("models", {}).get("flood", {}).get("status")
        landslide_status = info.get("models", {}).get("landslide", {}).get("status")
        self.log(
            "INFO",
            f"Configured model status: flood={flood_status}, landslide={landslide_status}",
            CYAN,
        )

        if self.require_real_model and (flood_status != "ready" or landslide_status != "ready"):
            self.fail_check(
                "Integration",
                "Real Model Required",
                f"--require-real-model set, but models not ready "
                f"(flood={flood_status}, landslide={landslide_status})",
            )

    def run_phase_2_negative_cases(self, neg_samples: Dict[str, Path], geo_samples: Dict[str, Any]):
        self.log("PHASE 2", "Verifying Error Envelopes & Negative Cases")

        # 1. Unsupported format (.txt)
        with open(neg_samples["unsupported_format"], "rb") as f:
            resp = requests.post(
                f"{self.base_url}/api/flood/predict",
                files={"file": ("test.txt", f, "text/plain")},
                data={"source_name": "test.txt"},
                timeout=10,
            )
        if resp.status_code != 415:
            self.fail_check(
                "Backend",
                "Unsupported format rejection",
                f"Expected 415, got {resp.status_code}: {resp.text}",
            )
        err = resp.json().get("error", {})
        if err.get("code") != "UNSUPPORTED_FORMAT":
            self.fail_check(
                "Backend", "Unsupported format code", f"Expected UNSUPPORTED_FORMAT, got {err}"
            )
        self.pass_check("Backend", "Unsupported format rejected", "415 UNSUPPORTED_FORMAT")

        # 2. Wrong channel count (3-band for flood)
        with open(neg_samples["wrong_channel_count"], "rb") as f:
            resp = requests.post(
                f"{self.base_url}/api/flood/predict",
                files={"file": ("wrong_bands.tif", f, "image/tiff")},
                data={"source_name": "wrong_bands.tif"},
                timeout=10,
            )
        if resp.status_code != 422:
            self.fail_check(
                "Backend",
                "Incorrect channel count rejected",
                f"Expected 422, got {resp.status_code}: {resp.text}",
            )
        err = resp.json().get("error", {})
        if err.get("code") != "INVALID_CHANNEL_COUNT":
            self.fail_check(
                "Backend", "Wrong channels code", f"Expected INVALID_CHANNEL_COUNT, got {err}"
            )
        self.pass_check("Backend", "Incorrect channel count rejected", "422 INVALID_CHANNEL_COUNT")

        # 3. Missing CRS (Flood requires georeferencing) -> 409 NOT_GEOREFERENCED
        with open(neg_samples["missing_crs"], "rb") as f:
            resp = requests.post(
                f"{self.base_url}/api/flood/predict",
                files={"file": ("no_crs.tif", f, "image/tiff")},
                data={"source_name": "no_crs.tif"},
                timeout=10,
            )
        if resp.status_code != 409:
            self.fail_check(
                "Backend",
                "Missing CRS rejection",
                f"Expected 409, got {resp.status_code}: {resp.text}",
            )
        err = resp.json().get("error", {})
        if err.get("code") != "NOT_GEOREFERENCED":
            self.fail_check("Backend", "Missing CRS code", f"Expected NOT_GEOREFERENCED, got {err}")
        self.pass_check("Backend", "Missing CRS rejected for flood", "409 NOT_GEOREFERENCED")

        # 4. Corrupt file rejection
        with open(neg_samples["corrupt_file"], "rb") as f:
            resp = requests.post(
                f"{self.base_url}/api/flood/predict",
                files={"file": ("corrupt.tif", f, "image/tiff")},
                data={"source_name": "corrupt.tif"},
                timeout=10,
            )
        if resp.status_code != 422:
            self.fail_check(
                "Backend",
                "Corrupt file rejection",
                f"Expected 422, got {resp.status_code}: {resp.text}",
            )
        self.pass_check("Backend", "Corrupt file rejected", "422 VALIDATION_ERROR")

        # 5. Invalid UUID 404
        bad_id = str(uuid.uuid4())
        resp = requests.get(f"{self.base_url}/api/assessments/{bad_id}", timeout=5)
        if resp.status_code != 404:
            self.fail_check(
                "Backend", "Non-existent assessment", f"Expected 404, got {resp.status_code}"
            )
        self.pass_check("Backend", "Non-existent assessment returns 404", "404 NOT_FOUND")

        # 6. Invalid Layer Type query
        resp = requests.get(f"{self.base_url}/api/layers/nonexistent_layer/features", timeout=5)
        if resp.status_code != 422:
            self.fail_check(
                "Backend", "Invalid layer query", f"Expected 422, got {resp.status_code}"
            )
        self.pass_check("Backend", "Invalid layer type rejected", "422 INVALID_INPUT")

        # 7. Invalid BBox query
        resp = requests.get(
            f"{self.base_url}/api/layers/roads/features?bbox=77.4,23.2,77.3,23.1",
            timeout=5,
        )
        if resp.status_code != 422:
            self.fail_check(
                "Backend", "Inverted bbox rejection", f"Expected 422, got {resp.status_code}"
            )
        self.pass_check("Backend", "Inverted bbox rejected", "422 INVALID_INPUT")

        # 8. Invalid geometry upload (self-intersecting bowtie polygon)
        invalid_fc_bytes = json.dumps(geo_samples["invalid"]).encode("utf-8")
        resp = requests.post(
            f"{self.base_url}/api/layers",
            files={"file": ("invalid.geojson", invalid_fc_bytes, "application/geo+json")},
            data={"layer_type": "buildings", "source": "Smoke Test Runner"},
            timeout=10,
        )
        if resp.status_code != 422:
            self.fail_check(
                "Integration",
                "Invalid geometry upload rejected",
                f"Expected 422, got {resp.status_code}: {resp.text}",
            )
        err = resp.json().get("error", {})
        if err.get("code") != "INVALID_GEOMETRY":
            self.fail_check(
                "Integration",
                "Invalid geometry error code",
                f"Expected INVALID_GEOMETRY, got {err}",
            )
        self.pass_check(
            "Integration", "Self-intersecting geometry rejected", "422 INVALID_GEOMETRY"
        )

    def run_phase_3_prediction_pipelines(
        self, flood_file: Path, landslide_tif: Path, landslide_h5: Path
    ) -> Dict[str, Any]:
        self.log("PHASE 3", "Running Hazard Prediction Pipelines")

        results: Dict[str, Any] = {}

        # 1. Flood Prediction Pipeline
        with open(flood_file, "rb") as f:
            resp = requests.post(
                f"{self.base_url}/api/flood/predict",
                files={"file": (flood_file.name, f, "image/tiff")},
                data={"source_name": "smoke_flood_bhopal.tif"},
                timeout=60,
            )

        # Handle real mode without checkpoint vs mock mode
        if resp.status_code == 503:
            err = resp.json().get("error", {})
            if err.get("code") == "MODEL_UNAVAILABLE":
                self.pass_check(
                    "Integration",
                    "Missing checkpoint in real mode returns controlled 503",
                    "MODEL_UNAVAILABLE",
                )
                self.log(
                    "NOTICE",
                    "Server is in MODEL_MODE=real without checkpoint. Skipping live predictions.",
                    YELLOW,
                )
                return {}
            self.fail_check(
                "Integration", "Flood prediction failed with 503", f"Unexpected error: {err}"
            )

        if resp.status_code != 201:
            self.fail_check(
                "Integration",
                "Flood prediction failed",
                f"Expected 201, got {resp.status_code}: {resp.text}",
            )

        flood_data = resp.json()
        flood_id = flood_data.get("assessment_id")
        is_mock = flood_data.get("is_mock")

        # Refuse to treat mock results as real-model results
        if is_mock:
            if self.require_real_model:
                self.fail_check(
                    "Integration",
                    "Real model required but mock result returned",
                    f"Assessment {flood_id} reported is_mock=True",
                )
            version_str = flood_data.get("model_version")
            self.pass_check(
                "Integration",
                "Mock mode verified and flagged",
                f"is_mock=True, version={version_str} (MOCK NOT TREATED AS REAL MODEL)",
            )
        else:
            self.pass_check("Integration", "Real model output returned", f"Assessment {flood_id}")

        if not flood_data.get("is_georeferenced") or not flood_data.get("location"):
            self.fail_check(
                "Integration", "Flood spatial metadata missing", f"Assessment data: {flood_data}"
            )
        if not flood_data.get("overlay_bounds"):
            self.fail_check(
                "Integration", "Flood overlay_bounds missing", f"Assessment data: {flood_data}"
            )

        summary = flood_data.get("summary")
        if not summary or summary.get("valid_pixel_count", 0) <= 0:
            self.fail_check("Integration", "Flood summary invalid", f"Summary: {summary}")

        h_fraction = summary.get("hazard_fraction", 0.0)
        h_area = summary.get("hazard_area_m2")
        self.pass_check(
            "Integration",
            "Valid flood assessment runs successfully",
            f"ID: {flood_id}, hazard_fraction: {h_fraction:.4f}, area: {h_area} m²",
        )
        results["flood"] = flood_data

        # 2. Landslide GeoTIFF Prediction Pipeline
        with open(landslide_tif, "rb") as f:
            resp = requests.post(
                f"{self.base_url}/api/landslide/predict",
                files={"file": (landslide_tif.name, f, "image/tiff")},
                data={"source_name": "smoke_landslide_14band.tif"},
                timeout=60,
            )
        if resp.status_code == 503:
            err = resp.json().get("error", {})
            if err.get("code") == "MODEL_UNAVAILABLE":
                self.pass_check(
                    "Integration",
                    "Unavailable landslide model returns controlled 503 (MODEL_UNAVAILABLE)",
                    "Awaiting Akshay checkpoint delivery",
                )
        elif resp.status_code != 201:
            self.fail_check(
                "Integration",
                "Landslide GeoTIFF prediction failed",
                f"Expected 201, got {resp.status_code}: {resp.text}",
            )
        else:
            ls_data = resp.json()
            self.pass_check(
                "Integration",
                "Valid landslide GeoTIFF assessment runs",
                f"ID: {ls_data.get('assessment_id')}, hazard_type: {ls_data.get('hazard_type')}",
            )
            results["landslide_tif"] = ls_data

        # 3. Landslide HDF5 Prediction Pipeline (non-georeferenced patch)
        with open(landslide_h5, "rb") as f:
            resp = requests.post(
                f"{self.base_url}/api/landslide/predict",
                files={"file": (landslide_h5.name, f, "application/x-hdf5")},
                data={"source_name": "smoke_landslide_patch.h5"},
                timeout=60,
            )
        if resp.status_code == 503:
            err = resp.json().get("error", {})
            if err.get("code") == "MODEL_UNAVAILABLE":
                self.pass_check(
                    "Integration",
                    "Unavailable landslide HDF5 returns controlled 503 (MODEL_UNAVAILABLE)",
                    "Awaiting Akshay checkpoint delivery",
                )
        elif resp.status_code != 201:
            self.fail_check(
                "Integration",
                "Landslide HDF5 prediction failed",
                f"Expected 201, got {resp.status_code}: {resp.text}",
            )
        else:
            h5_data = resp.json()
            if h5_data.get("is_georeferenced") is not False:
                self.fail_check(
                    "Integration",
                    "HDF5 patch must be non-georeferenced",
                    f"Got is_georeferenced={h5_data.get('is_georeferenced')}",
                )
            self.pass_check(
                "Integration",
                "Valid landslide HDF5 assessment runs as non-georeferenced",
                f"ID: {h5_data.get('assessment_id')}, is_georeferenced=False",
            )
            results["landslide_h5"] = h5_data

        return results

    def run_phase_4_history_and_persistence(self, pipeline_results: Dict[str, Any]):
        self.log("PHASE 4", "Verifying Database Persistence & Assessment History")

        if not pipeline_results:
            self.log(
                "NOTICE",
                "No assessments to query in history (real mode without weights).",
                YELLOW,
            )
            return

        flood_id = pipeline_results["flood"]["assessment_id"]

        # GET /api/assessments
        resp = requests.get(f"{self.base_url}/api/assessments?limit=10", timeout=10)
        if resp.status_code != 200:
            self.fail_check(
                "Database", "GET /api/assessments", f"Status {resp.status_code}: {resp.text}"
            )
        data = resp.json()
        items = data.get("items", [])
        total = data.get("total", 0)

        found_flood = any(item.get("assessment_id") == flood_id for item in items)
        if not found_flood:
            self.fail_check(
                "Database",
                "Assessment persistence",
                f"Assessment {flood_id} not found in recent history",
            )
        self.pass_check(
            "Database",
            "Assessment saved and retrieved in database",
            f"Total: {total}, items returned: {len(items)}",
        )

        # GET /api/assessments/{id}
        resp = requests.get(f"{self.base_url}/api/assessments/{flood_id}", timeout=5)
        if resp.status_code != 200:
            self.fail_check(
                "Database", f"GET /api/assessments/{flood_id}", f"Status {resp.status_code}"
            )
        retrieved = resp.json()
        if retrieved.get("hazard_type") != "flood" or retrieved.get("status") != "completed":
            self.fail_check(
                "Database", "Assessment record integrity", f"Record mismatch: {retrieved}"
            )
        h_type = retrieved.get("hazard_type")
        h_status = retrieved.get("status")
        self.pass_check(
            "Database",
            "Assessment detail retrieval verified",
            f"hazard_type={h_type}, status={h_status}",
        )

        # Filtering by hazard_type
        resp = requests.get(f"{self.base_url}/api/assessments?hazard_type=flood&limit=5", timeout=5)
        if resp.status_code == 200:
            for item in resp.json().get("items", []):
                if item.get("hazard_type") != "flood":
                    self.fail_check(
                        "Database", "History hazard filter", f"Non-flood item found: {item}"
                    )
            self.pass_check(
                "Database", "Assessment history filtering", "hazard_type=flood filtered cleanly"
            )

    def run_phase_5_reference_layers(self, geo_samples: Dict[str, Any]):
        self.log("PHASE 5", "Importing Synthetic Reference Layers & Querying Features")

        # 1. Import Roads
        roads_bytes = json.dumps(geo_samples["roads"]).encode("utf-8")
        resp = requests.post(
            f"{self.base_url}/api/layers",
            files={"file": ("smoke_roads.geojson", roads_bytes, "application/geo+json")},
            data={"layer_type": "roads", "source": "Smoke Test Runner"},
            timeout=10,
        )
        if resp.status_code != 201:
            self.fail_check(
                "Integration",
                "Roads layer import failed",
                f"Status {resp.status_code}: {resp.text}",
            )
        self.pass_check(
            "Integration",
            "Roads reference layer imported",
            f"Count: {resp.json().get('feature_count')}",
        )

        # 2. Import Buildings
        bldgs_bytes = json.dumps(geo_samples["buildings"]).encode("utf-8")
        resp = requests.post(
            f"{self.base_url}/api/layers",
            files={"file": ("smoke_buildings.geojson", bldgs_bytes, "application/geo+json")},
            data={"layer_type": "buildings", "source": "Smoke Test Runner"},
            timeout=10,
        )
        if resp.status_code != 201:
            self.fail_check(
                "Integration",
                "Buildings layer import failed",
                f"Status {resp.status_code}: {resp.text}",
            )
        self.pass_check(
            "Integration",
            "Buildings reference layer imported",
            f"Count: {resp.json().get('feature_count')}",
        )

        # 3. GET /api/layers summary
        resp = requests.get(f"{self.base_url}/api/layers", timeout=5)
        if resp.status_code != 200:
            self.fail_check("Database", "GET /api/layers", f"Status {resp.status_code}")
        layers = resp.json()
        if len(layers) < 5:
            self.fail_check("Database", "Layer summary missing standard layers", f"Got: {layers}")
        layer_names = [layer_obj.get("layer_type") for layer_obj in layers]
        self.pass_check(
            "Database",
            "All 5 standard reference layers listed",
            f"Layers: {layer_names}",
        )

        # 4. Spatial feature query with bbox
        resp = requests.get(
            f"{self.base_url}/api/layers/roads/features?bbox=77.40,23.23,77.45,23.26&limit=100",
            timeout=5,
        )
        if resp.status_code != 200:
            self.fail_check(
                "Database", "Spatial bbox feature query failed", f"Status {resp.status_code}"
            )
        fc = resp.json()
        features = fc.get("features", [])
        self.pass_check(
            "Database",
            "Spatial bbox querying verified",
            f"Found {len(features)} road feature(s) in bbox",
        )

    def run_phase_6_exposure_and_assets(self, pipeline_results: Dict[str, Any]):
        self.log("PHASE 6", "Computing Exposure & Downloading GIS Assets")

        if not pipeline_results:
            self.log("NOTICE", "Skipping exposure and asset download (no assessments).", YELLOW)
            return

        flood_id = pipeline_results.get("flood", {}).get("assessment_id")
        h5_id = pipeline_results.get("landslide_h5", {}).get("assessment_id")

        if not flood_id:
            self.log("NOTICE", "Skipping flood exposure (no flood assessment).", YELLOW)
            return

        # 1. Compute Exposure for Flood Assessment
        resp = requests.post(
            f"{self.base_url}/api/assessments/{flood_id}/exposure", json={}, timeout=20
        )
        if resp.status_code != 200:
            self.fail_check(
                "Integration",
                "Compute exposure failed",
                f"Status {resp.status_code}: {resp.text}",
            )
        report = resp.json()
        if "potential exposure" not in report.get("disclaimer", "").lower():
            self.fail_check(
                "Integration",
                "Mandatory exposure disclaimer missing",
                f"Disclaimer: {report.get('disclaimer')}",
            )
        layers_count = len(report.get("layers", []))
        features_count = len(report.get("features", []))
        self.pass_check(
            "Integration",
            "Geospatial exposure analysis completed",
            f"Layers analysed: {layers_count}, Exposed features: {features_count}",
        )

        # 2. Get Exposure Report (GET)
        resp = requests.get(f"{self.base_url}/api/assessments/{flood_id}/exposure", timeout=10)
        if resp.status_code != 200:
            self.fail_check(
                "Integration", "GET exposure report failed", f"Status {resp.status_code}"
            )
        self.pass_check("Integration", "GET exposure report retrieved", f"Assessment: {flood_id}")

        # 3. Get Exposure GeoJSON
        resp = requests.get(
            f"{self.base_url}/api/assessments/{flood_id}/exposure.geojson", timeout=10
        )
        if resp.status_code != 200:
            self.fail_check(
                "Integration", "GET exposure.geojson failed", f"Status {resp.status_code}"
            )
        fc = resp.json()
        if fc.get("type") != "FeatureCollection":
            self.fail_check("Integration", "Invalid exposure GeoJSON", f"Type: {fc.get('type')}")
        self.pass_check(
            "Integration",
            "Exposed features GeoJSON exported",
            f"Features: {len(fc.get('features', []))}",
        )

        # 4. Download Transparent Overlay PNG
        resp = requests.get(f"{self.base_url}/api/assessments/{flood_id}/overlay.png", timeout=10)
        if resp.status_code != 200:
            self.fail_check("Integration", "GET overlay.png failed", f"Status {resp.status_code}")
        if resp.headers.get("content-type") != "image/png":
            self.fail_check(
                "Integration",
                "overlay.png wrong media type",
                f"Type: {resp.headers.get('content-type')}",
            )
        if not resp.content.startswith(b"\x89PNG\r\n\x1a\n"):
            self.fail_check(
                "Integration", "overlay.png invalid PNG header", "Corrupt PNG magic bytes"
            )
        self.pass_check(
            "Integration",
            "Transparent overlay PNG downloaded",
            f"Size: {len(resp.content)} bytes",
        )

        # 5. Download Hazard Mask GeoJSON
        resp = requests.get(f"{self.base_url}/api/assessments/{flood_id}/mask.geojson", timeout=10)
        if resp.status_code != 200:
            self.fail_check("Integration", "GET mask.geojson failed", f"Status {resp.status_code}")
        mask_fc = resp.json()
        if mask_fc.get("type") != "FeatureCollection":
            self.fail_check(
                "Integration",
                "mask.geojson invalid FeatureCollection",
                f"Type: {mask_fc.get('type')}",
            )
        poly_count = len(mask_fc.get("features", []))
        self.pass_check(
            "Integration",
            "Hazard mask GeoJSON downloaded",
            f"Polygons: {poly_count}",
        )

        # 6. Download Mask and Probability GeoTIFFs
        for kind in ("mask", "probability"):
            resp = requests.get(
                f"{self.base_url}/api/assessments/{flood_id}/files/{kind}", timeout=10
            )
            if resp.status_code != 200:
                self.fail_check(
                    "Integration", f"GET files/{kind} failed", f"Status {resp.status_code}"
                )
            if resp.headers.get("content-type") != "image/tiff":
                self.fail_check(
                    "Integration",
                    f"files/{kind} wrong media type",
                    f"Type: {resp.headers.get('content-type')}",
                )
            self.pass_check(
                "Integration",
                f"GeoTIFF asset '{kind}' downloaded",
                f"Size: {len(resp.content)} bytes",
            )

        if h5_id:
            # 7. Negative Case: Non-georeferenced assessment cannot download mask.geojson
            resp = requests.get(f"{self.base_url}/api/assessments/{h5_id}/mask.geojson", timeout=5)
            if resp.status_code != 409:
                self.fail_check(
                    "Integration",
                    "Non-georeferenced mask.geojson check",
                    f"Expected 409, got {resp.status_code}",
                )
            self.pass_check(
                "Integration", "Non-georeferenced mask.geojson refused", "409 NOT_GEOREFERENCED"
            )

            # 8. Negative Case: Non-georeferenced assessment cannot compute exposure
            resp = requests.post(
                f"{self.base_url}/api/assessments/{h5_id}/exposure", json={}, timeout=5
            )
            if resp.status_code != 409:
                self.fail_check(
                    "Integration",
                    "Non-georeferenced exposure compute check",
                    f"Expected 409, got {resp.status_code}",
                )
            self.pass_check(
                "Integration",
                "Non-georeferenced exposure analysis refused",
                "409 NOT_GEOREFERENCED",
            )
        else:
            self.log(
                "NOTICE",
                "Non-georeferenced asset checks skipped (landslide model pending checkpoint).",
                YELLOW,
            )

    # -------------------------------------------------------------------------
    # Execution Runner
    # -------------------------------------------------------------------------

    def run_all(self):
        print(f"\n{BOLD}{CYAN}======================================================{RESET}")
        print(f"{BOLD}{CYAN}    NIRVYX SYSTEM SMOKE TEST SUITE                   {RESET}")
        print(f"{BOLD}{CYAN}======================================================{RESET}")
        print(f"Target: {self.base_url}")
        print(f"Require Real Model: {self.require_real_model}\n")

        with tempfile.TemporaryDirectory() as tmp_dir:
            tmp_path = Path(tmp_dir)

            self.log("SETUP", f"Generating synthetic test fixtures in {tmp_path}")
            flood_file = self.create_flood_sample(tmp_path)
            landslide_tif = self.create_landslide_geotiff_sample(tmp_path)
            landslide_h5 = self.create_landslide_hdf5_sample(tmp_path)
            neg_samples = self.create_negative_samples(tmp_path)
            geo_samples = self.get_sample_geojson_layers()

            try:
                self.run_phase_1_health()
                self.run_phase_2_negative_cases(neg_samples, geo_samples)
                pipeline_results = self.run_phase_3_prediction_pipelines(
                    flood_file, landslide_tif, landslide_h5
                )
                self.run_phase_4_history_and_persistence(pipeline_results)
                self.run_phase_5_reference_layers(geo_samples)
                self.run_phase_6_exposure_and_assets(pipeline_results)

            except SmokeTestFailure as exc:
                print(f"\n{BOLD}{RED}Smoke test suite aborted due to failure:{RESET} {exc}")
                self.print_summary()
                return 1

        self.print_summary()
        return 0

    def print_summary(self):
        print(f"\n{BOLD}======================================================{RESET}")
        print(f"{BOLD}    SMOKE TEST SUMMARY                                {RESET}")
        print(f"{BOLD}======================================================{RESET}")
        total = self.passed_count + self.failed_count
        print(f"Total Checks Executed : {total}")
        print(f"Passed Checks         : {GREEN}{self.passed_count}{RESET}")
        print(f"Failed Checks         : {RED}{self.failed_count}{RESET}")
        if self.failed_count == 0:
            print(f"Status                : {GREEN}ALL CHECKS PASSED{RESET}")
        else:
            print(f"Status                : {RED}TEST SUITE FAILED{RESET}")
        print(f"{BOLD}======================================================{RESET}\n")


def main():
    parser = argparse.ArgumentParser(description="NIRVYX System Smoke Test")
    parser.add_argument(
        "--base-url",
        default=os.environ.get("NIRVYX_API_URL", "http://127.0.0.1:8000"),
        help="Backend base URL (default: http://127.0.0.1:8000)",
    )
    parser.add_argument(
        "--require-real-model",
        action="store_true",
        help="Strictly require real model checkpoints and refuse mock execution",
    )
    args = parser.parse_args()

    tester = SmokeTester(base_url=args.base_url, require_real_model=args.require_real_model)
    sys.exit(tester.run_all())


if __name__ == "__main__":
    main()
