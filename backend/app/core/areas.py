"""Configurable monitoring areas configuration for NIRVYX.

Per prompt specifications:
The initial monitoring area is Bhopal, Madhya Pradesh; all areas are configurable.
"""

import json
import logging
import os
from dataclasses import asdict, dataclass
from typing import Any, Dict, Optional, Tuple

logger = logging.getLogger("nirvyx.areas")


@dataclass(frozen=True)
class MonitoredArea:
    """Geographic configuration for an automated satellite monitoring area."""

    area_id: str
    name: str
    state: str
    country: str
    # Bounding box in WGS84 EPSG:4326: (west, south, east, north)
    bbox: Tuple[float, float, float, float]
    center: Tuple[float, float]  # (latitude, longitude)
    description: str
    enabled: bool = True
    match_terms: Tuple[str, ...] = ()

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


# Default initial monitoring areas (Bhopal, Madhya Pradesh as required by prompt)
DEFAULT_MONITORED_AREAS: Dict[str, MonitoredArea] = {
    "bhopal": MonitoredArea(
        area_id="bhopal",
        name="Bhopal",
        state="Madhya Pradesh",
        country="India",
        bbox=(77.20, 23.10, 77.55, 23.35),
        center=(23.2599, 77.4126),
        description="Bhopal District and Urban Agglomeration (including Bhojtal / Upper Lake)",
        enabled=True,
        match_terms=("bhopal", "madhya pradesh"),
    ),
    "narmadapuram": MonitoredArea(
        area_id="narmadapuram",
        name="Narmadapuram",
        state="Madhya Pradesh",
        country="India",
        bbox=(77.60, 22.65, 77.95, 22.85),
        center=(22.7516, 77.7289),
        description="Narmadapuram (Hoshangabad) Narmada River basin floodplain",
        enabled=True,
        match_terms=("narmadapuram", "hoshangabad", "madhya pradesh"),
    ),
}


def get_monitored_areas() -> Dict[str, MonitoredArea]:
    """Retrieve all configured monitoring areas, including any overridden by env."""
    custom_areas_json = os.environ.get("MONITORED_AREAS_JSON")
    if not custom_areas_json:
        return dict(DEFAULT_MONITORED_AREAS)

    try:
        data = json.loads(custom_areas_json)
        areas: Dict[str, MonitoredArea] = {}
        for item in data:
            area = MonitoredArea(
                area_id=item["area_id"],
                name=item["name"],
                state=item.get("state", "India"),
                country=item.get("country", "India"),
                bbox=tuple(item["bbox"]),  # type: ignore
                center=tuple(item["center"]),  # type: ignore
                description=item.get("description", ""),
                enabled=item.get("enabled", True),
                match_terms=tuple(
                    item.get("match_terms")
                    or [item["name"].lower(), item.get("state", "india").lower()]
                ),
            )
            areas[area.area_id] = area
        return areas
    except Exception as exc:
        logger.warning("Failed to parse MONITORED_AREAS_JSON: %s. Using defaults.", exc)
        return dict(DEFAULT_MONITORED_AREAS)


def get_monitored_area(area_id: str) -> Optional[MonitoredArea]:
    """Retrieve a single configured area by its ID."""
    return get_monitored_areas().get(area_id)
