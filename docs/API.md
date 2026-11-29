# NIRVYX REST API Specification

Comprehensive API documentation for the NIRVYX disaster assessment platform.

- **Base URL:** `http://127.0.0.1:8000`
- **Interactive Swagger Documentation:** `http://127.0.0.1:8000/docs`
- **ReDoc Documentation:** `http://127.0.0.1:8000/redoc`
- **Machine-Readable OpenAPI Specification:** [`docs/openapi.json`](openapi.json)

---

## 1. Global Standards & Error Envelopes

Every error response returned by the NIRVYX API uses a standardized envelope:

```json
{
  "error": {
    "code": "INVALID_CHANNEL_COUNT",
    "message": "Flood input requires 2 bands (VV, VH); received 3.",
    "details": {
      "channel_count": 3,
      "expected": 2
    }
  }
}
```

### Standard Error Codes

| HTTP Status | Error Code | Description |
|---|---|---|
| **413** | `FILE_TOO_LARGE` | Upload exceeds `MAX_UPLOAD_MB` (default 200MB). |
| **415** | `UNSUPPORTED_FORMAT` | File format is not supported (allowed: `.tif`, `.tiff`, `.h5`, `.hdf5`). |
| **422** | `VALIDATION_ERROR` | Request payload or parameter syntax validation failed. |
| **422** | `INVALID_INPUT` | File content invalid, pixel dimensions exceed `MAX_PIXELS`, or bad query parameters. |
| **422** | `INVALID_CHANNEL_COUNT` | Input raster channels do not match required spec (2 for flood, 14 for landslide). |
| **422** | `INVALID_GEOMETRY` | GeoJSON topology is invalid (self-intersecting, bad coordinates, or wrong type). |
| **404** | `NOT_FOUND` | Assessment, layer, or file asset does not exist. |
| **409** | `NOT_GEOREFERENCED` | Vector masks or exposure requested for non-georeferenced raster input. |
| **409** | `ASSESSMENT_NOT_COMPLETED` | Exposure analysis requested on an assessment that is still processing or failed. |
| **503** | `DATABASE_UNAVAILABLE` | PostgreSQL/PostGIS database connection failed or timed out. |
| **503** | `MODEL_UNAVAILABLE` | Checkpoint missing in real mode, or inference backend unreachable. |
| **500** | `INFERENCE_FAILED` | Machine learning model inference failed during execution. |
| **500** | `INTERNAL_ERROR` | Unhandled server error. Traceback is logged server-side only. |

---

## 2. Health & Diagnostic Endpoints

### 2.1 Primary Health Check
- **Path:** `GET /api/health`
- **Description:** Verifies service uptime. Guaranteed to return HTTP 200 without requiring database or ML models.

#### Example Request
```bash
curl -X GET http://127.0.0.1:8000/api/health
```

#### Example Response (200 OK)
```json
{
  "status": "running",
  "application": "NIRVYX",
  "version": "1.0.0",
  "environment": "development"
}
```

---

### 2.2 System Information & Diagnostics
- **Path:** `GET /api/system/info`
- **Description:** Diagnostic snapshot reporting real-time database connectivity, ML model availability, upload limits, and input specifications.

#### Example Request
```bash
curl -X GET http://127.0.0.1:8000/api/system/info
```

#### Example Response (200 OK)
```json
{
  "application": "NIRVYX",
  "version": "1.0.0",
  "environment": "development",
  "database": {
    "status": "ready",
    "message": "PostgreSQL + PostGIS operational and responsive."
  },
  "models": {
    "flood": {
      "status": "mock",
      "reason": "Running deterministic mock predictor (MODEL_MODE=mock)."
    },
    "landslide": {
      "status": "mock",
      "reason": "Running deterministic mock predictor (MODEL_MODE=mock)."
    }
  },
  "limits": {
    "max_upload_mb": 200,
    "max_pixels": 25000000
  },
  "input_specs": {
    "flood": {
      "format": "GeoTIFF (.tif/.tiff)",
      "channels": 2,
      "description": "Band 1: VV polarization, Band 2: VH polarization (dB backscatter)"
    },
    "landslide": {
      "format": "GeoTIFF (.tif/.tiff) or HDF5 (.h5)",
      "channels": 14,
      "description": "B1–B12 Sentinel-2 MSI bands, B13 slope, B14 DEM"
    }
  },
  "disclaimer": "NIRVYX supports preparedness and decision-making; it does not forecast future events and does not replace official warning authorities. Geographical overlap indicates potential exposure only."
}
```

