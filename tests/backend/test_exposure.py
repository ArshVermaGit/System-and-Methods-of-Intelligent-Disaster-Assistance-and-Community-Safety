"""Tests for reference layers and exposure assessment per CONTRACTS.md."""

import json
import os
import uuid
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from geoalchemy2.elements import WKTElement
from shapely.geometry import box, mapping
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.app.core.config import get_settings
from backend.app.core.errors import InvalidGeometryError
from backend.app.database.models import (
    AssessmentModel,
    ExposureLayerSummaryModel,
    ExposureResultModel,
    GeoFeatureModel,
)
from backend.app.database.session import (
    check_db_connectivity,
    get_db,
    get_db_sessionmaker,
)
from backend.app.main import app
from backend.app.services.geospatial.exposure import (
    get_exposure_geojson,
    run_exposure_analysis,
)
from backend.app.services.geospatial.layers import (
    import_geojson_layer,
    validate_geojson_data,
)


def get_verified_test_db_url() -> str:
    """Return validated TEST_DATABASE_URL ensuring safe test database isolation."""
    settings = get_settings()
    db_url = settings.DATABASE_URL or os.environ.get("DATABASE_URL")
    test_db_url = settings.TEST_DATABASE_URL or os.environ.get("TEST_DATABASE_URL")

    if test_db_url and db_url and test_db_url == db_url:
        pytest.fail(
            "TEST_DATABASE_URL must be distinct from DATABASE_URL "
            "to avoid polluting production data."
        )

    if not test_db_url or not check_db_connectivity(test_db_url):
        if os.environ.get("REQUIRE_DB") == "1":
            pytest.fail(
                f"Test database at '{test_db_url}' is unreachable, but REQUIRE_DB=1 is set."
            )
        pytest.skip(f"Test database at '{test_db_url}' is unreachable.")

    return test_db_url


@pytest.fixture(scope="function")
def exposure_db_session() -> Generator[Session, None, None]:
    """Provide an isolated database session on the test database."""
    test_db_url = get_verified_test_db_url()
    session_factory = get_db_sessionmaker(test_db_url)
    session = session_factory()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture(scope="function")
def exposure_client(exposure_db_session: Session) -> Generator[TestClient, None, None]:
    """TestClient with get_db dependency overridden to test database."""

    def override_get_db():
        try:
            yield exposure_db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    client = TestClient(app, headers={"X-Team-Key": get_settings().TEAM_API_KEY})
    try:
        yield client
    finally:
        app.dependency_overrides.pop(get_db, None)


def test_invalid_self_intersecting_polygon_rejected() -> None:
    """Self-intersecting polygon (figure-8) is rejected with INVALID_GEOMETRY and details."""
    invalid_data = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "id": "bad_poly",
                "properties": {"name": "Bad Building"},
                "geometry": {
                    "type": "Polygon",
                    # Figure-8 self-intersection
                    "coordinates": [
                        [
                            [77.40, 23.25],
                            [77.41, 23.26],
                            [77.40, 23.26],
                            [77.41, 23.25],
                            [77.40, 23.25],
                        ]
                    ],
                },
            }
        ],
    }

    with pytest.raises(InvalidGeometryError) as exc_info:
        validate_geojson_data(invalid_data, layer_type="buildings")

    err = exc_info.value
    assert err.code == "INVALID_GEOMETRY"
    assert "invalid_features" in err.details
    assert len(err.details["invalid_features"]) == 1
    assert err.details["invalid_features"][0]["index"] == 0
    assert "Self-intersection" in err.details["invalid_features"][0]["reason"]


def test_out_of_bounds_coordinates_rejected() -> None:
    """Coordinates outside EPSG:4326 range are cleanly rejected."""
    bad_coords_data = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "properties": {"name": "Out of Range"},
                "geometry": {
                    "type": "Point",
                    "coordinates": [195.0, 25.0],  # Longitude > 180
                },
            }
        ],
    }

    with pytest.raises(InvalidGeometryError) as exc_info:
        validate_geojson_data(bad_coords_data, layer_type="settlements")

    err = exc_info.value
    assert err.code == "INVALID_GEOMETRY"
    assert "Coordinates outside EPSG:4326 range" in err.details["invalid_features"][0]["reason"]


