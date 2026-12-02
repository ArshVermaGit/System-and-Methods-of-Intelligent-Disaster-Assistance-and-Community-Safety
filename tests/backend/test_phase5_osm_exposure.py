"""Tests for Phase 5: Real OpenStreetMap exposure analysis, extract metadata, and ODbL rules."""

import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Generator
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from shapely.geometry import box, mapping
from sqlalchemy import text
from sqlalchemy.orm import Session

from backend.app.core.config import get_settings
from backend.app.database.models import AssessmentModel
from backend.app.database.session import get_db, get_db_sessionmaker
from backend.app.main import app
from backend.app.schemas.layer import OSM_ODBL_ATTRIBUTION
from backend.app.services.geospatial.exposure import get_exposure_report, run_exposure_analysis
from backend.app.services.geospatial.layers import import_geojson_layer, list_layers_summary
from backend.app.services.geospatial.osm_extract import (
    OSM_EXTRACT_PROVIDER,
    classify_facility_category,
    element_to_geojson_feature,
    parse_overpass_extract_date,
)
from tests.backend.test_exposure import get_verified_test_db_url


@pytest.fixture(scope="function")
def phase5_db_session() -> Generator[Session, None, None]:
    """Provide isolated test database session with clean geospatial tables."""
    test_db_url = get_verified_test_db_url()
    session_factory = get_db_sessionmaker(test_db_url)
    session = session_factory()
    try:
        session.execute(
            text(
                "TRUNCATE TABLE exposure_results, exposure_layer_summaries, "
                "geo_features, assessments, assessment_events, datasets, models CASCADE"
            )
        )
        session.commit()
    except Exception:
        session.rollback()

    try:
        yield session
    finally:
        session.rollback()
        try:
            session.execute(
                text(
                    "TRUNCATE TABLE exposure_results, exposure_layer_summaries, "
                    "geo_features, assessments, assessment_events, datasets, models CASCADE"
                )
            )
            session.commit()
        except Exception:
            session.rollback()
        session.close()


@pytest.fixture(scope="function")
def public_client(phase5_db_session: Session) -> Generator[TestClient, None, None]:
    def override_get_db():
        try:
            yield phase5_db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    client = TestClient(app)
    try:
        yield client
    finally:
        app.dependency_overrides.pop(get_db, None)


@pytest.fixture(scope="function")
def team_client(phase5_db_session: Session) -> Generator[TestClient, None, None]:
    def override_get_db():
        try:
            yield phase5_db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    client = TestClient(app, headers={"X-Team-Key": get_settings().TEAM_API_KEY})
    try:
        yield client
    finally:
        app.dependency_overrides.pop(get_db, None)


