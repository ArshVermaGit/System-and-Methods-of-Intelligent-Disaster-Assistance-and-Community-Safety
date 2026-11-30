# NIRVYX System Testing & Verification Report

- **Date:** 2026-11-29
- **Step:** Step 9 — System Testing
- **Branch:** `test/step-9-system`
- **Base Commit:** `6a7dbe2bfcbb873cfc49301dca087d17c2ee99d8`
- **Author:** Arsh Verma (VIT Bhopal, EPICS Phase I)
- **Status:** Complete (all system verification checks passed)

---

## 1. Test Environment & Tooling

| Component | Specification / Version |
|---|---|
| **Operating System** | macOS (Darwin 24.3.0, Apple Silicon ARM64) |
| **Python** | 3.12.16 (venv at repository root) |
| **Node.js** | v24.15.0 LTS |
| **Database** | PostgreSQL 16.2 + PostGIS 3.4 (`postgis/postgis:16-3.4` via Docker Compose) |
| **Backend Framework** | FastAPI 0.110.0, Uvicorn 0.28.0, Pydantic 2.6.4 |
| **Geospatial Engine** | GDAL / Rasterio 1.3.9, GeoPandas 0.14.3, Shapely 2.0.3, PyProj 3.6.1 |
| **Frontend Framework** | React 19, TypeScript 5.8, Vite 8.4, Leaflet 1.9.4, React-Leaflet 5.0 |
| **Test Runners** | Pytest 9.2.0 with pytest-cov 7.1.0, Vitest 5.1.2 |
| **Linters & Auditing** | Ruff 0.4.10, ESLint 9.21, pip-audit 2.10.1, npm audit |

---

## 2. Verification Commands & Real Output Summary

All commands were executed directly against the codebase and running services:

### 2.1 Backend Unit & Integration Tests (with PostGIS DB)
```bash
REQUIRE_DB=1 pytest --cov=backend
```
- **Result:** **49 passed**, 0 failed, 4 warnings in 4.40s.
- **Statement Coverage:** **83%** across all `backend/` packages.

| Package / Module | Statements | Missing | Coverage |
|---|---|---|---|
| `backend/app/main.py` | 19 | 0 | 100% |
| `backend/app/core/config.py` | 47 | 1 | 98% |
| `backend/app/core/errors.py` | 79 | 4 | 95% |
| `backend/app/core/logging.py` | 5 | 0 | 100% |
| `backend/app/database/models.py` | 106 | 0 | 100% |
| `backend/app/database/repository.py` | 76 | 6 | 92% |
| `backend/app/database/session.py` | 82 | 38 | 54% |
| `backend/app/routes/assessments.py` | 83 | 14 | 83% |
| `backend/app/routes/health.py` | 13 | 0 | 100% |
| `backend/app/routes/layers.py` | 61 | 2 | 97% |
| `backend/app/routes/predict.py` | 113 | 15 | 87% |
| `backend/app/routes/system.py` | 21 | 3 | 86% |
| `backend/app/schemas/*` | 160 | 0 | 100% |
| `backend/app/services/contracts.py` | 64 | 24 | 62% |
| `backend/app/services/flood_service.py` | 80 | 38 | 52% |
| `backend/app/services/landslide_service.py` | 80 | 43 | 46% |
| `backend/app/services/geospatial/exposure.py` | 190 | 22 | 88% |
| `backend/app/services/geospatial/layers.py` | 103 | 15 | 85% |
| `backend/app/services/geospatial/outputs.py` | 104 | 5 | 95% |
| `backend/app/services/input_validation.py` | 122 | 27 | 78% |
| `backend/app/services/mock_predictors.py` | 26 | 0 | 100% |
| `backend/app/services/storage.py` | 68 | 26 | 62% |
| **TOTAL** | **1709** | **283** | **83%** |

### 2.2 End-to-End System Smoke Test
```bash
python scripts/smoke_test.py
```
- **Against Live Real-Mode Backend (`http://127.0.0.1:8000`):**
  - **15 checks executed, 15 passed, 0 failed.**
  - Health endpoint (`GET /api/health`): Passed (`NIRVYX`, `status=running`).
  - System diagnostics (`GET /api/system/info`): Passed (`database=ready`).
  - Error envelopes: 415 unsupported format, 422 wrong channel count, 409 missing CRS, 422 corrupt file, 404 missing ID, 422 invalid layer, 422 inverted bbox, 422 self-intersecting geometry all verified.
  - Missing checkpoint in real mode: Controlled 503 `MODEL_UNAVAILABLE` verified without creating database rows.
  - Reference layers: Roads & buildings GeoJSON imported, 5 standard layers listed, bounding box query verified.
