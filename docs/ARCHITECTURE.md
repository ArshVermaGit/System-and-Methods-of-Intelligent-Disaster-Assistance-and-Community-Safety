# NIRVYX System Architecture

Architecture specification, component responsibilities, data flows, and design principles for the NIRVYX disaster assessment platform.

---

## 1. High-Level System Architecture

NIRVYX is engineered as a decoupled, multi-tier system with clear separation of concerns across presentation, routing, machine learning inference, geospatial analysis, and spatial persistence.

```mermaid
flowchart TD
    subgraph Client["Client Tier (React 19 + TypeScript)"]
        UI["React Dashboard\n(Vite 8)"]
        Map["Interactive GIS Map\n(Leaflet 1.9 + React-Leaflet)"]
        Forms["Upload Forms\n(Flood SAR / Landslide MSI)"]
        APIClient["API Client & Error Parser\n(Axios)"]
        UI --> APIClient
        Map --> APIClient
        Forms --> APIClient
    end

    subgraph API["API Gateway & Routing Tier (FastAPI)"]
        RouterHealth["Health & System Routes\n(/api/health, /api/system/info)"]
        RouterPredict["Prediction Routes\n(/api/flood/predict, /api/landslide/predict)"]
        RouterAssessments["Assessments & Asset Routes\n(/api/assessments, overlay.png, mask.geojson)"]
        RouterLayers["Reference Layer Routes\n(/api/layers, bbox queries)"]
        Middleware["CORS Middleware &\nGlobal Error Handlers"]
    end

    APIClient -->|HTTP / JSON / Multipart| Middleware
    Middleware --> RouterHealth
    Middleware --> RouterPredict
    Middleware --> RouterAssessments
    Middleware --> RouterLayers

    subgraph Services["Service & Domain Tier"]
        Storage["Storage Service\n(Safe Paths, Streaming 64KB, Hashes)"]
        Validation["Input Validation Service\n(Dimensions, Channels, CRS, NaN)"]
        Contracts["Model Contracts Validator\n(validate_predictor_output)"]
        FloodSvc["Flood Service\n(Lazy Loader & Adapter)"]
        LandslideSvc["Landslide Service\n(Lazy Loader & Adapter)"]
    end

    RouterPredict --> Storage
    RouterPredict --> Validation
    RouterPredict --> FloodSvc
    RouterPredict --> LandslideSvc

    subgraph Models["Machine Learning Inference Tier"]
        FloodModel["Flood Predictor\n(Sen1Floods11 / mock-0)"]
        LandslideModel["Landslide Predictor\n(Landslide4Sense / mock-0)"]
    end

    FloodSvc --> Contracts --> FloodModel
    LandslideSvc --> Contracts --> LandslideModel

    subgraph Geospatial["Geospatial & Exposure Engine"]
        Outputs["GIS Output Generator\n(EPSG:3857 RGBA Overlay, EPSG:4326 GeoJSON)"]
        ExposureEngine["Exposure Analysis Engine\n(UTM Projected CRS, Metric Area/Length)"]
    end

    FloodSvc --> Outputs
    LandslideSvc --> Outputs
    RouterAssessments --> ExposureEngine

    subgraph Persistence["Persistence Tier (PostgreSQL 16 + PostGIS 3.4)"]
        Repo["SQLAlchemy 2 Repository\n(CRUD, Filters, Spatial Serialization)"]
        PostGIS[("PostGIS Spatial DB\nSRID 4326 Geometries & GiST Indexes")]
        Alembic["Alembic Migrations\n(001_initial_schema.py)"]
    end

    RouterAssessments --> Repo
    RouterLayers --> Repo
    ExposureEngine --> Repo
    Repo --> PostGIS
    Alembic -.-> PostGIS

    Outputs -->|overlay.png / mask.geojson| Map
    ExposureEngine -->|ExposureReport & GeoJSON| UI
```

---

## 2. End-to-End Data Flow

The sequence below illustrates a complete assessment lifecycle: from raster upload to inference, mask generation, PostGIS persistence, exposure calculation, and interactive Leaflet map rendering.

```mermaid
sequenceDiagram
    autonumber
    actor User as Operator / Analyst
    participant Frontend as React Dashboard / Map
    participant API as FastAPI Backend
    participant Storage as Storage & Validation
    participant Model as ML Predictor (Flood / Landslide)
    participant Geo as Geospatial Engine
    participant DB as PostGIS Database

    User->>Frontend: Select GeoTIFF & Click Assess Hazard
    Frontend->>API: POST /api/flood/predict (multipart/form-data)

    API->>Storage: Stream file & validate (Size <= 200MB, SHA-256)
    API->>Storage: Validate raster headers (Channels, CRS, Dimensions <= 25M px)

    API->>DB: INSERT into assessments (status = 'processing')

    API->>Model: predict(image_array, threshold = 0.5)
    Model-->>API: {probability: ndarray, mask: ndarray, metadata: dict}
    API->>API: validate_predictor_output (Check shapes, [0, 1] bounds)

    API->>Geo: Generate GIS Outputs (mask.tif, probability.tif)
    Geo->>Geo: Reproject mask to EPSG:3857 & render transparent overlay.png
    Geo->>Geo: Polygonize mask into EPSG:4326 GeoJSON
    Geo->>Geo: Estimate local UTM zone & calculate metric hazard area (m²)

    API->>DB: UPDATE assessments (status = 'completed', summary, overlay_bounds)
    API-->>Frontend: 201 Created (Assessment Object with asset links)

    Frontend->>API: POST /api/assessments/{id}/exposure
    API->>DB: SELECT reference features inside footprint (roads, buildings, etc.)
    API->>Geo: Compute spatial intersection in projected UTM CRS
    Geo->>DB: INSERT exposure_results & exposure_layer_summaries
    API-->>Frontend: 200 OK (ExposureReport)

    Frontend->>API: GET /api/assessments/{id}/overlay.png
    API-->>Frontend: 200 OK (image/png)
    Frontend->>User: Display Leaflet map with exact overlay, polygons & exposed features
```