---

### 2.3 Legacy Endpoints
- **`GET /`**: Returns basic project metadata and links to docs.
- **`GET /health`**: Legacy health response for platform monitoring shims.

---

## 3. Hazard Prediction Endpoints

### 3.1 Flood Inundation Prediction
- **Path:** `POST /api/flood/predict`
- **Content-Type:** `multipart/form-data`
- **Description:** Uploads a Sentinel-1 dual-polarisation SAR GeoTIFF, validates dimensions and CRS, creates a database tracking record, executes segmentation, writes GeoTIFF and PNG outputs, and returns the assessment object.

#### Form Parameters
| Field | Type | Required | Description |
|---|---|---|---|
| `file` | Binary | Yes | 2-band GeoTIFF (`.tif`/`.tiff`) with VV (band 1) and VH (band 2) in dB. |
| `source_name` | String | Yes | Human-readable source descriptor (e.g., `S1A_IW_GRDH_Bhopal.tif`). |
| `acquisition_time` | String | No | ISO 8601 acquisition timestamp with timezone offset. |

#### Example Request
```bash
curl -X POST http://127.0.0.1:8000/api/flood/predict \
  -F "file=@data/raw/samples/sample_flood_bhopal_utm.tif" \
  -F "source_name=S1A_IW_GRDH_Bhopal.tif" \
  -F "acquisition_time=2026-08-15T06:30:00+05:30"
```

#### Example Response (201 Created)
```json
{
  "assessment_id": "7ebe12a5-9d37-430e-a2a3-b570e71e3268",
  "hazard_type": "flood",
  "status": "completed",
  "source_name": "S1A_IW_GRDH_Bhopal.tif",
  "acquisition_time": "2026-08-15T06:30:00+05:30",
  "processing_time": "2026-11-29T17:44:35.120000Z",
  "processing_duration_ms": 320,
  "model_version": "mock-0",
  "is_mock": true,
  "is_georeferenced": true,
  "location": {
    "type": "Polygon",
    "coordinates": [
      [
        [77.4241, 23.2384],
        [77.4366, 23.2384],
        [77.4366, 23.2501],
        [77.4241, 23.2501],
        [77.4241, 23.2384]
      ]
    ]
  },
  "bounds": [77.4241, 23.2384, 77.4366, 23.2501],
  "overlay_bounds": [
    [23.2384, 77.4241],
    [23.2501, 77.4366]
  ],
  "result_path": "results/flood/7ebe12a5-9d37-430e-a2a3-b570e71e3268",
  "summary": {
    "hazard_pixel_count": 1090,
    "valid_pixel_count": 4096,
    "hazard_fraction": 0.2661,
    "hazard_area_m2": 436000.0,
    "threshold": 0.5
  },
  "links": {
    "overlay": "/api/assessments/7ebe12a5-9d37-430e-a2a3-b570e71e3268/overlay.png",
    "mask_geojson": "/api/assessments/7ebe12a5-9d37-430e-a2a3-b570e71e3268/mask.geojson",
    "mask": "/api/assessments/7ebe12a5-9d37-430e-a2a3-b570e71e3268/files/mask",
    "probability": "/api/assessments/7ebe12a5-9d37-430e-a2a3-b570e71e3268/files/probability"
  },
  "error": null,
  "created_at": "2026-11-29T17:44:34.800000Z"
}
```

---

