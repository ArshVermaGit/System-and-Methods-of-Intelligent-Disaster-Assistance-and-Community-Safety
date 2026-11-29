# NIRVYX Geospatial & Exposure Methodology

Detailed technical documentation covering coordinate reference systems (CRS), raster reprojection, transparent overlay generation, vector mask polygonization, exposure calculation algorithms, and OpenStreetMap attribution.

---

## 1. Coordinate Reference Systems (CRS) Framework

Geospatial data across NIRVYX moves through four distinct CRS stages:

| Stage | CRS | Specification | Purpose |
|---|---|---|---|
| **Input Ingestion** | Native Sensor CRS | UTM Zone (e.g., EPSG:32643) or EPSG:4326 | Native satellite raster projection preserving pixel fidelity. |
| **Storage & API** | **EPSG:4326** | WGS 84 (Latitude, Longitude in degrees) | Global standard for GeoJSON schemas, PostGIS geometry storage, and REST APIs. |
| **Map Rendering** | **EPSG:3857** | Web Mercator (Spherical Mercator) | Standard projection for web tile layers (OpenStreetMap) and Leaflet overlays. |
| **Metric Analysis** | **Projected UTM** | Local UTM Zone via `estimate_utm_crs()` | Distortion-free Euclidean metric distance (meters) and area (m²) calculations. |

> [!CRITICAL]
> **Cardinal Geospatial Rule:** Never compute geometric areas or lengths using geographic degree coordinates (`EPSG:4326`). A degree of longitude varies significantly with latitude (e.g., ~111 km at the equator vs ~102 km at Bhopal latitude 23.25°N). All area and length metrics in NIRVYX are computed strictly in projected local UTM coordinates.

---

## 2. Transparent Raster Overlay Generation

For pixel-perfect visual rendering in web mapping clients (Leaflet), NIRVYX generates a transparent RGBA PNG overlay:

```mermaid
flowchart LR
    A["Raw Hazard Mask\n(uint8: 0, 1, 255)"] --> B["Rasterio Reproject\n(Nearest-Neighbour to EPSG:3857)"]
    B --> C["Color Palette Mapping\n(4-Channel RGBA)"]
    C --> D["Calculate Overlay Bounds\n(Reprojected Grid Extents in EPSG:4326)"]
    D --> E["Export overlay.png\n(Optimized Transparent PNG)"]
```

### 2.1 Reprojection & Resampling
1. The binary hazard mask (`0` = background, `1` = hazard, `255` = nodata) is reprojected from its native CRS to **EPSG:3857** using **nearest-neighbour resampling** (`rasterio.warp.Resampling.nearest`). Nearest-neighbour is mandatory to avoid interpolating discrete binary class labels into invalid intermediate values.
2. The reprojected raster's bounding box is converted back to EPSG:4326 coordinates and recorded as `overlay_bounds`:
   ```json
   "overlay_bounds": [
     [south_latitude, west_longitude],
     [north_latitude, east_longitude]
   ]
   ```
   Leaflet's `L.imageOverlay` directly consumes `[[south, west], [north, east]]` without distortion or shift.

### 2.2 RGBA Palette Mapping
The reprojected grid is mapped to a 4-channel RGBA PNG:
- **Background (`0`):** `(0, 0, 0, 0)` — 100% transparent.
- **Nodata (`255`):** `(0, 0, 0, 0)` — 100% transparent.
- **Flood (`1`):** `(0, 119, 255, 180)` — Vibrant semi-transparent blue (alpha 180/255).
- **Landslide (`1`):** `(255, 102, 0, 180)` — Vibrant semi-transparent orange (alpha 180/255).

For non-georeferenced inputs (such as unreferenced Landslide4Sense 128×128 HDF5 patches), the PNG is generated as a raw pixel preview and `overlay_bounds` is set to `null`.

---

## 3. Vector Hazard Mask Polygonization

To support vector overlays and spatial intersection calculations:
1. Contiguous hazard pixels (`value == 1`) are extracted as polygon geometries using `rasterio.features.shapes()`.
2. Polygon coordinates are transformed from raster pixel space to **EPSG:4326** using the affine transform matrix (`src.transform`).
3. Individual polygons are unified using Shapely (`unary_union`) into a clean `MultiPolygon` geometry.
4. Output is serialized to standard GeoJSON and persisted as `results/<hazard>/<id>/mask.geojson`.

---

## 4. Hazard Exposure Analysis Methodology

The exposure engine assesses potential overlap between hazard masks and OpenStreetMap reference infrastructure across 5 standard layers:
- `roads`: Transportation corridors (`LineString`, `MultiLineString`).
- `buildings`: Structures, schools, hospitals, residential facilities (`Polygon`, `MultiPolygon`).
- `settlements`: Named villages, towns, localities (`Point`).
- `admin_boundaries`: Administrative divisions (`Polygon`, `MultiPolygon`).
- `infrastructure`: Public utilities, water plants, power facilities (`Polygon`, `Point`).

