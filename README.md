# System and Methods of Intelligent Disaster Assistance and Community Safety

**An Engineering Project in Community Service — Phase I**
VIT Bhopal University, Bhopal, Madhya Pradesh – 466114

B.Tech in Computer Science and Engineering

> **Status:** Functional full-stack implementation. The platform includes a FastAPI backend, PostgreSQL/PostGIS spatial database, React + TypeScript dashboard with an interactive Leaflet GIS map, and a geospatial hazard exposure engine. Machine learning pipelines are implemented and verified in mock mode; real model weights are pending delivery from model owners (Ayush Gupta: Flood Sen1Floods11, Akshay Ujjwal: Landslide Landslide4Sense) in Step 11. Overlap with hazard regions indicates potential exposure only; this platform does not forecast future events and does not replace official disaster management or meteorological warning authorities.

---

## Overview

**NIRVYX** is an end-to-end disaster assessment and community safety platform for flood inundation and landslide susceptibility analysis. It ingests dual-polarisation Sentinel-1 SAR imagery and 14-band optical/terrain rasters, performs pixel-level hazard segmentation, computes metric exposure across settlements and critical infrastructure (roads, buildings, public facilities from OpenStreetMap), and visualises results on an interactive GIS map.

```mermaid
flowchart LR
    A["Raw Satellite Rasters\n(S1 SAR / S2 MSI / Terrain)"] --> B["FastAPI Backend\n(Validation & Pipeline Engine)"]
    B --> C["ML Inference Engine\n(Flood & Landslide Predictors)"]
    C --> D["PostGIS Spatial Database\n(Assessments, Footprints & Logs)"]
    C --> E["Geospatial Engine\n(UTM Reprojection & GeoJSON Mask)"]
    E --> F["Exposure Analysis Engine\n(OSM Infrastructure Intersect)"]
    F --> D
    D --> G["Interactive GIS Map\n(React + Leaflet Dashboard)"]
```

---

## Objectives

- Organise reliable disaster-related satellite and terrain datasets with documented provenance
- Implement flood-water (Sen1Floods11) and landslide (Landslide4Sense) segmentation pipelines
- Analyse terrain characteristics, slope, and hydrological context
- Compute potential exposure of settlements, road networks, and public buildings
- Provide a robust geospatial backend, PostGIS spatial database, and interactive mapping UI
- Evaluate model and pipeline accuracy using standard metrics (IoU, F1, Precision, Recall)

---

## System Architecture

NIRVYX is engineered as a decoupled, multi-tier full-stack system:

1. **Frontend Tier (`frontend/`):** React 19 + TypeScript single-page application built with Vite. Implements Leaflet interactive GIS mapping (`MapPage.tsx`), raster image overlays with opacity controls, vector GeoJSON mask polygons, exposed infrastructure highlights, live backend health monitoring, assessment history with filters, and diagnostic reporting.
2. **API Tier (`backend/app/routes/`):** FastAPI application providing REST endpoints for raster upload and inference (`/api/flood/predict`, `/api/landslide/predict`), assessment history and GIS asset downloads (`/api/assessments`), reference layer queries with spatial bounding boxes (`/api/layers`), and system diagnostics (`/api/system/info`).
3. **Services Tier (`backend/app/services/`):** Separate pipelines for flood and landslide models, raster format validation (`input_validation.py`), streaming upload handling with size limits (`storage.py`), deterministic mock predictors (`mock_predictors.py`), and model contract enforcement (`contracts.py`).
4. **Geospatial & Exposure Engine (`backend/app/services/geospatial/`):** Projected local UTM coordinate transformations (`estimate_utm_crs()`), Web Mercator (EPSG:3857) raster overlay rendering, vector polygonization with Shapely, and spatial intersection analysis against OpenStreetMap infrastructure layers.
5. **Persistence Tier (`backend/app/database/`):** PostgreSQL 16 + PostGIS 3.4 managed via SQLAlchemy ORM and Alembic migrations (`001_initial_schema.py`). Stores assessment footprints (`SRID 4326`), uploaded dataset footprints, registered model checkpoints, reference features, and exposure results.