### 3.2 Landslide Susceptibility Prediction
- **Path:** `POST /api/landslide/predict`
- **Content-Type:** `multipart/form-data`
- **Description:** Uploads a 14-band GeoTIFF or 14-channel HDF5 patch (`.h5`), runs susceptibility segmentation, and returns the assessment object.

#### Form Parameters
| Field | Type | Required | Description |
|---|---|---|---|
| `file` | Binary | Yes | 14-band GeoTIFF or 14-channel HDF5 patch (`img` dataset, 128×128×14). |
| `source_name` | String | Yes | Source identifier (e.g. `landslide_patch_042.h5`). |

#### Example Request
```bash
curl -X POST http://127.0.0.1:8000/api/landslide/predict \
  -F "file=@data/raw/samples/sample_landslide4sense_patch.h5" \
  -F "source_name=landslide_patch_042.h5"
```

#### Example Response (201 Created — Non-Georeferenced Patch)
```json
{
  "assessment_id": "1e72db84-2cf0-4ac3-84c6-442a406951a1",
  "hazard_type": "landslide",
  "status": "completed",
  "source_name": "landslide_patch_042.h5",
  "acquisition_time": null,
  "processing_time": "2026-11-29T17:44:36.450000Z",
  "processing_duration_ms": 210,
  "model_version": "mock-0",
  "is_mock": true,
  "is_georeferenced": false,
  "location": null,
  "bounds": null,
  "overlay_bounds": null,
  "result_path": "results/landslide/1e72db84-2cf0-4ac3-84c6-442a406951a1",
  "summary": {
    "hazard_pixel_count": 320,
    "valid_pixel_count": 16384,
    "hazard_fraction": 0.0195,
    "hazard_area_m2": null,
    "threshold": 0.5
  },
  "links": {
    "overlay": "/api/assessments/1e72db84-2cf0-4ac3-84c6-442a406951a1/overlay.png",
    "mask_geojson": null,
    "mask": "/api/assessments/1e72db84-2cf0-4ac3-84c6-442a406951a1/files/mask",
    "probability": "/api/assessments/1e72db84-2cf0-4ac3-84c6-442a406951a1/files/probability"
  },
  "error": null,
  "created_at": "2026-11-29T17:44:36.240000Z"
}
```

---

## 4. Assessment History & GIS Asset Endpoints

### 4.1 List Assessments
- **Path:** `GET /api/assessments`
- **Query Parameters:**
  - `hazard_type` (optional): `flood` or `landslide`
  - `status` (optional): `processing`, `completed`, or `failed`
  - `limit` (optional, default 20, max 100): Page size
  - `offset` (optional, default 0): Number of records to skip

#### Example Request
```bash
curl -X GET "http://127.0.0.1:8000/api/assessments?hazard_type=flood&limit=2"
```

#### Example Response (200 OK)
```json
{
  "items": [
    {
      "assessment_id": "7ebe12a5-9d37-430e-a2a3-b570e71e3268",
      "hazard_type": "flood",
      "status": "completed",
      "source_name": "S1A_IW_GRDH_Bhopal.tif",
      "acquisition_time": "2026-08-15T06:30:00+05:30",
      "processing_time": "2026-11-29T17:44:35.120000Z",
      "processing_duration_ms": 320,
      "model_version": "mock-0",
      "is_mock": true,
      "is_georeferenced": true,
      "bounds": [77.4241, 23.2384, 77.4366, 23.2501],
      "overlay_bounds": [[23.2384, 77.4241], [23.2501, 77.4366]],
      "summary": {
        "hazard_pixel_count": 1090,
        "valid_pixel_count": 4096,
        "hazard_fraction": 0.2661,
        "hazard_area_m2": 436000.0,
        "threshold": 0.5
      },
      "links": {
        "overlay": "/api/assessments/7ebe12a5-9d37-430e-a2a3-b570e71e3268/overlay.png"
      },
      "created_at": "2026-11-29T17:44:34.800000Z"
    }
  ],
  "total": 1,
  "limit": 2,
  "offset": 0
}
```

