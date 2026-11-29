# NIRVYX Setup & Troubleshooting Guide

Comprehensive guide for local setup, development, database migrations, sample data generation, testing, and troubleshooting across **macOS** and **Windows**.

> **Verification Note:** All macOS commands documented in this guide have been actively executed and verified in the project environment. Windows PowerShell commands are provided with equivalent syntax and are marked *(Untested on Windows)* per project guidelines.

---

## 1. System Prerequisites

| Dependency | Required Version | Verification Command | Notes |
|---|---|---|---|
| **Python** | 3.11 or 3.12 | `python3 --version` | Python 3.12 recommended. Python 3.13 not yet supported by all geospatial wheels. |
| **Node.js** | 24 LTS (>= 24.15.0) | `node --version` | Required for frontend build and Vitest runner. |
| **npm** | >= 10.0.0 | `npm --version` | Bundled with Node.js LTS. |
| **Docker** | Docker Desktop (v24+) | `docker --version` | Required to run PostgreSQL 16 + PostGIS 3.4 container. |
| **Docker Compose**| v2+ | `docker compose version` | Built into modern Docker Desktop. |
| **Git** | >= 2.30 | `git --version` | Version control. |

---

## 2. Step-by-Step Installation

### Step 2.1: Clone Repository

#### macOS (zsh / bash)
```bash
git clone https://github.com/arshverma/System-and-Methods-of-Intelligent-Disaster-Assistance-and-Community-Safety.git nirvyx
cd nirvyx
```

#### Windows (PowerShell) *(Untested on Windows)*
```powershell
git clone https://github.com/arshverma/System-and-Methods-of-Intelligent-Disaster-Assistance-and-Community-Safety.git nirvyx
cd nirvyx
```

---

### Step 2.2: Python Virtual Environment Setup

#### macOS (zsh / bash)
```bash
# Create virtual environment using Python 3.11 or 3.12
python3 -m venv venv

# Activate virtual environment
source venv/bin/activate

# Upgrade pip and packaging tools
pip install --upgrade pip setuptools wheel

# Install core runtime dependencies
pip install -r requirements.txt

# Install development, testing, and linting tools
pip install -r requirements-dev.txt
```

#### Windows (PowerShell) *(Untested on Windows)*
```powershell
# Create virtual environment
python -m venv venv

# Activate virtual environment (if execution policy permits)
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope Process
.\venv\Scripts\Activate.ps1

# Upgrade pip
python -m pip install --upgrade pip setuptools wheel

# Install requirements
pip install -r requirements.txt
pip install -r requirements-dev.txt
```

---

### Step 2.3: Environment Configuration (`.env`)

Copy `.env.example` to `.env` at the repository root:

#### macOS
```bash
cp .env.example .env
```

#### Windows *(Untested on Windows)*
```powershell
Copy-Item .env.example .env
```

Review key configuration variables in `.env`:

```env
# General
ENVIRONMENT=development
DEBUG=True

# Server Bindings
BACKEND_HOST=0.0.0.0
BACKEND_PORT=8000
ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173

# Storage & Processing Limits
STORAGE_DIR=results
MAX_UPLOAD_MB=200
MAX_PIXELS=25000000

# Inference Engine Mode: 'real' (requires checkpoints) or 'mock' (offline testing)
MODEL_MODE=mock
MODEL_DEVICE=cpu

# Database URLs (PostgreSQL 16 + PostGIS 3.4)
DATABASE_URL=postgresql+psycopg2://disaster_user:disaster_password_change_me@127.0.0.1:5432/disaster_db
TEST_DATABASE_URL=postgresql+psycopg2://disaster_user:disaster_password_change_me@127.0.0.1:5432/disaster_test_db
```

> [!IMPORTANT]
> Never commit `.env` or production credentials to git. The `.gitignore` file strictly excludes `.env` and `.env.local`.

---

### Step 2.4: Database Setup & Migrations

NIRVYX uses Docker Compose to manage PostgreSQL 16 with the PostGIS 3.4 spatial extension.

#### 1. Start Database Container

Ensure Docker Desktop is running, then start the PostGIS container:

```bash
docker compose up -d db
```
*(Windows PowerShell equivalent: `docker compose up -d db` — Untested on Windows)*

Verify the container is healthy:
```bash
docker compose ps
```
You should see `nirvyx-postgis` with status `Up (healthy)` mapping port `127.0.0.1:5432->5432/tcp`.

#### 2. Run Database Migrations

Apply Alembic migrations to create tables (`assessments`, `datasets`, `models`, `geo_features`, `exposure_results`, `exposure_layer_summaries`), spatial indexes, and foreign keys:

```bash
alembic upgrade head
```
*(Windows PowerShell equivalent: `alembic upgrade head` — Untested on Windows)*

Verify migration status:
```bash
alembic current
```

---

### Step 2.5: Frontend Setup

#### macOS & Windows
```bash
cd frontend

# Install Node dependencies
npm install

# Create frontend environment file
cp .env.example .env
```
*(Windows PowerShell equivalent for copy: `Copy-Item .env.example .env` — Untested on Windows)*

Return to repository root:
```bash
cd ..
```

---

## 3. Generating Sample Datasets

NIRVYX includes helper scripts to generate synthetic satellite rasters and OpenStreetMap reference layers for local development and offline testing:

```bash
# Generate synthetic 2-band Flood SAR GeoTIFF, 14-band Landslide GeoTIFF, and 14-channel HDF5 patch
python scripts/make_sample_inputs.py

# Generate synthetic OpenStreetMap GeoJSON reference layers (roads, buildings, settlements)
python scripts/make_sample_osm.py
```
*(Windows PowerShell equivalent: run using active python venv — Untested on Windows)*