@pytest.mark.db
def test_exposure_excludes_permanent_water_and_measures_inundation_only(
    phase5_db_session: Session,
    tmp_path: Path,
    monkeypatch,
) -> None:
    """Overlap on permanent_water must NOT trigger potential flood exposure."""
    db = phase5_db_session
    monkeypatch.setenv("STORAGE_DIR", str(tmp_path))
    get_settings.cache_clear()

    try:
        aid = uuid.uuid4()
        result_dir = tmp_path / "flood" / str(aid)
        result_dir.mkdir(parents=True, exist_ok=True)

        # Two water classes in mask.geojson:
        # 1) permanent_water at [77.400, 23.250] -> [77.405, 23.255]
        # 2) inundated_water at [77.410, 23.250] -> [77.415, 23.255]
        perm_poly = box(77.400, 23.250, 77.405, 23.255)
        inun_poly = box(77.410, 23.250, 77.415, 23.255)
        footprint_poly = box(77.395, 23.245, 77.420, 23.260)

        with open(result_dir / "mask.geojson", "w", encoding="utf-8") as f:
            json.dump(
                {
                    "type": "FeatureCollection",
                    "features": [
                        {
                            "type": "Feature",
                            "properties": {"water_class": "permanent_water"},
                            "geometry": mapping(perm_poly),
                        },
                        {
                            "type": "Feature",
                            "properties": {"water_class": "inundated_water"},
                            "geometry": mapping(inun_poly),
                        },
                    ],
                },
                f,
            )

        from geoalchemy2.elements import WKTElement

        db.add(
            AssessmentModel(
                assessment_id=aid,
                hazard_type="flood",
                source_name="S1A_BHOPAL_TEST",
                status="completed",
                publication_status="published",
                is_georeferenced=True,
                result_path=str(result_dir),
                location=WKTElement(footprint_poly.wkt, srid=4326),
            )
        )
        db.commit()

        ext_dt = datetime(2026, 12, 1, 10, 0, 0, tzinfo=timezone.utc)

        # Building A sits inside permanent_water; Building B sits inside inundated_water
        import_geojson_layer(
            db=db,
            layer_type="buildings",
            source=OSM_ODBL_ATTRIBUTION,
            extract_date=ext_dt,
            extract_provider=OSM_EXTRACT_PROVIDER,
            geojson_data={
                "type": "FeatureCollection",
                "features": [
                    {
                        "type": "Feature",
                        "id": "way/bldg_perm",
                        "properties": {"name": "Lake Pier Structure", "building": "yes"},
                        "geometry": mapping(box(77.401, 23.251, 77.403, 23.253)),
                    },
                    {
                        "type": "Feature",
                        "id": "way/bldg_inun",
                        "properties": {"name": "Ward Office", "building": "civic"},
                        "geometry": mapping(box(77.411, 23.251, 77.413, 23.253)),
                    },
                ],
            },
        )

        # Road overlapping only permanent water vs road overlapping inundated water
        import_geojson_layer(
            db=db,
            layer_type="roads",
            source=OSM_ODBL_ATTRIBUTION,
            extract_date=ext_dt,
            extract_provider=OSM_EXTRACT_PROVIDER,
            geojson_data={
                "type": "FeatureCollection",
                "features": [
                    {
                        "type": "Feature",
                        "id": "way/road_perm",
                        "properties": {"name": "Lake Bridge Causeway", "highway": "secondary"},
                        "geometry": {
                            "type": "LineString",
                            "coordinates": [[77.401, 23.252], [77.404, 23.252]],
                        },
                    },
                    {
                        "type": "Feature",
                        "id": "way/road_inun",
                        "properties": {"name": "Flooded Street", "highway": "residential"},
                        "geometry": {
                            "type": "LineString",
                            "coordinates": [[77.411, 23.252], [77.414, 23.252]],
                        },
                    },
                ],
            },
        )

        # Infrastructure: hospital and school in inundated water, fire station in permanent water
        import_geojson_layer(
            db=db,
            layer_type="infrastructure",
            source=OSM_ODBL_ATTRIBUTION,
            extract_date=ext_dt,
            extract_provider=OSM_EXTRACT_PROVIDER,
            geojson_data={
                "type": "FeatureCollection",
                "features": [
                    {
                        "type": "Feature",
                        "id": "node/hosp_1",
                        "properties": {
                            "name": "Bhopal City Hospital",
                            "amenity": "hospital",
                            "facility_category": "hospital",
                        },
                        "geometry": {"type": "Point", "coordinates": [77.412, 23.252]},
                    },
                    {
                        "type": "Feature",
                        "id": "node/school_1",
                        "properties": {
                            "name": "Govt High School",
                            "amenity": "school",
                            "facility_category": "school",
                        },
                        "geometry": {"type": "Point", "coordinates": [77.413, 23.253]},
                    },
                    {
                        "type": "Feature",
                        "id": "node/fire_perm",
                        "properties": {
                            "name": "Lake Boat Station",
                            "amenity": "fire_station",
                            "facility_category": "emergency",
                        },
                        "geometry": {"type": "Point", "coordinates": [77.402, 23.252]},
                    },
                ],
            },
        )

        report = run_exposure_analysis(db=db, assessment_id=aid)

        assert "ODbL 1.0" in report.attribution
        assert "may be incomplete" in report.completeness_note
        assert "excluding JRC permanent water" in report.hazard_scope
        assert "potential exposure" in report.disclaimer.lower()

        exposed_names = {f.name for f in report.features}
        assert exposed_names == {
            "Ward Office",
            "Flooded Street",
            "Bhopal City Hospital",
            "Govt High School",
        }
        assert "Lake Pier Structure" not in exposed_names
        assert "Lake Bridge Causeway" not in exposed_names
        assert "Lake Boat Station" not in exposed_names

        assert report.facility_counts == {"hospital": 1, "school": 1}

        by_layer = {s.layer_type: s for s in report.layers}
        assert by_layer["buildings"].data_status == "analysed"
        assert by_layer["buildings"].features_tested == 2
        assert by_layer["buildings"].features_exposed == 1
        assert by_layer["buildings"].exposed_area_m2 > 0
        assert by_layer["buildings"].extract_date == ext_dt
        assert by_layer["buildings"].extract_provider == OSM_EXTRACT_PROVIDER

        assert by_layer["roads"].features_exposed == 1
        assert by_layer["roads"].exposed_length_m > 0

        # Settlements and admin_boundaries have no data -> status no_data (never 0 analysed)
        assert by_layer["settlements"].data_status == "no_data"
        assert by_layer["settlements"].extract_date is None
        assert by_layer["admin_boundaries"].data_status == "no_data"

        # Persisted retrieval matches
        saved_report = get_exposure_report(db=db, assessment_id=aid)
        assert saved_report.facility_counts == {"hospital": 1, "school": 1}
        assert {f.name for f in saved_report.features} == exposed_names
    finally:
        get_settings.cache_clear()