---

### 4.2 Download Transparent Raster Overlay PNG
- **Path:** `GET /api/assessments/{assessment_id}/overlay.png`
- **Response:** `image/png` binary
- **Description:** Returns a transparent RGBA PNG reprojected to EPSG:3857 (Web Mercator). Background and nodata pixels are completely transparent. Inundated areas render blue; landslide zones render orange. Designed for direct Leaflet `ImageOverlay` mapping using `assessment.overlay_bounds`.

#### Example Request
```bash
curl -X GET http://127.0.0.1:8000/api/assessments/7ebe12a5-9d37-430e-a2a3-b570e71e3268/overlay.png \
  -o overlay.png
```

---

### 4.3 Download Hazard Mask GeoJSON
- **Path:** `GET /api/assessments/{assessment_id}/mask.geojson`
- **Response:** `application/geo+json`
- **Description:** Returns vector polygon geometries of detected hazard regions in EPSG:4326. Returns HTTP 409 `NOT_GEOREFERENCED` if the input raster was unreferenced.

#### Example Response (200 OK)
```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "properties": {
        "value": 1,
        "hazard_type": "flood"
      },
      "geometry": {
        "type": "Polygon",
        "coordinates": [
          [
            [77.428, 23.242],
            [77.432, 23.242],
            [77.432, 23.246],
            [77.428, 23.246],
            [77.428, 23.242]
          ]
        ]
      }
    }
  ]
}
```

---

### 4.4 Download GeoTIFF Assets
- **Path:** `GET /api/assessments/{assessment_id}/files/{kind}`
- **Path Parameters:**
  - `kind`: `mask` (uint8 binary raster) or `probability` (float32 probability raster)
- **Response:** `image/tiff` binary

#### Example Request
```bash
curl -X GET http://127.0.0.1:8000/api/assessments/7ebe12a5-9d37-430e-a2a3-b570e71e3268/files/probability \
  -o probability.tif
```

---

## 5. Exposure Analysis Endpoints

### 5.1 Compute Exposure Analysis
- **Path:** `POST /api/assessments/{assessment_id}/exposure`
- **Request Body (optional):**
  ```json
  {
    "layers": ["roads", "buildings", "settlements"]
  }
  ```
  *(Omit `layers` to analyse all 5 reference layers. Re-running replaces previous results for those layers idempotently.)*

#### Example Request
```bash
curl -X POST http://127.0.0.1:8000/api/assessments/7ebe12a5-9d37-430e-a2a3-b570e71e3268/exposure \
  -H "Content-Type: application/json" \
  -d '{"layers": ["roads", "buildings"]}'
```

#### Example Response (200 OK)
```json
{
  "assessment_id": "7ebe12a5-9d37-430e-a2a3-b570e71e3268",
  "disclaimer": "Geographical overlap indicates potential exposure. It does not prove damage or inaccessibility.",
  "layers": [
    {
      "layer_type": "roads",
      "data_status": "analysed",
      "features_tested": 1,
      "features_exposed": 1,
      "exposed_area_m2": 0.0,
      "exposed_length_m": 412.5,
      "computed_at": "2026-11-29T17:44:37.890000Z"
    },
    {
      "layer_type": "buildings",
      "data_status": "analysed",
      "features_tested": 1,
      "features_exposed": 1,
      "exposed_area_m2": 18250.0,
      "exposed_length_m": 0.0,
      "computed_at": "2026-11-29T17:44:37.890000Z"
    }
  ],
  "features": [
    {
      "feature_id": 12,
      "layer_type": "roads",
      "name": "Smoke Test Arterial Highway",
      "geometry_type": "LineString",
      "measure": "length_m",
      "total_value": 850.0,
      "exposed_value": 412.5,
      "exposure_percent": 48.53,
      "coverage_percent": 100.0,
      "is_exposed": true
    },
    {
      "feature_id": 13,
      "layer_type": "buildings",
      "name": "Smoke Test Community Center",
      "geometry_type": "Polygon",
      "measure": "area_m2",
      "total_value": 36500.0,
      "exposed_value": 18250.0,
      "exposure_percent": 50.0,
      "coverage_percent": 100.0,
      "is_exposed": true
    }
  ]
}
```

