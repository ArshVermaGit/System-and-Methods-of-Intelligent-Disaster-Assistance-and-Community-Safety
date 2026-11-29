# NIRVYX Backend Services (FastAPI)

FastAPI-powered REST APIs for satellite hazard inference, geospatial exposure analysis, spatial data persistence, and interactive map serving.

---

## 1. Directory Structure

```
backend/
├── main.py                     # Compatibility shim (from backend.app.main import app)
├── requirements.txt            # Points to -r ../requirements.txt
└── app/
    ├── __init__.py
    ├── main.py                 # FastAPI application factory, CORS, routes, error handlers
    ├── core/
    │   ├── config.py           # Pydantic Settings singleton (loads root .env)
    │   ├── errors.py           # Standardized AppError hierarchy and response envelopes
    │   └── logging.py          # Structured application logger
    ├── database/
    │   ├── models.py           # SQLAlchemy 2 & GeoAlchemy2 ORM models (SRID 4326)
    │   ├── repository.py       # CRUD operations, spatial serialization, pagination
    │   └── session.py          # Database engine, connection pooling, session generator
    ├── routes/
    │   ├── health.py           # GET /api/health and legacy root endpoints
    │   ├── system.py           # GET /api/system/info diagnostic payload
    │   ├── predict.py          # POST /api/flood/predict, POST /api/landslide/predict
    │   ├── assessments.py      # History, asset downloads (overlay.png, mask.geojson), exposure
    │   └── layers.py           # GET/POST /api/layers, spatial bbox querying
    ├── schemas/                # Pydantic v2 request and response contracts
    └── services/
        ├── contracts.py        # Model return dictionary contract validator
        ├── input_validation.py # Rasterio/h5py dimensions, channels, CRS, NaN validation
        ├── storage.py          # Safe filenames, 64KB chunked streaming upload, SHA-256
        ├── mock_predictors.py  # Deterministic mock inference engines (MODEL_MODE=mock)
        ├── flood_service.py    # Flood model loader, adapter, and pipeline orchestrator
        ├── landslide_service.py# Landslide model loader, adapter, and pipeline orchestrator
        └── geospatial/
            ├── outputs.py      # EPSG:3857 RGBA overlay rendering and EPSG:4326 polygonization
            ├── exposure.py     # Local projected UTM metric exposure intersection engine
            └── layers.py       # Reference layer validation, PostGIS batch upsert, bbox query
```

---

## 2. Running the Backend

Always execute backend commands from the **repository root**:

```bash
# Activate virtual environment
source venv/bin/activate  # On Windows: venv\Scripts\activate

# Start Uvicorn development server
uvicorn backend.app.main:app --reload --port 8000
```

### API Documentation
- **Swagger UI:** [http://localhost:8000/docs](http://localhost:8000/docs)
- **ReDoc:** [http://localhost:8000/redoc](http://localhost:8000/redoc)
- **OpenAPI JSON:** [`docs/openapi.json`](../docs/openapi.json)

---

## 3. Running Backend Tests & Quality Checks

```bash
# Run full pytest suite with PostGIS database and statement coverage
REQUIRE_DB=1 pytest --cov=backend

# Run system end-to-end smoke test against running server
python scripts/smoke_test.py

# Linting and formatting
ruff check backend/
ruff format --check backend/
```

---

## 4. Documentation Links

- [System Architecture](../docs/ARCHITECTURE.md)
- [API Reference](../docs/API.md)
- [Setup & Troubleshooting](../docs/SETUP.md)
- [Database Schema & Migrations](../docs/DATABASE.md)
- [Geospatial & Exposure Methodology](../docs/GEOSPATIAL.md)
- [Model Integration Contracts](../docs/MODEL_INTEGRATION.md)