def test_disallowed_geometry_type_for_layer_rejected() -> None:
    """Uploading a Point geometry to the 'roads' layer is rejected."""
    wrong_geom = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "properties": {"name": "Point as Road"},
                "geometry": {"type": "Point", "coordinates": [77.40, 23.25]},
            }
        ],
    }

    with pytest.raises(InvalidGeometryError) as exc_info:
        validate_geojson_data(wrong_geom, layer_type="roads")

    assert (
        "not allowed for layer 'roads'" in exc_info.value.details["invalid_features"][0]["reason"]
    )


@pytest.mark.db
def test_exposure_calculations_with_known_geometry(
    exposure_db_session: Session,
    tmp_path,
) -> None:
    """Test hand-built geometries where exact exposure results are mathematically known:

    1. Building half covered -> 50% (±0.5).
    2. Road half covered -> 50% (±0.5).
    3. Settlement point inside hazard -> 100%.
    4. Settlement point outside hazard -> 0%.
    5. Building with no overlap -> 0%.
    6. Building touching hazard boundary -> 0% (touching-only contact is not exposed).
    7. Layer with no features -> 'no_data'.
    8. Measurements are computed in metric UTM CRS (m2, m).
    """
    db = exposure_db_session

    # Step A: Clean up any prior test rows
    db.query(ExposureResultModel).delete()
    db.query(ExposureLayerSummaryModel).delete()
    db.query(GeoFeatureModel).delete()
    db.commit()

    # Step B: Create a georeferenced assessment with a known footprint
    # Footprint bounds: [77.400, 23.250] to [77.410, 23.260] (near Bhopal)
    footprint = box(77.400, 23.250, 77.410, 23.260)
    aid = uuid.uuid4()

    # Hazard mask covers the left half: [77.400, 23.250] to [77.405, 23.260]
    hazard_box = box(77.400, 23.250, 77.405, 23.260)

    # Save mock mask.geojson to disk
    result_dir = tmp_path / "results" / "flood" / str(aid)
    result_dir.mkdir(parents=True, exist_ok=True)
    mask_geojson_path = result_dir / "mask.geojson"
    mask_geojson = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "geometry": mapping(hazard_box),
                "properties": {"hazard_type": "flood"},
            }
        ],
    }
    with open(mask_geojson_path, "w", encoding="utf-8") as f:
        json.dump(mask_geojson, f)

    assessment = AssessmentModel(
        assessment_id=aid,
        hazard_type="flood",
        status="completed",
        source_name="Sentinel-1 Test",
        is_georeferenced=True,
        result_path=str(result_dir),
        location=WKTElement(footprint.wkt, srid=4326),
    )
    db.add(assessment)
    db.commit()

    # Override STORAGE_DIR settings path to look into tmp_path
    os.environ["STORAGE_DIR"] = str(tmp_path / "results")

    # Step C: Import test features

    # 1. Building half covered: spans x from 77.403 to 77.407.
    # Hazard ends at 77.405. Left half [77.403, 77.405] is covered, right half is not.
    bldg_half = box(77.403, 23.252, 77.407, 23.256)

    # 5. Building no overlap: spans x from 77.406 to 77.409 (entirely > 77.405)
    bldg_none = box(77.406, 23.251, 77.409, 23.254)

    # 6. Building touching boundary: left edge is exactly at x = 77.405
    bldg_touch = box(77.405, 23.257, 77.408, 23.259)

    buildings_fc = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "id": "bldg_1",
                "properties": {"name": "Half Covered Hospital", "id": "bldg_1"},
                "geometry": mapping(bldg_half),
            },
            {
                "type": "Feature",
                "id": "bldg_2",
                "properties": {"name": "Safe School", "id": "bldg_2"},
                "geometry": mapping(bldg_none),
            },
            {
                "type": "Feature",
                "id": "bldg_3",
                "properties": {"name": "Touching Edge Hall", "id": "bldg_3"},
                "geometry": mapping(bldg_touch),
            },
        ],
    }
    import_geojson_layer(db, "buildings", "© OpenStreetMap contributors", buildings_fc)

    # 2. Road half covered: horizontal line from 77.403 to 77.407 at y = 23.255
    road_half = {
        "type": "LineString",
        "coordinates": [[77.403, 23.255], [77.407, 23.255]],
    }
    roads_fc = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "id": "road_1",
                "properties": {"name": "Main Highway", "id": "road_1"},
                "geometry": road_half,
            }
        ],
    }
    import_geojson_layer(db, "roads", "© OpenStreetMap contributors", roads_fc)

    # 3 & 4. Settlements: one inside hazard (77.402), one outside hazard (77.408)
    settlements_fc = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "id": "village_inside",
                "properties": {"name": "Flooded Hamlet", "id": "village_inside"},
                "geometry": {"type": "Point", "coordinates": [77.402, 23.255]},
            },
            {
                "type": "Feature",
                "id": "village_outside",
                "properties": {"name": "Dry Hamlet", "id": "village_outside"},
                "geometry": {"type": "Point", "coordinates": [77.408, 23.255]},
            },
        ],
    }
    import_geojson_layer(db, "settlements", "© OpenStreetMap contributors", settlements_fc)

    # Note: admin_boundaries and infrastructure are NOT loaded -> they will have 'no_data' status

    # Step D: Run Exposure Analysis
    report = run_exposure_analysis(db=db, assessment_id=aid)

    assert report.assessment_id == aid
    assert "Geographical overlap indicates potential exposure." in report.disclaimer
    assert "does not prove damage or inaccessibility." in report.disclaimer

    # Check Layer Summaries
    summary_by_layer = {s.layer_type: s for s in report.layers}

    # Buildings
    bldg_summary = summary_by_layer["buildings"]
    assert bldg_summary.data_status == "analysed"
    assert bldg_summary.features_tested == 3
    assert bldg_summary.features_exposed == 1  # Only bldg_half is exposed; bldg_touch is NOT

    # Roads
    road_summary = summary_by_layer["roads"]
    assert road_summary.data_status == "analysed"
    assert road_summary.features_tested == 1
    assert road_summary.features_exposed == 1

    # Settlements
    settle_summary = summary_by_layer["settlements"]
    assert settle_summary.data_status == "analysed"
    assert settle_summary.features_tested == 2
    assert settle_summary.features_exposed == 1

    # admin_boundaries -> no features loaded inside footprint -> no_data
    admin_summary = summary_by_layer["admin_boundaries"]
    assert admin_summary.data_status == "no_data"
    assert admin_summary.features_tested == 0
    assert admin_summary.features_exposed == 0

    # Check Exposed Features List
    features_by_name = {f.name: f for f in report.features}

    # 1. Building half covered = 50% (±0.5)
    f_bldg = features_by_name["Half Covered Hospital"]
    assert f_bldg.is_exposed is True
    assert f_bldg.measure == "area_m2"
    assert 49.5 <= f_bldg.exposure_percent <= 50.5
    assert f_bldg.coverage_percent == 100.0
    # Area must be in metric units (m2), not degrees:
    # A 0.004 deg x 0.004 deg building near latitude 23° is roughly 400m x 440m = ~170,000 m2
    assert f_bldg.total_value > 50000.0

    # 2. Road half covered = 50% (±0.5)
    f_road = features_by_name["Main Highway"]
    assert f_road.is_exposed is True
    assert f_road.measure == "length_m"
    assert 49.5 <= f_road.exposure_percent <= 50.5
    assert f_road.coverage_percent == 100.0
    assert f_road.total_value > 300.0  # In meters

    # 3. Settlement point inside = 100%
    f_settle_in = features_by_name["Flooded Hamlet"]
    assert f_settle_in.is_exposed is True
    assert f_settle_in.measure == "point"
    assert f_settle_in.exposure_percent == 100.0

    # 4. Safe School, Dry Hamlet, and Touching Edge Hall must NOT be in exposed features
    assert "Safe School" not in features_by_name
    assert "Dry Hamlet" not in features_by_name
    assert "Touching Edge Hall" not in features_by_name

    # Step E: Test Recomputation Does Not Duplicate Rows
    report_recomputed = run_exposure_analysis(db=db, assessment_id=aid)
    results_count = (
        db.scalar(
            select(func.count(ExposureResultModel.id)).where(
                ExposureResultModel.assessment_id == aid
            )
        )
        or 0
    )
    # Total features tested across analysed layers: 3 buildings + 1 road + 2 settlements = 6
    assert results_count == 6
    assert len(report_recomputed.features) == len(report.features)

    # Step F: Test GeoJSON Export
    geojson_out = get_exposure_geojson(db=db, assessment_id=aid)
    assert geojson_out["type"] == "FeatureCollection"
    assert len(geojson_out["features"]) == 3  # exactly the 3 exposed features
    for feat in geojson_out["features"]:
        assert feat["properties"]["is_exposed"] is True
        assert feat["geometry"]["type"] in ("Polygon", "LineString", "Point")