Generated files are saved to:
- `data/raw/samples/sample_flood_bhopal_utm.tif` (2-band VV/VH GeoTIFF in EPSG:32643)
- `data/raw/samples/sample_landslide_14band.tif` (14-band GeoTIFF in EPSG:32643)
- `data/raw/samples/sample_landslide4sense_patch.h5` (128×128×14 HDF5 patch)
- `data/raw/osm/*.geojson` (Synthetic reference layers for roads, buildings, settlements)

---

## 4. Running the Platform

Run backend and frontend in separate terminal windows:

### Terminal 1: FastAPI Backend
Always launch the backend from the **repository root**:

#### macOS (zsh / bash)
```bash
source venv/bin/activate
uvicorn backend.app.main:app --reload --port 8000
```

#### Windows (PowerShell) *(Untested on Windows)*
```powershell
.\venv\Scripts\Activate.ps1
uvicorn backend.app.main:app --reload --port 8000
```

Access API services:
- **Interactive Swagger UI:** [http://localhost:8000/docs](http://localhost:8000/docs)
- **ReDoc Documentation:** [http://localhost:8000/redoc](http://localhost:8000/redoc)
- **Health Endpoint:** [http://localhost:8000/api/health](http://localhost:8000/api/health)
- **System Diagnostics:** [http://localhost:8000/api/system/info](http://localhost:8000/api/system/info)

### Terminal 2: React Dashboard
Launch the frontend from `frontend/`:

```bash
cd frontend
npm run dev
```

Open your browser to:
- **NIRVYX Dashboard:** [http://localhost:5173](http://localhost:5173)

---

## 5. Running Tests & Quality Verification

### 5.1 Backend Test Suite (Pytest)
Runs 49 unit and integration tests including PostGIS spatial tests and pipeline executions:

```bash
REQUIRE_DB=1 pytest --cov=backend
```
*(Windows PowerShell equivalent: `$env:REQUIRE_DB="1"; pytest --cov=backend` — Untested on Windows)*

### 5.2 System End-to-End Smoke Test
Automated 6-phase validation testing live APIs, predictions, layer imports, exposure analysis, and negative error cases:

```bash
python scripts/smoke_test.py
```

### 5.3 Frontend Quality Suite
Runs ESLint, TypeScript compiler check (`tsc -b`), 19 Vitest component tests, and Vite production bundle build:

```bash
cd frontend && npm run lint && npm run typecheck && npm test && npm run build
```

### 5.4 Code Formatting & Pre-Commit
```bash
ruff check .
ruff format --check .
pre-commit run --all-files
```

---

## 6. Troubleshooting

### 6.1 Docker Daemon Not Running
- **Symptom:** `dial unix /var/run/docker.sock: connect: no such file or directory` or `error during connect: This error may indicate that the docker daemon is not running.`
- **Cause:** Docker Desktop is not launched.
- **Resolution:**
  - **macOS:** Open Docker from Applications (`open -a Docker`) and wait until the status bar whale icon shows "Engine running".
  - **Windows:** Launch Docker Desktop from the Start menu. Verify by running `docker ps`.

### 6.2 Port Already in Use (8000 or 5432)
- **Symptom:** `[Errno 48] Address already in use` or `bind: address already in use`.
- **Resolution:**
  - Find process on port 8000:
    ```bash
    # macOS / Linux
    lsof -i :8000
    kill -9 <PID>

    # Windows PowerShell (Untested on Windows)
    Get-NetTCPConnection -LocalPort 8000 | Select-Object OwningProcess
    Stop-Process -Id <PID> -Force
    ```
  - For port 5432 (PostgreSQL): check if a local native PostgreSQL instance is conflicting with Docker:
    ```bash
    # macOS Homebrew Postgres
    brew services stop postgresql@16
    ```

### 6.3 Database Unavailable (HTTP 503)
- **Symptom:** API returns `{"error": {"code": "DATABASE_UNAVAILABLE", ...}}`.
- **Cause:** Docker container is stopped or `DATABASE_URL` in `.env` is incorrect.
- **Resolution:**
  1. Check container: `docker compose ps`
  2. If stopped, restart: `docker compose up -d db`
  3. Verify connection:
     ```bash
     python -c "from backend.app.database.session import check_db_connectivity, get_settings; print(check_db_connectivity(get_settings().DATABASE_URL))"
     ```

### 6.4 Model Unavailable (HTTP 503)
- **Symptom:** `POST /api/flood/predict` returns `503 MODEL_UNAVAILABLE: FLOOD_CHECKPOINT_PATH is not configured.`
- **Cause:** The system is set to `MODEL_MODE=real`, but real model weights have not been supplied yet.
- **Resolution:** For local offline development and testing, switch to mock mode in `.env`:
  ```env
  MODEL_MODE=mock
  ```
  Restart `uvicorn`. In mock mode, predictions complete deterministically and report `is_mock=True`.

### 6.5 GDAL / Rasterio Installation Issues
- **Symptom:** `ModuleNotFoundError: No module named 'rasterio'` or wheel build failure during `pip install`.
- **Resolution:**
  - Always use Python 3.11 or 3.12 (binary wheels are pre-compiled for both macOS ARM64 and Windows x64).
  - Ensure pip is upgraded: `pip install --upgrade pip`.
  - On macOS, install GDAL via Homebrew if building from source: `brew install gdal`.

### 6.6 CORS Errors in Browser Console
- **Symptom:** `Access to XMLHttpRequest at 'http://127.0.0.1:8000' from origin 'http://localhost:5173' has been blocked by CORS policy`.
- **Resolution:** Ensure `ALLOWED_ORIGINS` in `.env` contains both `http://localhost:5173` and `http://127.0.0.1:5173`. Restart the backend server after modifying `.env`.