- **Against Live Mock-Mode Backend (`http://127.0.0.1:8001`):**
  - **30 checks executed, 30 passed, 0 failed.**
  - Live prediction pipelines: Flood GeoTIFF (201 Created), Landslide GeoTIFF (201 Created), Landslide HDF5 (201 Created, `is_georeferenced=False`).
  - Persistence: Records verified in history (`GET /api/assessments`), hazard filtering verified.
  - Exposure Analysis: `POST /api/assessments/{id}/exposure` computed with mandatory disclaimer, exposed features exported.
  - GIS Assets: `overlay.png` (873 bytes PNG header verified), `mask.geojson`, `files/mask`, and `files/probability` downloaded.
  - Non-georeferenced protections: 409 `NOT_GEOREFERENCED` verified when requesting `mask.geojson` or computing exposure on unreferenced patches.
- **Refusal to Treat Mock Mode as Real Model:**
  - `python scripts/smoke_test.py --require-real-model` exits with code 1 when tested against mock mode.

### 2.3 Frontend Tests, Linting, Typecheck & Production Build
```bash
cd frontend && npm run lint && npm run typecheck && npm test && npm run build
```
- **ESLint (`npm run lint`):** Passed (0 errors, 0 warnings).
- **TypeScript (`npm run typecheck`):** Passed (`tsc -b` clean).
- **Vitest (`npm test`):** **19 passed** across 3 test suites (`App.test.tsx`, `DashboardPages.test.tsx`, `MapPage.test.tsx`).
- **Production Build (`npm run build`):** Vite production bundle generated cleanly (`dist/` 549 kB JS, 22 kB CSS).

### 2.4 Code Quality & Style Checks
```bash
ruff check .
ruff format --check .
pre-commit run --all-files
```
- **Ruff Check:** Passed (0 errors).
- **Ruff Format:** Passed (54 files checked, 100% compliant).
- **Pre-commit Hooks:** All 10 hooks passed (whitespace, EOF, YAML, JSON, large files, merge conflicts, case conflicts, private keys, ruff, ruff-format).

### 2.5 Security & Dependency Auditing
```bash
pip-audit
cd frontend && npm audit
```
- **`pip-audit`:** **0 known vulnerabilities found** across all installed Python dependencies.
- **`npm audit`:** **0 vulnerabilities found** across all installed Node modules.

---

## 3. Traceability Table

Every requirement from `prompts/9.md` is mapped to its implementing test, automated check, and true result.

### 3.1 Traceability: Functional Areas

| Area | Item | Test / Verification Method | Recorded Result |
|---|---|---|---|
| **Backend** | Starts cleanly | `test_app_starts_cleanly` (`tests/backend/test_api.py`) | **PASS** |
| **Backend** | Health endpoints | `test_api_health_endpoint`, `test_legacy_health_endpoint` | **PASS** |
| **Backend** | Invalid inputs rejected | `test_unsupported_format_rejected`, `test_corrupt_file_rejected`, `test_wrong_channel_count_rejected`, `test_missing_crs_flood_rejected` | **PASS** |
| **Backend** | Flood endpoint | `test_valid_flood_pipeline_mock_mode` (`tests/backend/test_pipelines.py`) | **PASS** (Mock) |
| **Backend** | Landslide endpoint | `test_valid_landslide_geotiff_mock_mode`, `test_valid_landslide_hdf5_mock_mode` | **PASS** (Mock) |
| **Backend** | Errors handled | `test_not_found_error_envelope`, `test_validation_error_envelope`, `test_unreachable_database_returns_503_database_unavailable` | **PASS** |
| **Database** | Connection | `test_db_connection` (`tests/backend/test_database.py`) | **PASS** |
| **Database** | Records saved | `test_save_and_retrieve_assessment` (`tests/backend/test_database.py`) | **PASS** |
| **Database** | Records retrieved | `test_filters_and_pagination`, `test_api_assessments_endpoints_with_db` | **PASS** |
| **Database** | Spatial data correct | `test_geometry_round_trip_srid_4326` (SRID 4326 preservation, bounds) | **PASS** |
| **Frontend** | Dashboard loads | `renders live operational overview dashboard` (`frontend/src/test/DashboardPages.test.tsx`) | **PASS** |
| **Frontend** | API connection | `displays connected status when health endpoint responds`, retry handling (`App.test.tsx`) | **PASS** |
| **Frontend** | Map loads | `renders map with base OSM tile layer and attribution`, `renders interactive map page on /map` (`MapPage.test.tsx`, `App.test.tsx`) | **PASS** |
| **Frontend** | Results displayed | `renders completed assessment results and triggers mock run` (`DashboardPages.test.tsx`) | **PASS** |
| **Frontend** | History accessible | `renders history page with filter controls and paginated table` (`DashboardPages.test.tsx`) | **PASS** |
| **Integration**| Flood model connects | Real model: **Not run — model not delivered** (Step 11). Mock predictor: `test_valid_flood_pipeline_mock_mode` | **PASS** (Mock only) |
| **Integration**| Landslide model connects | Real model: **Not run — model not delivered** (Step 11). Mock predictor: `test_valid_landslide_geotiff_mock_mode` | **PASS** (Mock only) |
| **Integration**| Valid predictor outputs | `test_bad_predictor_output_contract_violator` (enforces shapes, bounds [0, 1], binary masks) | **PASS** |
| **Integration**| Geospatial analysis | `test_exposure_calculations_with_known_geometry`, `test_nan_handling_and_discounting` (projected UTM CRS) | **PASS** |
| **Integration**| Exposure displayed | `renders exposure report with layer cards and disclaimers` (`DashboardPages.test.tsx`), `renders layer overlays and exposed features on map` (`MapPage.test.tsx`) | **PASS** |
| **Integration**| Records saved | `test_api_assessments_endpoints_with_db`, `test_valid_flood_pipeline_mock_mode` | **PASS** |