def test_osm_extract_conversion_and_relation_assembly() -> None:
    """Verify Overpass timestamp parsing, facility tagging, and relation polygon assembly."""
    raw_meta = {"osm3s": {"timestamp_osm_base": "2026-12-01T18:30:00Z"}}
    parsed_dt = parse_overpass_extract_date(raw_meta)
    assert parsed_dt == datetime(2026, 12, 1, 18, 30, 0, tzinfo=timezone.utc)

    assert classify_facility_category({"amenity": "hospital"}) == "hospital"
    assert classify_facility_category({"amenity": "school"}) == "school"
    assert classify_facility_category({"amenity": "fire_station"}) == "emergency"
    assert classify_facility_category({"social_facility": "shelter"}) == "emergency"
    assert classify_facility_category({"bridge": "yes"}) == "bridge"

    # Relation with two split outer segments forming a closed box
    relation_elem = {
        "type": "relation",
        "id": 99001,
        "tags": {"name": "Bhopal Ward", "boundary": "administrative", "admin_level": "8"},
        "members": [
            {
                "role": "outer",
                "geometry": [
                    {"lon": 77.40, "lat": 23.25},
                    {"lon": 77.41, "lat": 23.25},
                    {"lon": 77.41, "lat": 23.26},
                ],
            },
            {
                "role": "outer",
                "geometry": [
                    {"lon": 77.41, "lat": 23.26},
                    {"lon": 77.40, "lat": 23.26},
                    {"lon": 77.40, "lat": 23.25},
                ],
            },
        ],
    }
    feat = element_to_geojson_feature(relation_elem, "admin_boundaries")
    assert feat is not None
    assert feat["id"] == "relation/99001"
    assert feat["geometry"]["type"] == "Polygon"
    assert feat["properties"]["source"] == OSM_ODBL_ATTRIBUTION


@pytest.mark.db
def test_layer_management_requires_team_auth_and_sync_osm(
    public_client: TestClient,
    team_client: TestClient,
    phase5_db_session: Session,
    tmp_path: Path,
    monkeypatch,
) -> None:
    """Verify POST /api/layers and POST /api/layers/sync-osm enforce team auth."""
    monkeypatch.setenv("STORAGE_DIR", str(tmp_path / "results"))
    get_settings.cache_clear()

    try:
        # 1. Public caller blocked on POST /api/layers and /sync-osm
        unauth_upload = public_client.post(
            "/api/layers",
            data={"layer_type": "roads", "source": "Test"},
            files={"file": ("r.geojson", b"{}", "application/geo+json")},
        )
        assert unauth_upload.status_code == 401

        unauth_sync = public_client.post("/api/layers/sync-osm", json={"area_id": "bhopal"})
        assert unauth_sync.status_code == 401

        # 2. Team caller can sync real Overpass JSON payload and extract_date is stored
        fake_overpass_response = {
            "osm3s": {"timestamp_osm_base": "2026-12-01T12:00:00Z"},
            "elements": [
                {
                    "type": "node",
                    "id": 5001,
                    "lat": 23.255,
                    "lon": 77.412,
                    "tags": {"name": "Hamidia Hospital", "amenity": "hospital"},
                }
            ],
        }
        with patch(
            "backend.app.services.geospatial.osm_extract.query_overpass",
            return_value=fake_overpass_response,
        ):
            res = team_client.post(
                "/api/layers/sync-osm",
                json={"area_id": "bhopal", "layers": ["infrastructure"]},
            )
        assert res.status_code == 200
        body = res.json()
        assert body["area_id"] == "bhopal"
        assert body["imported_counts"]["infrastructure"] == 1
        assert "ODbL 1.0" in body["attribution"]
        assert "incomplete" in body["completeness_note"].lower()
        assert body["extract_date"].startswith("2026-12-01T12:00:00")

        summaries = {s.layer_type: s for s in list_layers_summary(phase5_db_session)}
        assert summaries["infrastructure"].feature_count == 1
        assert summaries["infrastructure"].extract_date is not None
        assert summaries["infrastructure"].extract_provider == OSM_EXTRACT_PROVIDER
    finally:
        get_settings.cache_clear()
