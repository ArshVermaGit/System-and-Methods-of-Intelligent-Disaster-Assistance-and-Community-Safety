# NIRVYX Database Architecture & Migrations

Comprehensive documentation of the PostgreSQL + PostGIS database schema, spatial relationships, spatial indexes, and Alembic migrations.

---

## 1. Database Overview

NIRVYX relies on **PostgreSQL 16.2** with the **PostGIS 3.4** spatial extension (`postgis/postgis:16-3.4`). It manages two distinct databases:
- **`disaster_db` (Primary):** Application persistence for uploaded datasets, models, hazard assessment histories, reference geospatial infrastructure, and exposure reports.
- **`disaster_test_db` (Testing):** Isolated database initialized by `database/init/01-create-test-db.sh` for unit, integration, and CI testing.

### Key Architectural Characteristics
- **Storage CRS:** All geometries are stored and indexed in **EPSG:4326** (`WGS 84` latitude/longitude coordinates).
- **Metric Calculations:** Metric measurements (areas in m², lengths in meters) are computed dynamically using projected local UTM zones (`GeoDataFrame.estimate_utm_crs()`), never in degrees.
- **Spatial Indexing:** High-performance GiST (Generalized Search Tree) indexes on all spatial geometry columns.
- **Timezone Management:** UTC timestamps throughout (`DateTime(timezone=True)` / `timestamptz`).

---