@pytest.mark.db
def test_exposure_api_endpoints_and_error_handling(
    exposure_db_session: Session,
    exposure_client: TestClient,
) -> None:
    """Test FastAPI exposure endpoints, non-georeferenced 409, and not-completed 409."""
    db = exposure_db_session
    client = exposure_client

    # 1. Non-existent assessment -> 404
    missing_id = uuid.uuid4()
    resp_404 = client.get(f"/api/assessments/{missing_id}/exposure")
    assert resp_404.status_code == 404
    assert resp_404.json()["error"]["code"] == "NOT_FOUND"

    # 2. Assessment still 'processing' -> 409 ASSESSMENT_NOT_COMPLETED
    processing_id = uuid.uuid4()
    db.add(
        AssessmentModel(
            assessment_id=processing_id,
            hazard_type="flood",
            status="processing",
            publication_status="published",
            source_name="Processing Test",
            is_georeferenced=True,
        )
    )
    db.commit()

    resp_proc = client.get(f"/api/assessments/{processing_id}/exposure")
    assert resp_proc.status_code == 409
    assert resp_proc.json()["error"]["code"] == "ASSESSMENT_NOT_COMPLETED"

    # 3. Assessment non-georeferenced -> 409 NOT_GEOREFERENCED
    non_georef_id = uuid.uuid4()
    db.add(
        AssessmentModel(
            assessment_id=non_georef_id,
            hazard_type="landslide",
            status="completed",
            publication_status="published",
            source_name="HDF5 Patch Test",
            is_georeferenced=False,
        )
    )
    db.commit()

    resp_ngeoref = client.get(f"/api/assessments/{non_georef_id}/exposure")
    assert resp_ngeoref.status_code == 409
    assert resp_ngeoref.json()["error"]["code"] == "NOT_GEOREFERENCED"

    resp_ngeoref_json = client.get(f"/api/assessments/{non_georef_id}/exposure.geojson")
    assert resp_ngeoref_json.status_code == 409
    assert resp_ngeoref_json.json()["error"]["code"] == "NOT_GEOREFERENCED"