---

### 5.2 Get Exposed Features GeoJSON
- **Path:** `GET /api/assessments/{assessment_id}/exposure.geojson`
- **Response:** `application/geo+json`
- **Description:** Returns an EPSG:4326 GeoJSON FeatureCollection containing all features identified as potentially exposed, including their intersection metrics in properties.

---

## 6. Reference Layers Endpoints

### 6.1 List Layers Summary
- **Path:** `GET /api/layers`
- **Description:** Lists feature counts and data sources for all 5 standard layers (`roads`, `buildings`, `settlements`, `admin_boundaries`, `infrastructure`).

#### Example Response (200 OK)
```json
[
  {
    "layer_type": "roads",
    "feature_count": 1420,
    "sources": ["© OpenStreetMap contributors"]
  },
  {
    "layer_type": "buildings",
    "feature_count": 8950,
    "sources": ["© OpenStreetMap contributors"]
  },
  {
    "layer_type": "settlements",
    "feature_count": 45,
    "sources": ["© OpenStreetMap contributors"]
  },
  {
    "layer_type": "admin_boundaries",
    "feature_count": 0,
    "sources": []
  },
  {
    "layer_type": "infrastructure",
    "feature_count": 0,
    "sources": []
  }
]
```

---

### 6.2 Query Layer Features by Bounding Box
- **Path:** `GET /api/layers/{layer_type}/features`
- **Query Parameters:**
  - `bbox` (optional): `west,south,east,north` in EPSG:4326
  - `limit` (optional, default 1000, max 5000): Maximum features to return
- **Description:** Performs spatial candidate retrieval using PostGIS `ST_MakeEnvelope` and `ST_Intersects`. Reports `truncated: true` if features exceed the limit.

#### Example Request
```bash
curl -X GET "http://127.0.0.1:8000/api/layers/roads/features?bbox=77.40,23.23,77.45,23.26&limit=100"
```

#### Example Response (200 OK)
```json
{
  "type": "FeatureCollection",
  "layer_type": "roads",
  "total_matching": 3,
  "returned": 3,
  "truncated": false,
  "features": [
    {
      "type": "Feature",
      "id": "smoke_road_1",
      "properties": {
        "name": "Smoke Test Arterial Highway",
        "highway": "primary"
      },
      "geometry": {
        "type": "LineString",
        "coordinates": [
          [77.415, 23.24],
          [77.425, 23.245],
          [77.435, 23.25]
        ]
      }
    }
  ]
}
```

---

### 6.3 Import Reference Layer GeoJSON
- **Path:** `POST /api/layers`
- **Content-Type:** `multipart/form-data`
- **Description:** Imports or updates features for a layer from an EPSG:4326 GeoJSON FeatureCollection in a single transaction. Validates topology (`shapely.is_valid`) without silent repair.

#### Form Parameters
| Field | Type | Required | Description |
|---|---|---|---|
| `file` | Binary | Yes | GeoJSON FeatureCollection file (EPSG:4326). |
| `layer_type` | String | Yes | One of: `roads`, `buildings`, `settlements`, `admin_boundaries`, `infrastructure`. |
| `source` | String | Yes | Data provenance attribution string. |

#### Example Request
```bash
curl -X POST http://127.0.0.1:8000/api/layers \
  -F "file=@data/raw/osm/synthetic_roads.geojson" \
  -F "layer_type=roads" \
  -F "source=© OpenStreetMap contributors (Synthetic)"
```

#### Example Response (201 Created)
```json
{
  "layer_type": "roads",
  "feature_count": 2,
  "source": "© OpenStreetMap contributors (Synthetic)",
  "message": "Successfully imported/updated 2 features for layer 'roads'."
}
```
