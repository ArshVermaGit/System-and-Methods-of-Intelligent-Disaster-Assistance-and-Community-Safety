# Database (PostgreSQL + PostGIS)

NIRVYX uses PostgreSQL 16 with PostGIS 3.4 for spatial and tabular persistence: assessment logs, uploaded dataset footprints, registered machine learning checkpoints, reference infrastructure features (OpenStreetMap/local datasets), and exposure summaries.

## Directory Layout

- `init/`: Container initialization scripts (`01-create-test-db.sh` creates and initializes `disaster_test_db`).
- `migrations/`: Versioned migration scripts managed by Alembic.
  - `versions/`: Migration revisions.
  - `env.py`: Alembic runtime configuration, integrated with GeoAlchemy2 helpers.
- `schema/`:
  - `schema.sql`: Full DDL generated statically via `alembic upgrade head --sql`.
- `seeds/`: Reference GIS datasets and layer seeds (populated in later steps).

## Database Tables (`CONTRACTS.md` Section 4)

- `assessments`: Core hazard assessment history, footprint geometry (`Polygon, SRID 4326`), status, summary statistics, and links.
- `datasets`: Metadata for uploaded rasters and GeoTIFFs, including bounding footprint.
- `models`: Registered model weights/metadata for flood and landslide predictors.
- `assessment_events`: Audit log for pipeline stage transitions.
- `geo_features`: Reference features for buildings, roads, settlements, and admin boundaries with spatial index.
- `exposure_results`: Detailed feature-level intersection metrics.
- `exposure_layer_summaries`: Aggregated summary per layer for each completed assessment.

## Starting the Database

PostgreSQL + PostGIS runs in Docker Compose:

```bash
# Start container in background
docker compose up -d db

# Verify health status
docker compose ps
```

The database is exposed on `127.0.0.1:5432` with credentials defined in `.env`:
- Primary DB: `disaster_db`
- Test DB: `disaster_test_db`

## Running Migrations

```bash
# Upgrade primary database to latest revision
alembic upgrade head

# Rollback one revision or to base
alembic downgrade -1
alembic downgrade base

# Verify no model drift exists
alembic check

# Generate static schema SQL
alembic upgrade head --sql > database/schema/schema.sql
```

## Detailed Documentation

For entity-relationship diagrams, table attribute descriptions, spatial indexing details, and PostGIS query examples, see [Database Architecture & Migrations Documentation](../docs/DATABASE.md).

## Detailed Documentation

For entity-relationship diagrams, table attribute descriptions, spatial indexing details, and PostGIS query examples, see [Database Architecture & Migrations Documentation](../docs/DATABASE.md).