For detailed architecture diagrams, component responsibilities, and data flows, see [Architecture Documentation](docs/ARCHITECTURE.md).

---

## Core Features & UI Walkthrough

| Interface | Capabilities & Features |
|---|---|
| **Operational Dashboard** | Live backend connectivity status, PostGIS database health, inference engine mode, summary assessment counts, and quick actions. |
| **Interactive GIS Map** | Leaflet map with OpenStreetMap tiles, exact raster overlay (`overlay.png`) with opacity slider (10%–100%), vector hazard polygons (`mask.geojson`), highlighted exposed infrastructure, coordinate inspector, and spatial disclaimer. |
| **Flood Assessment** | Sentinel-1 dual-band SAR upload (VV, VH in dB), client and server-side format validation, acquisition timestamp parsing, processing progress bar, and metric inundated area in km². |
| **Landslide Assessment** | 14-band GeoTIFF and 14-channel HDF5 patch upload (B1–B12 Sentinel-2 MSI, B13 slope, B14 DEM), non-georeferenced callout, and susceptibility summary. |
| **Assessment History** | Searchable and paginated historical logs, hazard type filtering (`flood`, `landslide`), execution status filter, mock status badges, and deep links to map and details. |
| **Exposure Analysis** | Assessment selector, layer checkboxes (`roads`, `buildings`, `settlements`, `admin_boundaries`, `infrastructure`), metric overlap area/length in projected UTM, and GeoJSON export. |
| **System Info & Diagnostics** | Runtime limits (upload size, pixel limits), model engine statuses, sensor input channel specifications, data provenance, and team ownership. |

---

## Data Sources

| Hazard / Module | Source Products | Specifications |
|---|---|---|
| **Flood Inundation** | Sen1Floods11, Sentinel-1 C-SAR | 2-band GeoTIFF (VV, VH backscatter in dB, EPSG:4326/UTM) |
| **Landslide Susceptibility** | Landslide4Sense, Sentinel-2 MSI, ALOS PALSAR | 14-band GeoTIFF or 14-channel HDF5 (B1–B12 optical, B13 slope, B14 DEM) |
| **Reference Exposure** | OpenStreetMap (OSM) via Overpass API | Roads (`LineString`), Buildings (`Polygon`), Settlements (`Point`) in EPSG:4326 |

---

## Tech Stack

- **Frontend:** React 19, TypeScript 5.8, Vite 8, Leaflet 1.9, React-Leaflet 5, Axios
- **Backend:** Python 3.12, FastAPI 0.110, Pydantic 2.6, Uvicorn 0.28
- **Database:** PostgreSQL 16.2, PostGIS 3.4, SQLAlchemy 2, GeoAlchemy2, Alembic
- **Geospatial & ML:** Rasterio 1.3, GDAL, GeoPandas 0.14, Shapely 2.0, PyProj 3.6, NumPy, h5py
- **Tooling & Quality:** Docker, Git, Ruff 0.4, Pre-commit, Pytest 9, Vitest 5, pip-audit, npm audit

---

## Repository Structure

```
├── docs/                 # System architecture, API docs, setup guides, and reports
├── backend/              # FastAPI application, routing, schemas, and services
│   ├── app/
│   │   ├── core/         # Settings, errors, logging
│   │   ├── database/     # SQLAlchemy models, sessions, repositories
│   │   ├── routes/       # Health, system, predict, assessments, layers
│   │   ├── schemas/      # Pydantic request and response contracts
│   │   └── services/     # Flood & landslide services, input validation, geospatial
├── frontend/             # Vite + React + TypeScript interactive GIS dashboard
│   └── src/
│       ├── components/   # UI components (Navbar, Footer, MockBadge, ErrorAlert)
│       ├── pages/        # Dashboard, MapPage, FloodPage, LandslidePage, HistoryPage
│       └── lib/          # API client and error parsing
├── database/             # Alembic migrations, SQL DDL schemas, container init
├── flood/                # Flood preprocessing, model architecture, training (Ayush)
├── landslide/            # Landslide preprocessing, model architecture, training (Akshay)
├── models/               # Model checkpoints (README only, weights excluded from git)
├── results/              # Runtime output artifacts (README only, results excluded from git)
├── data/                 # Raw and interim datasets (README only, data excluded from git)
├── scripts/              # Verification CLI, smoke tests, sample generators, OSM tools
└── tests/                # Backend, database, exposure, pipeline, and frontend tests
```