```mermaid
flowchart TD
    A["Assessment Hazard Mask\n(MultiPolygon in EPSG:4326)"] --> B["PostGIS Spatial Candidate Selection\n(ST_Intersects with Layer GiST Index)"]
    B --> C["Filter Features by Sensor Footprint\n(Calculate coverage_percent)"]
    C --> D["Estimate Local UTM Zone\n(GeoDataFrame.estimate_utm_crs)"]
    D --> E["Project Geometries to Local UTM"]
    E --> F{"Geometry Type"}
    F -->|Polygon / Building| G["ST_Intersection in UTM\nCompute exposed_area_m2 & exposure_percent"]
    F -->|LineString / Road| H["ST_Intersection in UTM\nCompute exposed_length_m & exposure_percent"]
    F -->|Point / Settlement| I["Point Containment Test\nExposed = 100% / Unexposed = 0%"]
    G --> J["Exclude Zero-Area Edge Contacts"]
    H --> J
    I --> J
    J --> K["Generate ExposureReport & exposure.geojson"]
```

### 4.1 Candidate Selection & PostGIS Indexing
Instead of scanning all features globally, NIRVYX executes an indexed spatial candidate filter using PostGIS:
```sql
SELECT id, name, layer_type, ST_AsGeoJSON(geom) AS geom_json
FROM geo_features
WHERE layer_type = :layer_type
  AND ST_Intersects(geom, ST_SetSRID(ST_GeomFromGeoJSON(:hazard_mask_geojson), 4326));
```

### 4.2 Local Projected Metric Calculation
All candidate features and the hazard mask are reprojected into the estimated local UTM zone:
```python
utm_crs = features_gdf.estimate_utm_crs()
features_utm = features_gdf.to_crs(utm_crs)
hazard_utm = hazard_gdf.to_crs(utm_crs)
```

### 4.3 Metric Formulas
- **Polygon Exposure (Buildings, Infrastructure):**
  $$\text{exposure\_percent} = \frac{\text{Area}(\text{Feature} \cap \text{Hazard})}{\text{Area}(\text{Feature})} \times 100$$
- **Linear Exposure (Roads):**
  $$\text{exposure\_percent} = \frac{\text{Length}(\text{Feature} \cap \text{Hazard})}{\text{Length}(\text{Feature})} \times 100$$
- **Point Exposure (Settlements):**
  $$\text{exposure\_percent} = \begin{cases} 100\% & \text{if Point } \in \text{Hazard} \\ 0\% & \text{otherwise} \end{cases}$$

### 4.4 Boundary Handling & Zero-Contact Exclusion
- **Touching Contacts:** If a building or road touches the boundary of a hazard region without interior overlap ($\text{intersection area} = 0$), it is strictly classified as **unexposed** (`is_exposed = false`).
- **Data Status (`no_data` vs `analysed`):** If no features of a given layer are loaded within the sensor footprint, the layer summary reports `data_status: "no_data"` and `features_tested: 0`. It is never misrepresented as "zero features exposed".
- **Footprint Coverage (`coverage_percent`):** Tracks what percentage of the feature lies inside the satellite acquisition footprint, providing essential context for partially imaged assets.

---

## 5. Mandatory Disclaimers & Limitations

Every API response, export, and UI view delivering exposure metrics strictly includes the mandatory disclaimer:

> **Mandatory Exposure Disclaimer:**
> *"Geographical overlap indicates potential exposure. It does not prove damage or inaccessibility."*

### Limitations
1. **Potential Exposure vs Actual Damage:** An inundated road may remain passable if elevated; a building within an inundation polygon may have elevated foundations or flood barriers. Overlap identifies priority areas for field inspection.
2. **No Forecasting:** Segmentation identifies water or landslide areas present at the moment of satellite acquisition. NIRVYX does not forecast future weather, river crests, or slope collapses.
3. **Official Warning Authorities:** The platform supports decision-making and does not replace official warnings from the India Meteorological Department (IMD), Central Water Commission (CWC), or National Disaster Management Authority (NDMA).

---

## 6. Data Provenance & Attribution

- **OpenStreetMap Data:** Features imported from OpenStreetMap are licensed under the Open Database License (ODbL 1.0). Attribution string: `© OpenStreetMap contributors`.
- **Sentinel-1 & Sentinel-2 Satellite Imagery:** Contains modified Copernicus Sentinel data processed by ESA.
- **Sen1Floods11 Dataset:** Bonafilia et al., "Sen1Floods11: A Georeferenced Dataset to Train and Test Deep Learning Flood Algorithms for Sentinel-1."
- **Landslide4Sense Dataset:** Ghorbanzadeh et al., "Landslide4Sense: Reference Benchmark Dataset for Landslide Detection."
