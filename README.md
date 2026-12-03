# System and Methods of Intelligent Disaster Assistance and Community Safety

**An Engineering Project in Community Service — Phase I**  
VIT Bhopal University, Bhopal, Madhya Pradesh – 466114  

B.Tech in Computer Science and Engineering

> **Notice:** NIRVYX is a student project at VIT Bhopal University and is not affiliated with or endorsed by any government agency. It identifies surface water in past satellite images, does not forecast future events, and does not replace official warning authorities (NDMA, IMD, CWC, GSI, or State Disaster Management Authorities).

---

## Overview

**NIRVYX** is a disaster information and satellite surface-water observation platform focused on three public views: **Home**, **Flood**, and **Landslide**.

- **Official alerts:** Fetches live Common Alerting Protocol (CAP 1.2) alerts from the NDMA SACHET RSS feed with ETag caching and explicit unavailability reporting.
- **Flood observations:** Uses dual-polarisation Sentinel-1 SAR imagery (`VV`, `VH` backscatter in dB) segmented by Ayush Gupta's U-Net model (`flood/`), separated against the EC JRC/Google Global Surface Water permanent water baseline (1984–2021, Pekel et al. 2016).
- **Landslide status:** Landslide detection (`landslide/`) remains disconnected pending checkpoint verification and publishes no automated predictions; official GSI Bhusanket links and NDMA safety guidance are shown instead.
- **Offline safety & helplines:** Verified emergency helplines and summarised NDMA/IMD safety guidance are bundled in static frontend JSON (`frontend/src/data/officialInfo.json`).
- **Read-only public API:** All HTTP endpoints are strictly read-only (`GET`). Observations are ingested, reviewed, and published locally via `scripts/publish_observation.py`.

---

## Repository Structure

```
├── backend/              # Read-only FastAPI backend & ML/geospatial pipelines
│   └── app/
│       ├── core/         # Settings, error handlers, rate limiting, monitored areas
│       ├── database/     # SQLAlchemy models, PostGIS session, repository
│       ├── routes/       # health, assessments, satellite areas, official SACHET alerts
│       ├── schemas/      # Pydantic response contracts
│       └── services/     # Flood/landslide services, JRC permanent water, CDSE, SACHET
├── frontend/             # React 19 + TypeScript + Vite frontend (Home, Flood, Landslide)
│   └── src/
│       ├── components/   # Layout, Navbar, Footer, HazardMap, AssessmentResultView
│       ├── data/         # Static verified helplines & safety guidance (officialInfo.json)
│       ├── pages/        # HomePage, FloodPage, LandslidePage
│       └── lib/          # Read-only API client & IST date formatting
├── database/             # Alembic migrations & PostGIS init scripts
├── flood/                # Flood preprocessing, U-Net model, inference (Ayush Gupta)
├── landslide/            # Landslide module placeholder (Akshay Ujjwal)
├── models/               # Local model checkpoints (excluded from git)
├── results/              # Processed assessment outputs (excluded from git)
├── scripts/              # Local CLI tools (`publish_observation.py`, `fetch_satellite_job.py`, etc.)
└── tests/                # Pytest & Vitest suites
```

---

## Quick Start

### 1. Prerequisites
- **Python:** 3.11 or 3.12 (`venv/` at repo root)
- **Node.js:** 24 LTS (`>= 24.15.0`)
- **Docker:** Docker Desktop with Compose (for PostgreSQL 16 + PostGIS 3.4)

### 2. Installation & Database Startup

```bash
python3 -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
pip install -r requirements.txt
pip install -r requirements-dev.txt
cp .env.example .env

docker compose up -d db
alembic upgrade head

cd frontend
npm install
cp .env.example .env
cd ..
```

### 3. Launch Services

```bash
# Terminal 1: Backend API (port 8000)
uvicorn backend.app.main:app --reload --port 8000

# Terminal 2: Frontend (port 5173)
cd frontend && npm run dev
```

---

## Publishing Flood Observations (Local CLI)

Because all public HTTP endpoints are read-only, flood scenes are ingested, processed, reviewed, and published using the local CLI script `scripts/publish_observation.py` (never exposed over HTTP):

```bash
# 1. Import and run flood segmentation on a 2-band Sentinel-1 GeoTIFF (VV, VH in dB)
#    New observations are saved with publication_status='pending_review'.
python scripts/publish_observation.py import \
  --file path/to/sentinel1_scene.tif \
  --source-name "Copernicus Sentinel-1 Bhopal" \
  --acquisition-time "2026-08-14T06:30:00Z" \
  --area-id bhopal

# 2. List pending observations for review
python scripts/publish_observation.py list --status pending_review

# 3. Inspect full summary metrics and output paths for a scene
python scripts/publish_observation.py inspect --id <assessment-uuid>

# 4. Publish the reviewed observation to the public API & UI
python scripts/publish_observation.py publish --id <assessment-uuid>

# (Optional) Withdraw a published observation
python scripts/publish_observation.py withdraw --id <assessment-uuid>
```

For automated Copernicus Data Space Sentinel-1 polling (when `COPERNICUS_CLIENT_ID`, `COPERNICUS_CLIENT_SECRET`, `COPERNICUS_BACKSCATTER_VERIFIED=True`, and `SATELLITE_AUTOMATION_ENABLED=True` are set):

```bash
python scripts/fetch_satellite_job.py --days-back 7 --max-scenes 2
```

---

## Verification & Testing

```bash
# Python lint, format, and test suite
ruff check .
ruff format --check .
REQUIRE_DB=1 pytest

# Frontend lint, typecheck, tests, and build
cd frontend && npm run lint && npm run typecheck && npm test && npm run build
```

---

## Limitations

- Segmentation identifies surface water in past satellite images; it does not forecast future events.
- C-band SAR can miss water under dense vegetation or between closely spaced buildings, and smooth dry surfaces or radar shadow can resemble water.
- Missing or outdated satellite observations never mean an area is safe.
- The platform does not replace official meteorological, geological, or disaster-management authorities.

---

## Team

| Name | Registration No. | Role & Contribution |
|---|---|---|
| Ayush Gupta | 24BAI10220 | Flood Model Owner (`flood/`), Sen1Floods11 segmentation |
| Arsh Verma | 24BCG10026 | Backend, PostGIS DB, Geospatial Engine, Frontend & Integration |
| Reshabh Lahoti | 24BCE10343 | Environmental Data Analysis & Hydrology |
| Chesta Singh | 24BCE10016 | Data Acquisition & Processing |
| Akshay Ujjwal | 24BSA10374 | Landslide Model Owner (`landslide/`), Landslide4Sense segmentation |