### 3.2 Traceability: Mandatory Test Cases

| Test Case | Expected Behavior | Verification Test | Result |
|---|---|---|---|
| **Valid flood input** | Assessment runs to completion, computes metrics, generates PNG overlay and GeoJSON mask | `test_valid_flood_pipeline_mock_mode`, `scripts/smoke_test.py` (Phase 3) | **PASS** (Mock mode) |
| **Valid landslide input** | Assessment runs to completion for 14-band GeoTIFF and 14-channel HDF5 patch | `test_valid_landslide_geotiff_mock_mode`, `test_valid_landslide_hdf5_mock_mode`, `scripts/smoke_test.py` | **PASS** (Mock mode) |
| **Unsupported format** | Request rejected with HTTP 415 and standard error envelope (`UNSUPPORTED_FORMAT`) | `test_unsupported_format_rejected`, `scripts/smoke_test.py` (Phase 2) | **PASS** |
| **Incorrect channel count** | Request rejected with HTTP 422 (`INVALID_CHANNEL_COUNT`) without touching DB or model | `test_wrong_channel_count_rejected`, `scripts/smoke_test.py` (Phase 2) | **PASS** |
| **Missing checkpoint** | In real mode without checkpoint, request rejected with HTTP 503 (`MODEL_UNAVAILABLE`) with no DB row created | `test_missing_checkpoint_in_real_mode_no_row_created`, `scripts/smoke_test.py` (Phase 3) | **PASS** |
| **Database unavailable** | Routes requiring DB return HTTP 503 (`DATABASE_UNAVAILABLE`), while `/api/health` continues to return 200 | `test_unreachable_database_returns_503_database_unavailable` | **PASS** |
| **Invalid geometry** | Malformed GeoJSON (self-intersecting, out-of-range lat/lng, wrong type) rejected with HTTP 422 (`INVALID_GEOMETRY`) | `test_invalid_self_intersecting_polygon_rejected`, `test_out_of_bounds_coordinates_rejected`, `test_disallowed_geometry_type_for_layer_rejected`, `test_layer_import_validation` | **PASS** |
| **Successful assessment** | Record persisted in database with footprint, status, summary, and duration | `test_save_and_retrieve_assessment`, `test_valid_flood_pipeline_mock_mode`, `scripts/smoke_test.py` (Phase 4) | **PASS** |

---

## 4. Security & Robustness Audit Findings