---

## 3. Tier Responsibilities

### 3.1 Presentation Tier (`frontend/`)
- Single-page application using **React 19**, **TypeScript 5.8**, and **Vite 8**.
- **Interactive GIS Map (`MapPage.tsx`):** Leaflet 1.9 map with OpenStreetMap base tiles, metric scale, coordinate inspector, transparent raster `ImageOverlay` passing exact `overlay_bounds`, vector hazard mask polygons, and highlighted exposed features.
- **Prediction Forms (`FloodPage.tsx`, `LandslidePage.tsx`):** File drag-and-drop, format validation, upload progress monitoring, and result presentation.
- **Operational Dashboard (`Dashboard.tsx`):** Real-time backend connection status, database health, inference mode, and summary statistics.
- **Assessment History (`HistoryPage.tsx`, `AssessmentDetailPage.tsx`):** Historical record browsing with hazard and status filtering, paginated browsing, and direct asset downloads.
- **Exposure Analysis (`ExposurePage.tsx`):** Interactive layer checkboxes, metric overlap tables, and GeoJSON export.

### 3.2 Routing & Gateway Tier (`backend/app/routes/`)
- **FastAPI 0.110** with Pydantic v2 schema validation.
- Routes:
  - `health.py`: `/api/health`, legacy endpoints.
  - `system.py`: `/api/system/info`.
  - `predict.py`: `/api/flood/predict`, `/api/landslide/predict`.
  - `assessments.py`: `/api/assessments`, detail, asset downloads, exposure analysis.
  - `layers.py`: `/api/layers`, spatial bounding box queries.
- Strict CORS configuration from `settings.ALLOWED_ORIGINS` (`allow_credentials=False`).
- Global error envelope handling (`AppError` hierarchy).

### 3.3 Service & Preprocessing Tier (`backend/app/services/`)
- **Input Validation (`input_validation.py`):** Opens rasters with Rasterio/h5py, inspects dimensions against `MAX_PIXELS` before reading pixel arrays, converts nodata to NaN, requires CRS for flood, and validates 14-band optical/terrain inputs for landslide.
- **Storage Service (`storage.py`):** Streaming upload writer enforcing `MAX_UPLOAD_MB` with 64KB chunks, SHA-256 computation on the fly, and isolated destination paths (`uploads/dataset_{uuid}.ext`).
- **Contract Enforcement (`contracts.py`):** Verifies that predictor return dictionaries conform to shape, dtype, and numeric range contracts.
- **Prediction Services (`flood_service.py`, `landslide_service.py`):** Thread-safe lazy loading of model weights and adapters.

### 3.4 Geospatial & Exposure Engine (`backend/app/services/geospatial/`)
- **Projection Management (`outputs.py`):** Reprojects hazard masks to Web Mercator (EPSG:3857) with nearest-neighbour resampling; computes exact four-corner `overlay_bounds` in EPSG:4326 for Leaflet.
- **Vector Mask Generation:** Polygonizes binary masks into EPSG:4326 GeoJSON polygons using Shapely.
- **Exposure Engine (`exposure.py`):** Identifies overlapping OpenStreetMap reference infrastructure (roads, buildings, settlements, admin boundaries, infrastructure). Converts geometries to local projected UTM CRS (`estimate_utm_crs()`) for accurate metric area (m²) and length (meters) calculations. Excludes touching-only contacts and accurately reports `no_data` status for unpopulated layers.

### 3.5 Spatial Persistence Tier (`backend/app/database/`)
- **PostgreSQL 16.2** with **PostGIS 3.4** spatial extension.
- **SQLAlchemy 2** ORM models with **GeoAlchemy2** spatial geometry types.
- **Alembic** migrations tracking schema revisions.
- Short connection timeouts (3s) with lazy engine initialization ensuring clean API startup even when the database is offline.

---

## 4. Architectural Boundaries & Team Ownership

To ensure maintainability and prevent merge conflicts across the EPICS Phase I team:
- **Arsh Verma (Part 3):** Owns full-stack architecture, backend services, PostGIS database, geospatial engine, frontend dashboard, and system integration.
- **Ayush Gupta:** Owns flood model training and architecture in `flood/`.
- **Akshay Ujjwal:** Owns landslide model training and architecture in `landslide/`.
- **Strict Boundary:** Teammates' code inside `flood/` and `landslide/` is never modified directly by backend services. Services interact with model code strictly via defined adapters in `backend/app/services/` conforming to `CONTRACTS.md` Section 5.