## 2. Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    DATASETS ||--o{ ASSESSMENTS : "provides raw raster"
    MODELS ||--o{ ASSESSMENTS : "executes inference"
    ASSESSMENTS ||--o{ ASSESSMENT_EVENTS : "tracks lifecycle"
    ASSESSMENTS ||--o{ EXPOSURE_RESULTS : "records exposed features"
    ASSESSMENTS ||--o{ EXPOSURE_LAYER_SUMMARIES : "summarizes layer impact"
    GEO_FEATURES ||--o{ EXPOSURE_RESULTS : "references base feature"

    DATASETS {
        int id PK
        string original_filename
        string stored_path
        string sha256
        bigint size_bytes
        string format
        int band_count
        int width
        int height
        string crs
        geometry footprint "Polygon, SRID 4326"
        timestamp uploaded_at
    }

    MODELS {
        int id PK
        string hazard_type "flood | landslide"
        string version
        string architecture
        string checkpoint_sha256
        boolean is_mock
        jsonb model_metadata
        timestamp registered_at
    }

    ASSESSMENTS {
        uuid assessment_id PK
        string hazard_type "flood | landslide"
        geometry location "Polygon, SRID 4326"
        string source_name
        timestamp acquisition_time
        timestamp processing_time
        int processing_duration_ms
        string model_version
        string result_path
        string status "processing | completed | failed"
        boolean is_mock
        boolean is_georeferenced
        jsonb summary
        string error_code
        string error_message
        int dataset_id FK
        int model_id FK
        timestamp created_at
    }

    ASSESSMENT_EVENTS {
        int id PK
        uuid assessment_id FK
        string status
        string message
        timestamp created_at
    }

    GEO_FEATURES {
        int id PK
        string layer_type "roads | buildings | settlements | admin_boundaries | infrastructure"
        string name
        string source
        string source_feature_id
        jsonb properties
        geometry geom "Geometry, SRID 4326"
        timestamp imported_at
    }

    EXPOSURE_RESULTS {
        int id PK
        uuid assessment_id FK
        string layer_type
        int feature_id FK
        string feature_name
        string geometry_type
        string measure "area_m2 | length_m | point"
        float total_value
        float exposed_value
        float exposure_percent
        float coverage_percent
        boolean is_exposed
        timestamp computed_at
    }

    EXPOSURE_LAYER_SUMMARIES {
        uuid assessment_id PK, FK
        string layer_type PK
        string data_status "analysed | no_data"
        int features_tested
        int features_exposed
        float exposed_area_m2
        float exposed_length_m
        timestamp computed_at
    }
```

---

## 3. Database Tables (`CONTRACTS.md` Section 4)

### 3.1 `assessments`
Core table recording each hazard execution run.
- **`assessment_id` (UUID, Primary Key):** Unique assessment identifier.
- **`hazard_type` (String, Not Null):** `flood` or `landslide` (enforced by CHECK constraint).
- **`location` (Geometry, Nullable):** Sensor footprint boundary as `POLYGON` in SRID 4326 with GiST index.
- **`source_name` (String, Not Null):** Human-readable source descriptor.
- **`status` (String, Not Null):** `processing`, `completed`, or `failed` (enforced by CHECK constraint).
- **`is_mock` (Boolean, Not Null):** Flag indicating whether prediction used mock vs real model.
- **`is_georeferenced` (Boolean, Not Null):** Indicates whether CRS and affine transform are present.
- **`summary` (JSONB, Nullable):** Pixel detection counts (`hazard_pixel_count`, `valid_pixel_count`, `hazard_fraction`, `hazard_area_m2`, `threshold`).
- **`dataset_id` (Integer, Foreign Key):** References `datasets.id` (ON DELETE SET NULL).
- **`model_id` (Integer, Foreign Key):** References `models.id` (ON DELETE SET NULL).

### 3.2 `datasets`
Catalog of uploaded satellite and terrain files.
- Stores dimensions, band count, coordinate reference system (CRS), SHA-256 integrity hash, and geographic footprint polygon in SRID 4326.

### 3.3 `models`
Registry of machine learning model architectures and checkpoints.
- Stores version, architecture description, checkpoint SHA-256 hash, and hyperparameters.
- Unique constraint on `(hazard_type, version, is_mock)`.

### 3.4 `assessment_events`
Audit log tracking pipeline execution state transitions (`uploaded` -> `processing` -> `completed` / `failed`).
- Foreign key to `assessments.assessment_id` with `ON DELETE CASCADE`.

### 3.5 `geo_features`
Spatial repository for OpenStreetMap reference infrastructure.
- **`layer_type` (String):** Restricted to standard categories (`roads`, `buildings`, `settlements`, `admin_boundaries`, `infrastructure`).
- **`geom` (Geometry, Not Null):** Spatial feature geometry in SRID 4326 (`Polygon`, `MultiPolygon`, `LineString`, `MultiLineString`, `Point`).
- **`source` & `source_feature_id`:** Provenance tracking. Unique constraint on `(layer_type, source, source_feature_id)`.
- **Spatial Index:** GiST index on `geom` enables millisecond spatial candidate lookups.

### 3.6 `exposure_results`
Feature-level intersection results between hazard masks and reference infrastructure.
- Computes `total_value`, `exposed_value`, `exposure_percent`, and `coverage_percent`.
- Cascades on assessment deletion.

### 3.7 `exposure_layer_summaries`
Composite primary key `(assessment_id, layer_type)`.
- Stores aggregate exposure metrics per layer (`features_tested`, `features_exposed`, `exposed_area_m2`, `exposed_length_m`).
- `data_status`: `analysed` if candidate features exist inside the footprint; `no_data` if no features are loaded inside the sensor area.

---

## 4. Spatial Queries & Operations

### 4.1 Footprint Envelope Extraction
```sql
SELECT ST_AsGeoJSON(location) AS geojson,
       ST_XMin(location) AS west,
       ST_YMin(location) AS south,
       ST_XMax(location) AS east,
       ST_YMax(location) AS north
FROM assessments
WHERE assessment_id = :assessment_id;
```

### 4.2 Candidate Feature Intersection
```sql
SELECT id, name, layer_type, ST_AsGeoJSON(geom) AS geom_json
FROM geo_features
WHERE layer_type = :layer_type
  AND ST_Intersects(geom, ST_SetSRID(ST_GeomFromGeoJSON(:hazard_mask_geojson), 4326));
```

### 4.3 Bounding Box Query
```sql
SELECT id, name, layer_type, ST_AsGeoJSON(geom) AS geom_json
FROM geo_features
WHERE layer_type = :layer_type
  AND ST_Intersects(geom, ST_MakeEnvelope(:west, :south, :east, :north, 4326))
LIMIT :limit;
```

---

## 5. Alembic Migrations

Migrations are managed with Alembic and integrated with GeoAlchemy2 to support PostGIS spatial types:

```
database/
├── migrations/
│   ├── env.py                # Alembic environment with GeoAlchemy2 comparator
│   └── versions/
│       └── 001_initial_schema.py  # Initial revision (PostGIS extension, tables, indexes)
├── schema/
│   └── schema.sql            # Statically generated full DDL
└── init/
    └── 01-create-test-db.sh  # Docker container initialization script
```

### Common Migration Commands

```bash
# Upgrade database to latest revision
alembic upgrade head

# Rollback one migration revision
alembic downgrade -1

# Rollback to clean database
alembic downgrade base

# Verify no model drift exists between SQLAlchemy ORM and database
alembic check

# Generate static SQL DDL script without connecting to DB
alembic upgrade head --sql > database/schema/schema.sql
```