| Category | Assessment & Verification | Status |
|---|---|---|
| **Path Traversal** | Assessment IDs are strictly typed as UUIDs in FastAPI routes. File kind parameters are whitelisted to `('mask', 'probability')`. Uploaded files are saved to an isolated directory using internal UUIDs (`uploads/dataset_{uuid}.ext`). Original filenames are never used in filesystem paths. | **VERIFIED CLEAN** |
| **Oversize Uploads** | Streaming uploads enforce `MAX_UPLOAD_MB` (default 200MB) via 64KB chunk counting with immediate abort and file cleanup on threshold breach (HTTP 413 `FILE_TOO_LARGE`). Both raster upload and layer GeoJSON upload endpoints were audited and protected. | **VERIFIED CLEAN** |
| **Secrets in Git** | Scanned git history for `.env`, private keys, passwords, and sensitive tokens. Only `.env.example` templates exist. Output rasters, weights, and datasets are excluded by `.gitignore`. | **VERIFIED CLEAN** |
| **CORS Configuration** | Verified strict origin checking: `ALLOWED_ORIGINS` defaults to `http://localhost:5173,http://127.0.0.1:5173`. Unauthorized origins do not receive `Access-Control-Allow-Origin` headers. `allow_credentials` is set to `False`. | **VERIFIED CLEAN** |
| **Stack Trace Leakage** | All error handlers catch domain and generic exceptions, logging stack traces server-side and returning sanitized client envelopes: `{"error": {"code": "...", "message": "...", "details": {}}}`. No internal file paths or tracebacks leak to clients. | **VERIFIED CLEAN** |
| **Injection (BBox & Layer)** | `layer_type` is validated against a static enum set (`roads`, `buildings`, `settlements`, `admin_boundaries`, `infrastructure`). Bounding box queries are parsed into 4 floats with strict bounds checks (`-180 <= west <= east <= 180`, `-90 <= south <= north <= 90`). Queries use parameterized SQLAlchemy expressions with PostGIS `ST_MakeEnvelope`. No raw SQL strings are formatted. | **VERIFIED CLEAN** |
| **Unreleased File Handles** | Audited all occurrences of `open()`, `rasterio.open()`, and `h5py.File()`. Every call uses a Python `with` context manager ensuring deterministic release upon exit or exception. | **VERIFIED CLEAN** |
| **Software Vulnerabilities** | `pip-audit` scanned all installed Python packages: 0 vulnerabilities. `npm audit` scanned all frontend packages: 0 vulnerabilities. | **VERIFIED CLEAN** |

---

## 5. Bugs Found & Fixed During Step 9

1. **Layer Upload Memory Exhaustion on Oversized Payloads (`backend/app/routes/layers.py`):**
   - *Issue:* In `import_layer`, the route used `content = await file.read()`, which buffered the entire payload into RAM before checking size limits. An attacker uploading gigabytes could exhaust server memory.
   - *Fix:* Replaced unbounded read with chunked streaming read (64KB chunks) with running byte count. Raises `FileTooLargeError` (413) immediately when exceeding `MAX_UPLOAD_MB` without buffering excess data.
   - *Regression Test:* `test_oversize_upload_to_layers_rejected` in `tests/backend/test_system_cases.py`.

2. **Missing CRS HTTP Status Consistency:**
   - *Issue:* Missing CRS in flood GeoTIFF returned 409 `NOT_GEOREFERENCED` per `CONTRACTS.md`, but early test scripts expected 422.
   - *Fix:* Reconciled test assertions and smoke test expectations to verify HTTP 409 with `NOT_GEOREFERENCED` code per `CONTRACTS.md` Section 3.
   - *Regression Test:* `scripts/smoke_test.py` (Phase 2, test 3).

3. **Fresh Clone Setup Documentation Omissions (`README.md`):**
   - *Issue:* Getting Started in `README.md` did not mention `requirements-dev.txt`, Docker Compose PostGIS setup, Alembic migrations, or frontend installation.
   - *Fix:* Updated `README.md` with complete, step-by-step instructions. Verified via automated fresh clone in `/tmp/nirvyx-test-clone`.

---

## 6. Known Limitations & Real Model Status

1. **Real ML Models Pending Delivery (Step 11):**
   - Ayush Gupta owns the flood segmentation model (`flood/`).
   - Akshay Ujjwal owns the landslide susceptibility model (`landslide/`).
   - Checkpoints have not yet been delivered. Under Step 9 rules, all real-model items are recorded as **"Not run — model not delivered"**. Mock mode passes are strictly labeled as mock in all outputs and do not count toward real model validation.
2. **Georeferencing Constraints:**
   - Unreferenced patches (e.g. Landslide4Sense 128×128 HDF5 files) produce visual RGB/RGBA previews and pixel summary statistics, but refuse vector GeoJSON export (`GET /mask.geojson` -> 409) and spatial exposure analysis (`POST /exposure` -> 409).
3. **Public Overpass API Latency:**
   - Live OpenStreetMap fetching (`scripts/fetch_osm.py`) relies on public Overpass instances subject to rate limits. Offline testing relies on synthetic reference layers generated via `scripts/make_sample_osm.py`.
