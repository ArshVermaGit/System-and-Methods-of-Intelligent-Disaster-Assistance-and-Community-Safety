# NIRVYX Deliverables Traceability & Evidence

Status, implementation evidence, file paths, and verification results for all 13 core project deliverables (EPICS Phase I).

---

## 1. Deliverables Matrix

| # | Deliverable | Status | Primary Files & Evidence | Verification Check |
|---|---|---|---|---|
| **1** | **Central Git Repository** | Complete | Central GitHub repo with CI workflow, `.gitignore`, `.env.example`, tooling configs. | Git history, GitHub Actions CI green. |
| **2** | **FastAPI Backend** | Complete | `backend/app/main.py`, `backend/app/routes/`, `backend/app/core/`. Standard error envelopes, CORS, streaming uploads. | `REQUIRE_DB=1 pytest --cov=backend` (83% coverage). |
| **3** | **PostGIS Spatial Database** | Complete | `database/migrations/001_initial_schema.py`, `backend/app/database/models.py`, `docker-compose.yml`. | Alembic migrations, PostGIS SRID 4326 round-trip tests pass. |
| **4** | **Flood Model Integration** | Pipeline Ready, Awaiting Model | `backend/app/services/flood_service.py`, `backend/app/services/mock_predictors.py`, `CONTRACTS.md`. | Pipeline verified with mock predictor and synthetic SAR rasters. Real model verified in Step 11. |
| **5** | **Landslide Model Integration**| Pipeline Ready, Awaiting Model | `backend/app/services/landslide_service.py`, `backend/app/services/input_validation.py`. GeoTIFF & HDF5 support. | Pipeline verified with mock predictor and synthetic 14-band rasters. Real model verified in Step 11. |
| **6** | **Geospatial Processing Module**| Complete | `backend/app/services/geospatial/outputs.py`. EPSG:3857 RGBA overlay generation, `overlay_bounds`, EPSG:4326 vector polygonization. | Overlay bounds test, PNG header verification in smoke test. |
| **7** | **Hazard Exposure Module** | Complete | `backend/app/services/geospatial/exposure.py`, `backend/app/services/geospatial/layers.py`. Local UTM metric calculations, OSM integration. | `test_exposure_calculations_with_known_geometry` (100% pass). |
| **8** | **React Frontend Architecture** | Complete | `frontend/src/App.tsx`, `frontend/src/lib/api.ts`, `frontend/src/types/api.ts`. TypeScript types synchronized with OpenAPI. | `npm run lint && npm run typecheck && npm test && npm run build` (19 tests pass). |
| **9** | **Interactive GIS Map Dashboard**| Complete | `frontend/src/pages/MapPage.tsx`. Leaflet map, exact ImageOverlay, opacity slider, vector mask, exposed highlights, coordinate inspector. | `frontend/src/test/MapPage.test.tsx` (6 tests pass). |
| **10**| **Assessment History & Filter** | Complete | `frontend/src/pages/HistoryPage.tsx`, `frontend/src/pages/AssessmentDetailPage.tsx`, `/api/assessments`. | History pagination, hazard filtering, deep-linking tests pass. |
| **11**| **API Documentation & OpenAPI** | Complete | `docs/API.md`, `docs/openapi.json`, `tests/test_api_docs.py`. | Schema matches live app; `test_openapi_json_is_up_to_date` passes. |
| **12**| **System Testing & Report** | Complete | `docs/TESTING_REPORT.md`, `scripts/smoke_test.py`, `tests/backend/test_system_cases.py`. | 49 pytest tests pass, 30 smoke test checks pass, pip-audit & npm audit clean. |
| **13**| **Setup Instructions & Docs** | Complete | `README.md`, `docs/SETUP.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/GEOSPATIAL.md`. | Verified via fresh clone in `/tmp/nirvyx-test-clone`. |

---

## 2. Detailed Deliverable Status & Evidence

### Deliverable 1: Central Repository & Tooling
- **Status:** **Complete**
- **Evidence:**
  - Standard directory layout per `CONTRACTS.md` Section 1.
  - CI pipeline in `.github/workflows/ci.yml` running linting, typechecking, frontend tests, and database-backed backend tests.
  - Formatter and linter configured via `ruff.toml` and `.pre-commit-config.yaml`.
  - Comprehensive `.gitignore` strictly excluding `.env`, datasets, model weights, and raster outputs.

### Deliverable 2: FastAPI Backend Services
- **Status:** **Complete**
- **Evidence:**
  - Modern FastAPI application mounted in `backend/app/main.py`.
  - Structured modular design: `core/`, `database/`, `routes/`, `schemas/`, `services/`.
  - Standardized JSON error envelopes per `CONTRACTS.md` Section 3 with zero client-side stack trace leaks.
  - Streaming upload reader enforcing `MAX_UPLOAD_MB` with 64KB chunks to prevent memory exhaustion.
  - Strict CORS origin filtering from environment settings.

