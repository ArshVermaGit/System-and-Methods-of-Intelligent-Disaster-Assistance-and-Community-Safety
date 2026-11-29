# System and Methods of Intelligent Disaster Assistance and Community Safety

**An Engineering Project in Community Service — Phase I**
VIT Bhopal University, Bhopal, Madhya Pradesh – 466114

B.Tech in Computer Science and Engineering

> **Status:** Under development. Features listed as planned are not yet implemented, and no model performance results are reported until experiments are complete. This project supports preparedness and decision-making and does not replace official disaster-management or warning authorities.

---

## Overview

A geographical platform for flood and landslide risk assessment. It brings together historical disaster records, satellite imagery, rainfall, river discharge and terrain data into one map-based dashboard, and links hazard outputs to nearby settlements and infrastructure.

## Objectives

- Organise reliable disaster-related datasets with documented provenance
- Develop flood-water and landslide segmentation modules
- Analyse rainfall, river discharge and terrain characteristics
- Assess exposure of settlements, roads and public facilities
- Provide a backend, geospatial database and interactive dashboard
- Evaluate components with standard metrics (Precision, Recall, F1, IoU, Dice)

## Data Sources

| Hazard | Sources |
|---|---|
| Flood | Sen1Floods11, Sentinel-1, Global Flood Database, GPM IMERG, GloFAS |
| Landslide | Landslide4Sense, Sentinel-2, SRTM DEM |
| Exposure | OpenStreetMap |

## Tech Stack

- **Frontend:** React, TypeScript, MapLibre GL JS / Leaflet
- **Backend:** Python, FastAPI, Pydantic
- **Database:** PostgreSQL, PostGIS
- **ML / Geospatial:** PyTorch, scikit-learn, Rasterio, GDAL, GeoPandas
- **Tooling:** Git, Docker, DVC

## Repository Structure

```
├── docs/          # research, architecture, reports
├── data/          # raw, interim, processed, metadata (DVC-managed)
├── flood/         # flood preprocessing, models, evaluation
├── landslide/     # landslide preprocessing, models, evaluation
├── backend/       # FastAPI services
├── frontend/      # React dashboard
├── database/      # schema and migrations
├── models/        # model checkpoints (not in git)
├── results/       # runtime assessment outputs (not in git)
├── tests/
└── scripts/
```

## Getting Started

### Prerequisites

- **Python:** 3.11 or 3.12
- **Node.js:** 24 LTS (24.15 or newer)
- **Docker:** Docker Desktop with Compose (for PostgreSQL 16 + PostGIS 3.4)

### 1. Clone & Python Environment

```bash
git clone <repository-url>
cd <repository-folder>
python3 -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
pip install -r requirements.txt
pip install -r requirements-dev.txt   # Development, testing, and linting
cp .env.example .env                  # Configure local credentials; never commit .env
```

### 2. Database (PostgreSQL + PostGIS)

```bash
# Start PostGIS container in background
docker compose up -d db

# Run Alembic migrations to create tables and spatial indexes
alembic upgrade head
```

### 3. Frontend Setup

```bash
cd frontend
npm install
cp .env.example .env
cd ..
```

### 4. Running the Application

```bash
# Terminal 1: Backend API (runs from repository root, port 8000)
uvicorn backend.app.main:app --reload --port 8000

# Terminal 2: Frontend Dashboard (port 5173)
cd frontend && npm run dev
```

The dashboard will be available at [http://localhost:5173](http://localhost:5173) and the API docs at [http://localhost:8000/docs](http://localhost:8000/docs).

### 5. Running Verification & Tests

```bash
# Backend code quality and style checks
ruff check .
ruff format --check .

# Backend test suite with coverage (requires running database)
REQUIRE_DB=1 pytest --cov=backend

# End-to-end system smoke test
python scripts/smoke_test.py

# Frontend quality checks, test suite, and production build
cd frontend && npm run lint && npm run typecheck && npm test && npm run build
```

## Limitations

- Segmentation identifies mapped water or landslide areas; it does not forecast future events.
- Rainfall and river-discharge products are estimates with their own latency and coverage limits.
- All outputs require validation against reference data before use.

## Team

| Name | Registration No. |
|---|---|
| Ayush Gupta | 24BAI10220 |
| Arsh Verma | 24BCG10026 |
| Reshabh Lahoti | 24BCE10343 |
| Chesta Singh | 24BCE10016 |
| Akshay Ujjwal | 24BSA10374 |

## Licence

To be decided by the team.