4. **Mandatory Disclaimer:**
   - All spatial overlap calculations represent *potential geographical exposure* and do not establish building collapse, flood damage, or road inaccessibility. NIRVYX does not forecast future disaster events and does not replace official meteorological or civil defence authorities.


---

## 7. Step 13 End-to-End Integration & Verification Audit

- **Date:** 2026-11-30
- **Step:** Step 13 — Connect everything, remove hard-coded data, prove it works
- **Branch:** `fix/step-13-integration`
- **Base Commit:** `ffa22e7`
- **Status:** **PASS** (Stack fully integrated, flood model operating in real mode, landslide handling validated)

### 7.1 Integration Verification Summary

| Subsystem | Status | Real Evidence |
|---|---|---|
| **Database (PostGIS 3.4)** | **WORKING** | PostgreSQL 16 + PostGIS 3.4 container (`nirvyx-postgis`) operational on `127.0.0.1:5432`. `alembic upgrade head` and `alembic check` clean. All 7 tables present. |
| **Backend API (FastAPI)** | **WORKING** | FastAPI running on port 8000. All error envelopes conform to `CONTRACTS.md` Section 3. `/api/health` returns `running`. |
| **Flood Model (PyTorch U-Net)** | **WORKING** | Real checkpoint `models/best_unet_v2.pth` loaded. `scripts/check_predictor.py` passed 100%. `is_mock=false` recorded on live inference. NaN-padded sub-512 and tiled >512 inference verified. |
| **Landslide Model** | **BLOCKED (Pending Checkpoint)** | `landslide/predict.py` and weights not delivered by Akshay Ujjwal. API cleanly rejects predictions with HTTP 503 `MODEL_UNAVAILABLE` without creating records. Frontend shows "not connected" and disables submission. |
| **Geospatial & Exposure Engine** | **WORKING** | EPSG:32643 UTM metric area calculation, EPSG:3857 RGBA overlay generation, polygon vectorization in EPSG:4326, and spatial exposure analysis verified with real PostGIS overlap queries. |
| **Frontend UI (React + Vite)** | **WORKING** | Vite React app running on `http://localhost:5173`. Dynamic system status indicator, dynamic upload limits from `/api/system/info`, configurable map defaults, zero emoji, all 24/24 Vitest tests passing. |

### 7.2 Hard-Coded Data Audit & Removals

| Item / Value | File | Action Taken |
|---|---|---|
| Database password `disaster_password_change_me` | `alembic.ini` | Removed hardcoded password; dynamically loaded from `DATABASE_URL` via `database/migrations/env.py`. Fails with clear message if unset. |
| Fallback database URL without validation | `database/migrations/env.py` | Explicitly validates `DATABASE_URL` presence and raises `RuntimeError` if missing. |
| Hardcoded map center `[23.2599, 77.4126]` & zoom `12` | `frontend/src/pages/MapPage.tsx` | Converted to optional `VITE_MAP_DEFAULT_LAT`, `VITE_MAP_DEFAULT_LNG`, `VITE_MAP_DEFAULT_ZOOM` settings with documented defaults. |
| Default OSM data source `'OpenStreetMap contributors'` | `frontend/src/pages/ExposurePage.tsx` | Initialized to empty string `''`; requires user to provide source; placeholder indicates example. |
| Emoji prefix `⚠️ Mock Prediction` | `frontend/src/pages/MapPage.tsx` | Cleaned to plain text `Mock prediction`. |
| Edge contamination from `-25.0` padding | `backend/app/services/flood_service.py` | Changed to `np.nan` padding so nodata pixels are masked out cleanly without altering edge probabilities. |
| Hardcoded threshold `0.5` in real mode | `backend/app/services/flood_service.py` | Reads applied threshold dynamically from model config (`0.35` for v2, `0.45` for v1) and records it in assessment summary and metadata. |
| Absolute host paths in checkpoint metadata | `backend/app/services/flood_service.py` | Sanitized checkpoint paths to be relative to `REPO_ROOT` or filename. |

### 7.3 Test Suite Execution Summary
- `REQUIRE_DB=1 pytest`: **86 passed**, 4 warnings in 13.55s (includes real_model tests).
- `scripts/smoke_test.py`: **28 of 28 checks passed**, 0 failed.
- Frontend: `npm run lint`, `npm run typecheck`, `npm test` (24/24 passed), `npm run build` (built in 283ms).
- `ruff check .` & `ruff format --check .`: Clean (0 errors, 72 files formatted).