### Deliverable 3: PostgreSQL + PostGIS Spatial Database
- **Status:** **Complete**
- **Evidence:**
  - Docker Compose configuration in `docker-compose.yml` for PostgreSQL 16 + PostGIS 3.4.
  - SQLAlchemy 2 ORM models in `backend/app/database/models.py` covering all tables.
  - Alembic migrations in `database/migrations/` with GeoAlchemy2 comparator.
  - Spatial indexes (`GiST`) on footprint and geometry columns.
  - Automated test database initialization in `database/init/01-create-test-db.sh`.

### Deliverable 4 & 5: Model Integration Modules (Flood & Landslide)
- **Status:** **Pipeline Ready, Awaiting Model Checkpoint**
- **Evidence:**
  - Strict prediction contract in `backend/app/services/contracts.py` (`PredictionResult`, `validate_predictor_output()`).
  - Input validation in `backend/app/services/input_validation.py` (2-band Sentinel-1 SAR for flood; 14-band GeoTIFF / HDF5 for landslide).
  - Deterministic mock predictors in `backend/app/services/mock_predictors.py` reporting `is_mock=True`.
  - Controlled error response (HTTP 503 `MODEL_UNAVAILABLE`) when `MODEL_MODE=real` without checkpoints.
  - **Ownership:** Flood model owned by Ayush Gupta (`flood/`); Landslide model owned by Akshay Ujjwal (`landslide/`). Real weights will be integrated and certified in Step 11. No unverified metrics are reported.

### Deliverable 6: Geospatial Processing Engine
- **Status:** **Complete**
- **Evidence:**
  - Raster output generator in `backend/app/services/geospatial/outputs.py`.
  - Nearest-neighbour Web Mercator (EPSG:3857) raster reprojection for transparent `overlay.png`.
  - Four-corner `overlay_bounds` computation in EPSG:4326 for Leaflet `ImageOverlay`.
  - Shapely vector polygonization serialized to EPSG:4326 `mask.geojson`.
  - Metric hazard area calculated in local projected UTM CRS (`estimate_utm_crs()`).

### Deliverable 7: Hazard Exposure Analysis Module
- **Status:** **Complete**
- **Evidence:**
  - Exposure engine in `backend/app/services/geospatial/exposure.py`.
  - Spatial candidate filtering via PostGIS `ST_Intersects` on GiST index.
  - Metric intersection calculations in local projected UTM CRS for polygons (area in m²) and lines (length in meters).
  - Touching-only contact exclusion and distinct `no_data` status handling.
  - Synthetic OpenStreetMap layer generator in `scripts/make_sample_osm.py` and live Overpass fetcher in `scripts/fetch_osm.py`.
  - Mandatory exposure disclaimer: *"Geographical overlap indicates potential exposure. It does not prove damage or inaccessibility."*

### Deliverable 8 & 9: React Frontend & Interactive GIS Map
- **Status:** **Complete**
- **Evidence:**
  - React 19 + TypeScript single-page application in `frontend/`.
  - Interactive Leaflet map in `frontend/src/pages/MapPage.tsx` with OpenStreetMap tile base layer, metric scale, coordinate inspector, transparent raster `ImageOverlay` with opacity slider (10%–100%), vector hazard polygons, exposed infrastructure highlights, and truncation notices.
  - Reusable components: `MockBadge`, `ErrorAlert`, `AssessmentResultView`, `Navbar`, `Footer`.
  - Fully tested with 19 Vitest tests (`App.test.tsx`, `DashboardPages.test.tsx`, `MapPage.test.tsx`).

### Deliverable 10: Assessment History & Detailed Inspection
- **Status:** **Complete**
- **Evidence:**
  - Paginated history table in `frontend/src/pages/HistoryPage.tsx` with hazard and status filters.
  - Detailed assessment page at `/history/:id` (`AssessmentDetailPage.tsx`) with asset download buttons and embedded exposure analysis.
  - Deep-linking between map, results, history, and exposure views.

### Deliverable 11: API Documentation & OpenAPI Specification
- **Status:** **Complete**
- **Evidence:**
  - Comprehensive Markdown reference in `docs/API.md` with example requests and responses for all 17 endpoints.
  - Exported OpenAPI 3.1 schema in `docs/openapi.json`.
  - Automated test in `tests/test_api_docs.py` that fails if `docs/openapi.json` becomes stale.

### Deliverable 12: System Testing & Traceability Report
- **Status:** **Complete**
- **Evidence:**
  - Automated system smoke test script in `scripts/smoke_test.py` covering health, negative cases, pipelines, persistence, layers, exposure, and asset downloads.
  - System regression tests in `tests/backend/test_system_cases.py` (9 tests).
  - Formal testing report in `docs/TESTING_REPORT.md` with 83% backend coverage and 0 vulnerabilities across `pip-audit` and `npm audit`.

### Deliverable 13: Setup Instructions & Documentation
- **Status:** **Complete**
- **Evidence:**
  - Root `README.md` with project overview, architecture diagram, features, limitations, and team table.
  - Comprehensive guide in `docs/SETUP.md` covering macOS and Windows PowerShell, sample data generation, mock mode, and troubleshooting.
  - Architecture documentation in `docs/ARCHITECTURE.md`.
  - Database schema and migrations guide in `docs/DATABASE.md`.
  - Geospatial methodology in `docs/GEOSPATIAL.md`.
  - Verification confirmed via automated fresh clone in `/tmp/nirvyx-test-clone`.