@pytest.mark.db
def test_layers_api_crud_and_validation(
    exposure_db_session: Session,
    exposure_client: TestClient,
) -> None:
    """Test GET /api/layers, GET /api/layers/{layer_type}/features, and POST /api/layers."""
    client = exposure_client

    # 1. GET /api/layers returns summary for all 5 layers
    resp = client.get("/api/layers")
    assert resp.status_code == 200
    layers = resp.json()
    assert len(layers) == 5
    layer_types = [lyr["layer_type"] for lyr in layers]
    assert "roads" in layer_types
    assert "buildings" in layer_types

    # 2. POST /api/layers with valid GeoJSON
    valid_geojson = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "id": "bridge_42",
                "properties": {"name": "Narmada Bridge", "bridge": "yes"},
                "geometry": {
                    "type": "LineString",
                    "coordinates": [[77.40, 23.25], [77.41, 23.25]],
                },
            }
        ],
    }
    post_resp = client.post(
        "/api/layers",
        data={
            "layer_type": "infrastructure",
            "source": "© OpenStreetMap contributors",
        },
        files={
            "file": (
                "infra.geojson",
                json.dumps(valid_geojson).encode("utf-8"),
                "application/geo+json",
            )
        },
    )
    assert post_resp.status_code == 201
    assert post_resp.json()["feature_count"] == 1

    # 3. GET /api/layers/infrastructure/features with bbox query
    feat_resp = client.get(
        "/api/layers/infrastructure/features?bbox=77.39,23.24,77.42,23.26&limit=10"
    )
    assert feat_resp.status_code == 200
    data = feat_resp.json()
    assert data["type"] == "FeatureCollection"
    assert len(data["features"]) >= 1
    assert data["features"][0]["properties"]["name"] == "Narmada Bridge"
    assert data["truncated"] is False

    # 4. POST /api/layers with invalid geometry -> 422 INVALID_GEOMETRY
    bad_geojson = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "properties": {"name": "Bad road"},
                "geometry": {
                    "type": "Point",  # disallowed geometry for roads
                    "coordinates": [77.40, 23.25],
                },
            }
        ],
    }
    bad_resp = client.post(
        "/api/layers",
        data={"layer_type": "roads", "source": "test"},
        files={
            "file": (
                "bad.geojson",
                json.dumps(bad_geojson).encode("utf-8"),
                "application/geo+json",
            )
        },
    )
    assert bad_resp.status_code == 422
    assert bad_resp.json()["error"]["code"] == "INVALID_GEOMETRY"
