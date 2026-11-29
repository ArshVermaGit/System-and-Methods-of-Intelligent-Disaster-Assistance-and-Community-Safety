#!/usr/bin/env python3
"""Generate clearly synthetic GeoJSON reference layers for local development and offline testing."""

import json
from pathlib import Path

OUT_DIR = Path("data/raw/osm")
OUT_DIR.mkdir(parents=True, exist_ok=True)

ATTRIBUTION = "© OpenStreetMap contributors (Synthetic local test dataset)"

# Sample Bhopal bounding box: [77.425, 23.225, 77.445, 23.245]
roads_fc = {
    "type": "FeatureCollection",
    "name": "OSM_roads_synthetic",
    "attribution": ATTRIBUTION,
    "features": [
        {
            "type": "Feature",
            "id": "way/synthetic_road_1",
            "properties": {
                "name": "Bhopal Bypass Highway",
                "highway": "primary",
                "source": ATTRIBUTION,
                "layer_type": "roads",
            },
            "geometry": {
                "type": "LineString",
                "coordinates": [
                    [77.426, 23.230],
                    [77.435, 23.235],
                    [77.444, 23.240],
                ],
            },
        },
        {
            "type": "Feature",
            "id": "way/synthetic_road_2",
            "properties": {
                "name": "Link Road No. 1",
                "highway": "secondary",
                "source": ATTRIBUTION,
                "layer_type": "roads",
            },
            "geometry": {
                "type": "LineString",
                "coordinates": [
                    [77.430, 23.225],
                    [77.432, 23.235],
                    [77.434, 23.245],
                ],
            },
        },
    ],
}

buildings_fc = {
    "type": "FeatureCollection",
    "name": "OSM_buildings_synthetic",
    "attribution": ATTRIBUTION,
    "features": [
        {
            "type": "Feature",
            "id": "way/synthetic_bldg_1",
            "properties": {
                "name": "District General Hospital",
                "building": "hospital",
                "source": ATTRIBUTION,
                "layer_type": "buildings",
            },
            "geometry": {
                "type": "Polygon",
                "coordinates": [
                    [
                        [77.431, 23.232],
                        [77.434, 23.232],
                        [77.434, 23.235],
                        [77.431, 23.235],
                        [77.431, 23.232],
                    ]
                ],
            },
        },
        {
            "type": "Feature",
            "id": "way/synthetic_bldg_2",
            "properties": {
                "name": "Higher Secondary School",
                "building": "school",
                "source": ATTRIBUTION,
                "layer_type": "buildings",
            },
            "geometry": {
                "type": "Polygon",
                "coordinates": [
                    [
                        [77.438, 23.238],
                        [77.441, 23.238],
                        [77.441, 23.241],
                        [77.438, 23.241],
                        [77.438, 23.238],
                    ]
                ],
            },
        },
    ],
}

settlements_fc = {
    "type": "FeatureCollection",
    "name": "OSM_settlements_synthetic",
    "attribution": ATTRIBUTION,
    "features": [
        {
            "type": "Feature",
            "id": "node/synthetic_settle_1",
            "properties": {
                "name": "Bhopal Central Town",
                "place": "town",
                "source": ATTRIBUTION,
                "layer_type": "settlements",
            },
            "geometry": {"type": "Point", "coordinates": [77.433, 23.234]},
        },
        {
            "type": "Feature",
            "id": "node/synthetic_settle_2",
            "properties": {
                "name": "Shahpura Suburb",
                "place": "village",
                "source": ATTRIBUTION,
                "layer_type": "settlements",
            },
            "geometry": {"type": "Point", "coordinates": [77.442, 23.242]},
        },
    ],
}

infrastructure_fc = {
    "type": "FeatureCollection",
    "name": "OSM_infrastructure_synthetic",
    "attribution": ATTRIBUTION,
    "features": [
        {
            "type": "Feature",
            "id": "node/synthetic_infra_1",
            "properties": {
                "name": "City Fire Station",
                "amenity": "fire_station",
                "source": ATTRIBUTION,
                "layer_type": "infrastructure",
            },
            "geometry": {"type": "Point", "coordinates": [77.432, 23.233]},
        },
        {
            "type": "Feature",
            "id": "way/synthetic_infra_2",
            "properties": {
                "name": "Narmada Water Bridge",
                "bridge": "yes",
                "source": ATTRIBUTION,
                "layer_type": "infrastructure",
            },
            "geometry": {
                "type": "LineString",
                "coordinates": [
                    [77.430, 23.230],
                    [77.436, 23.230],
                ],
            },
        },
    ],
}

admin_fc = {
    "type": "FeatureCollection",
    "name": "OSM_admin_boundaries_synthetic",
    "attribution": ATTRIBUTION,
    "features": [
        {
            "type": "Feature",
            "id": "relation/synthetic_admin_1",
            "properties": {
                "name": "Bhopal Municipal Ward 14",
                "boundary": "administrative",
                "admin_level": "8",
                "source": ATTRIBUTION,
                "layer_type": "admin_boundaries",
            },
            "geometry": {
                "type": "Polygon",
                "coordinates": [
                    [
                        [77.424, 23.224],
                        [77.448, 23.224],
                        [77.448, 23.246],
                        [77.424, 23.246],
                        [77.424, 23.224],
                    ]
                ],
            },
        }
    ],
}

layers = [
    ("roads", roads_fc),
    ("buildings", buildings_fc),
    ("settlements", settlements_fc),
    ("infrastructure", infrastructure_fc),
    ("admin_boundaries", admin_fc),
]

for name, fc in layers:
    out_file = OUT_DIR / f"{name}.geojson"
    with open(out_file, "w", encoding="utf-8") as f:
        json.dump(fc, f, indent=2)
    print(f"Created synthetic layer -> {out_file} ({len(fc['features'])} features)")

print("All synthetic sample OSM layers created successfully!")