---

## Quick Start

For complete instructions across macOS and Windows PowerShell, see [Complete Setup Guide](docs/SETUP.md).

### 1. Prerequisites
- **Python:** 3.11 or 3.12
- **Node.js:** 24 LTS (24.15 or newer)
- **Docker:** Docker Desktop with Compose (for PostgreSQL + PostGIS)

### 2. Installation & Database Startup

```bash
# Clone repository
git clone <repository-url>
cd <repository-folder>

# Python environment setup
python3 -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
pip install -r requirements.txt
pip install -r requirements-dev.txt
cp .env.example .env

# Start PostGIS container and run migrations
docker compose up -d db
alembic upgrade head

# Frontend setup
cd frontend
npm install
cp .env.example .env
cd ..
```

### 3. Launch Services

```bash
# Terminal 1: Backend API (port 8000)
uvicorn backend.app.main:app --reload --port 8000

# Terminal 2: Frontend Dashboard (port 5173)
cd frontend && npm run dev
```

Visit [http://localhost:5173](http://localhost:5173) for the dashboard and [http://localhost:8000/docs](http://localhost:8000/docs) for the interactive Swagger API documentation.

### 4. Verification & Testing

```bash
# Backend unit & integration test suite (requires PostGIS container)
REQUIRE_DB=1 pytest --cov=backend

# End-to-end system smoke test
python scripts/smoke_test.py

# Frontend quality checks, test suite, and build
cd frontend && npm run lint && npm run typecheck && npm test && npm run build
```

---

## Documentation Links

- [System Architecture](docs/ARCHITECTURE.md) — Architectural diagrams, data flows, and component responsibilities.
- [Setup & Troubleshooting Guide](docs/SETUP.md) — Comprehensive setup instructions for macOS and Windows PowerShell, test data, mock mode, and troubleshooting.
- [API Reference](docs/API.md) — Full REST API specification with example requests and responses for all endpoints.
- [OpenAPI Specification](docs/openapi.json) — Exported OpenAPI 3.1 schema.
- [Database Guide](docs/DATABASE.md) — PostgreSQL + PostGIS schema, relationships, spatial indexes, and Alembic migrations.
- [Geospatial & Exposure Methodology](docs/GEOSPATIAL.md) — CRS handling, reprojection, exposure calculation algorithms, and OpenStreetMap attribution.
- [Model Integration Contracts](docs/MODEL_INTEGRATION.md) — Prediction contracts and adapter specifications for flood and landslide model owners.
- [System Testing Report](docs/TESTING_REPORT.md) — Complete traceability table, coverage metrics, and security audit results.
- [Deliverables Traceability](docs/DELIVERABLES.md) — Deliverable evidence, implementation status, and file locations.

---

## Limitations

- Segmentation identifies mapped water or landslide areas; it does not forecast future events.
- Rainfall and river-discharge products are estimates with their own latency and coverage limits.
- Geographical overlap indicates **potential exposure**; it does not prove structural building damage or road inaccessibility.
- All outputs require validation against reference data before use.
- The platform does not replace official meteorological, geological, or disaster-management authorities.

---

## Team

| Name | Registration No. | Role & Contribution |
|---|---|---|
| Ayush Gupta | 24BAI10220 | Flood Model Owner (`flood/`), Sen1Floods11 segmentation |
| Arsh Verma | 24BCG10026 | Full-Stack Engineering: Backend, PostGIS DB, Geospatial Engine, Frontend & System Integration |
| Reshabh Lahoti | 24BCE10343 | Environmental Data Analysis & Hydrology |
| Chesta Singh | 24BCE10016 | Data Acquisition & Processing |
| Akshay Ujjwal | 24BSA10374 | Landslide Model Owner (`landslide/`), Landslide4Sense segmentation |

---

## Licence

To be decided by the team.
