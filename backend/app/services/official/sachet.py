"""NDMA SACHET Common Alerting Protocol (CAP) RSS/XML integration with ETag caching.

Fetches https://sachet.ndma.gov.in/cap_public_website/rss/rss_india.xml using
mandatory If-None-Match ETag conditional requests, resolves linked CAP 1.2 XML
documents, handles Update/Cancel supersession and expiry, filters by monitored
area, and explicitly surfaces feed failure (never masking failure as 'No alerts').
"""

import json
import logging
import math
import re
import threading
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from typing import Any, Dict, List, Optional, Set, Tuple
from xml.etree.ElementTree import Element

import requests
from defusedxml import ElementTree as SafeET

from backend.app.core.areas import MonitoredArea, get_monitored_area
from backend.app.core.config import REPO_ROOT, get_settings
from backend.app.schemas.official import (
    OfficialAlertItem,
    OfficialAlertsResponse,
    OfficialPortalLink,
)

logger = logging.getLogger("nirvyx.official.sachet")

CAP_NS = "urn:oasis:names:tc:emergency:cap:1.2"
CONTENT_PATH = REPO_ROOT / "backend" / "app" / "content" / "safety_helplines.json"
USER_AGENT = "NIRVYX-Disaster-Assessment/1.0 (Student Project VIT Bhopal)"


@dataclass
class ParsedCapAlert:
    """Internal representation of a parsed CAP 1.2 alert with geometry and references."""

    identifier: str
    sender: str
    sent: Optional[datetime]
    status: str
    msg_type: str
    references: List[str]
    category: Optional[str]
    event: Optional[str]
    urgency: Optional[str]
    severity: Optional[str]
    certainty: Optional[str]
    effective: Optional[datetime]
    onset: Optional[datetime]
    expires: Optional[datetime]
    headline: str
    description: Optional[str]
    instruction: Optional[str]
    area_desc: List[str]
    polygons: List[List[Tuple[float, float]]] = field(default_factory=list)
    circles: List[Tuple[float, float, float]] = field(default_factory=list)
    language: Optional[str] = None
    source_url: str = ""

    def to_schema(self) -> OfficialAlertItem:
        return OfficialAlertItem(
            identifier=self.identifier,
            sender=self.sender,
            sent=self.sent,
            status=self.status,
            msg_type=self.msg_type,
            category=self.category,
            event=self.event,
            urgency=self.urgency,
            severity=self.severity,
            certainty=self.certainty,
            effective=self.effective,
            onset=self.onset,
            expires=self.expires,
            headline=self.headline,
            description=self.description,
            instruction=self.instruction,
            area_desc=self.area_desc,
            language=self.language,
            source_url=self.source_url,
        )


def _strip_ns(tag: str) -> str:
    return tag.split("}", 1)[1] if "}" in tag else tag


def _find_child_text(parent: Element, local_name: str) -> Optional[str]:
    for child in parent:
        if _strip_ns(child.tag) == local_name:
            if child.text is not None:
                text_val = child.text.strip()
                return text_val if text_val else None
            return None
    return None


def _find_children(parent: Element, local_name: str) -> List[Element]:
    return [child for child in parent if _strip_ns(child.tag) == local_name]


def _parse_iso_datetime(value: Optional[str]) -> Optional[datetime]:
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except ValueError:
        try:
            dt = parsedate_to_datetime(value.strip())
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return dt
        except (TypeError, ValueError):
            return None


def parse_cap_references(ref_str: Optional[str]) -> List[str]:
    """Extract referenced alert identifiers from CAP <references> attribute string.

    CAP 1.2 references are whitespace-separated triplets: `sender,identifier,sent`.
    """
    if not ref_str:
        return []
    identifiers: List[str] = []
    for token in ref_str.strip().split():
        parts = token.split(",")
        if len(parts) >= 2 and parts[1].strip():
            identifiers.append(parts[1].strip())
    return identifiers


def _parse_polygon_coords(poly_str: str) -> List[Tuple[float, float]]:
    """Parse CAP polygon string (`lat,lon lat,lon ...`) into `[(lon, lat), ...]`."""
    pts: List[Tuple[float, float]] = []
    for pair in poly_str.strip().split():
        parts = pair.split(",")
        if len(parts) >= 2:
            try:
                lat = float(parts[0])
                lon = float(parts[1])
                pts.append((lon, lat))
            except ValueError:
                continue
    return pts


def _parse_circle(circle_str: str) -> Optional[Tuple[float, float, float]]:
    """Parse CAP circle string (`lat,lon radius_km`) into `(lon, lat, radius_km)`."""
    parts = circle_str.strip().split()
    if len(parts) < 2:
        return None
    coords = parts[0].split(",")
    if len(coords) < 2:
        return None
    try:
        lat = float(coords[0])
        lon = float(coords[1])
        radius_km = float(parts[1])
        return (lon, lat, radius_km)
    except ValueError:
        return None


def parse_cap_xml(xml_bytes: bytes | str, source_url: str = "") -> Optional[ParsedCapAlert]:
    """Parse a CAP 1.2 XML alert payload cleanly using defusedxml."""
    raw_bytes = xml_bytes.encode("utf-8") if isinstance(xml_bytes, str) else xml_bytes
    root = SafeET.fromstring(raw_bytes)
    if _strip_ns(root.tag) != "alert":
        return None

    identifier = _find_child_text(root, "identifier") or ""
    if not identifier:
        return None

    sender = _find_child_text(root, "sender") or "NDMA SACHET"
    sent = _parse_iso_datetime(_find_child_text(root, "sent"))
    status = _find_child_text(root, "status") or "Actual"
    msg_type = _find_child_text(root, "msgType") or "Alert"
    references = parse_cap_references(_find_child_text(root, "references"))

    infos = _find_children(root, "info")
    chosen_info: Optional[Element] = None
    if infos:
        # Prefer English block if multiple <info> languages are present, else first
        for inf in infos:
            lang = (_find_child_text(inf, "language") or "").lower()
            if lang.startswith("en"):
                chosen_info = inf
                break
        if chosen_info is None:
            chosen_info = infos[0]

    category = _find_child_text(chosen_info, "category") if chosen_info is not None else None
    event = _find_child_text(chosen_info, "event") if chosen_info is not None else None
    urgency = _find_child_text(chosen_info, "urgency") if chosen_info is not None else None
    severity = _find_child_text(chosen_info, "severity") if chosen_info is not None else None
    certainty = _find_child_text(chosen_info, "certainty") if chosen_info is not None else None
    effective = (
        _parse_iso_datetime(_find_child_text(chosen_info, "effective"))
        if chosen_info is not None
        else None
    )
    onset = (
        _parse_iso_datetime(_find_child_text(chosen_info, "onset"))
        if chosen_info is not None
        else None
    )
    expires = (
        _parse_iso_datetime(_find_child_text(chosen_info, "expires"))
        if chosen_info is not None
        else None
    )
    headline = (
        (_find_child_text(chosen_info, "headline") or event or "Official CAP Alert")
        if chosen_info is not None
        else "Official CAP Alert"
    )
    description = _find_child_text(chosen_info, "description") if chosen_info is not None else None
    instruction = _find_child_text(chosen_info, "instruction") if chosen_info is not None else None
    language = _find_child_text(chosen_info, "language") if chosen_info is not None else None

    area_desc: List[str] = []
    polygons: List[List[Tuple[float, float]]] = []
    circles: List[Tuple[float, float, float]] = []

    area_source_infos = infos if infos else ([] if chosen_info is None else [chosen_info])
    for inf in area_source_infos:
        for area_el in _find_children(inf, "area"):
            desc = _find_child_text(area_el, "areaDesc")
            if desc and desc not in area_desc:
                area_desc.append(desc)
            for poly_el in _find_children(area_el, "polygon"):
                if poly_el.text:
                    coords = _parse_polygon_coords(poly_el.text)
                    if len(coords) >= 3:
                        polygons.append(coords)
            for circ_el in _find_children(area_el, "circle"):
                if circ_el.text:
                    parsed_c = _parse_circle(circ_el.text)
                    if parsed_c:
                        circles.append(parsed_c)

    return ParsedCapAlert(
        identifier=identifier,
        sender=sender,
        sent=sent,
        status=status,
        msg_type=msg_type,
        references=references,
        category=category,
        event=event,
        urgency=urgency,
        severity=severity,
        certainty=certainty,
        effective=effective,
        onset=onset,
        expires=expires,
        headline=headline,
        description=description,
        instruction=instruction,
        area_desc=area_desc,
        polygons=polygons,
        circles=circles,
        language=language,
        source_url=source_url,
    )


def resolve_active_alerts(
    alerts: List[ParsedCapAlert],
    now: Optional[datetime] = None,
) -> List[ParsedCapAlert]:
    """Drop expired alerts and handle CAP Update/Cancel supersession cleanly."""
    ref_now = now or datetime.now(timezone.utc)

    # Any identifier referenced by an Update or Cancel is superseded
    superseded_ids: Set[str] = set()
    for al in alerts:
        if al.msg_type in ("Update", "Cancel"):
            superseded_ids.update(al.references)

    active: List[ParsedCapAlert] = []
    seen_ids: Set[str] = set()
    for al in alerts:
        if al.status != "Actual":
            continue
        if al.msg_type == "Cancel":
            continue
        if al.identifier in superseded_ids or al.identifier in seen_ids:
            continue
        if al.expires is not None and al.expires <= ref_now:
            continue
        seen_ids.add(al.identifier)
        active.append(al)

    active.sort(key=lambda a: a.sent or datetime.min.replace(tzinfo=timezone.utc), reverse=True)
    return active


def _bbox_overlaps(
    bbox_a: Tuple[float, float, float, float],
    bbox_b: Tuple[float, float, float, float],
) -> bool:
    return not (
        bbox_a[2] < bbox_b[0]
        or bbox_a[0] > bbox_b[2]
        or bbox_a[3] < bbox_b[1]
        or bbox_a[1] > bbox_b[3]
    )


def alert_matches_area(alert: ParsedCapAlert, area: MonitoredArea) -> bool:
    """Return True if alert text mentions area/state keywords or geometry overlaps area bbox."""
    terms = area.match_terms or (area.name.lower(), area.state.lower())
    searchable = " ".join([*alert.area_desc, alert.headline or "", alert.description or ""]).lower()
    for term in terms:
        clean_term = term.strip().lower()
        if clean_term and re.search(rf"\b{re.escape(clean_term)}\b", searchable):
            return True

    for poly in alert.polygons:
        lons = [pt[0] for pt in poly]
        lats = [pt[1] for pt in poly]
        if _bbox_overlaps((min(lons), min(lats), max(lons), max(lats)), area.bbox):
            return True

    for lon, lat, radius_km in alert.circles:
        dlat = radius_km / 111.0
        dlon = radius_km / max(1.0, 111.0 * math.cos(math.radians(lat)))
        if _bbox_overlaps((lon - dlon, lat - dlat, lon + dlon, lat + dlat), area.bbox):
            return True

    return False


def load_official_portals() -> List[OfficialPortalLink]:
    """Load verified official portal links from versioned content JSON."""
    if not CONTENT_PATH.exists():
        return []
    with open(CONTENT_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)
    return [OfficialPortalLink(**p) for p in data.get("official_portals", [])]


class SachetFeedCache:
    """Thread-safe ETag-enabled cache for NDMA SACHET RSS + CAP XML alerts."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._etag: Optional[str] = None
        self._last_checked: Optional[datetime] = None
        self._last_checked_monotonic: float = 0.0
        self._cap_by_link: Dict[str, ParsedCapAlert] = {}
        self._raw_alerts: List[ParsedCapAlert] = []
        self._feed_status: str = "unavailable"
        self._error_message: Optional[str] = None

    def reset(self) -> None:
        with self._lock:
            self._etag = None
            self._last_checked = None
            self._last_checked_monotonic = 0.0
            self._cap_by_link.clear()
            self._raw_alerts = []
            self._feed_status = "unavailable"
            self._error_message = None

    def _fetch_rss_and_caps(self, settings: Any) -> Tuple[str, Optional[str], bool]:
        headers = {
            "User-Agent": USER_AGENT,
            "Accept": "application/xml, text/xml, application/rss+xml",
        }
        if self._etag:
            headers["If-None-Match"] = self._etag

        resp = requests.get(settings.SACHET_RSS_URL, headers=headers, timeout=15)
        if resp.status_code == 304:
            return ("ok", None, True)

        if resp.status_code != 200:
            return (
                "unavailable",
                f"NDMA SACHET feed returned HTTP {resp.status_code}.",
                False,
            )

        new_etag = resp.headers.get("ETag")
        rss_root = SafeET.fromstring(resp.content)
        channel = rss_root.find("channel")
        if channel is None:
            return ("unavailable", "NDMA SACHET RSS payload missing <channel>.", False)

        items = channel.findall("item")[: settings.SACHET_MAX_ITEMS]
        fetched_alerts: List[ParsedCapAlert] = []

        for item in items:
            link_el = item.find("link")
            link = link_el.text.strip() if link_el is not None and link_el.text else ""
            if not link:
                continue

            if link in self._cap_by_link:
                fetched_alerts.append(self._cap_by_link[link])
                continue

            try:
                cap_resp = requests.get(link, headers={"User-Agent": USER_AGENT}, timeout=10)
                if cap_resp.status_code == 200:
                    parsed = parse_cap_xml(cap_resp.content, source_url=link)
                    if parsed:
                        self._cap_by_link[link] = parsed
                        fetched_alerts.append(parsed)
                        continue
            except Exception as exc:
                logger.warning("Failed fetching CAP XML %s: %s", link, exc)

            # Fallback to RSS item metadata if CAP detail temporarily failed
            title_el = item.find("title")
            guid_el = item.find("guid")
            pub_el = item.find("pubDate")
            author_el = item.find("author")
            cat_el = item.find("category")
            guid_val = guid_el.text.strip() if guid_el is not None and guid_el.text else link
            title_val = (
                title_el.text.strip() if title_el is not None and title_el.text else "SACHET Alert"
            )
            fetched_alerts.append(
                ParsedCapAlert(
                    identifier=guid_val,
                    sender=(
                        author_el.text.strip()
                        if author_el is not None and author_el.text
                        else "NDMA SACHET"
                    ),
                    sent=_parse_iso_datetime(pub_el.text if pub_el is not None else None),
                    status="Actual",
                    msg_type="Alert",
                    references=[],
                    category=cat_el.text.strip() if cat_el is not None and cat_el.text else None,
                    event=None,
                    urgency=None,
                    severity=None,
                    certainty=None,
                    effective=None,
                    onset=None,
                    expires=None,
                    headline=title_val,
                    description=None,
                    instruction=None,
                    area_desc=[],
                    source_url=link,
                )
            )

        if new_etag:
            self._etag = new_etag
        self._raw_alerts = fetched_alerts
        return ("ok", None, False)

    def get_alerts(
        self,
        area_id: Optional[str] = "bhopal",
        scope: str = "area",
        force_refresh: bool = False,
    ) -> OfficialAlertsResponse:
        settings = get_settings()
        area = get_monitored_area(area_id) if area_id else None
        portals = load_official_portals()

        with self._lock:
            now_utc = datetime.now(timezone.utc)
            now_mono = time.monotonic()
            cache_fresh = (
                not force_refresh
                and self._last_checked is not None
                and self._feed_status == "ok"
                and (now_mono - self._last_checked_monotonic) < settings.SACHET_CACHE_TTL_SECONDS
            )

            was_cached = cache_fresh
            if not cache_fresh:
                try:
                    status_str, err_msg, not_modified = self._fetch_rss_and_caps(settings)
                    self._feed_status = status_str
                    self._error_message = err_msg
                    self._last_checked = now_utc
                    self._last_checked_monotonic = now_mono
                    was_cached = not_modified
                except Exception as exc:
                    logger.warning("Failed to fetch NDMA SACHET RSS feed: %s", exc)
                    self._feed_status = "unavailable"
                    self._error_message = (
                        f"Information unavailable from NDMA SACHET feed ({exc}). "
                        "Check the official SACHET portal directly."
                    )
                    self._last_checked = now_utc
                    self._last_checked_monotonic = now_mono
                    was_cached = False

            if self._feed_status != "ok":
                return OfficialAlertsResponse(
                    source_url=settings.SACHET_RSS_URL,
                    feed_status="unavailable",
                    area_id=area.area_id if area else area_id,
                    area_name=f"{area.name}, {area.state}" if area else None,
                    scope="all" if scope == "all" else "area",
                    last_checked=self._last_checked or now_utc,
                    etag=self._etag,
                    cached=False,
                    active_count=0,
                    alerts=[],
                    error_message=self._error_message
                    or "Information unavailable, check the official source.",
                    official_portals=portals,
                )

            active_all = resolve_active_alerts(self._raw_alerts, now=now_utc)
            if scope == "all" or area is None:
                selected = active_all
            else:
                selected = [al for al in active_all if alert_matches_area(al, area)]

            return OfficialAlertsResponse(
                source_url=settings.SACHET_RSS_URL,
                feed_status="ok",
                area_id=area.area_id if area else area_id,
                area_name=f"{area.name}, {area.state}" if area else None,
                scope="all" if scope == "all" else "area",
                last_checked=self._last_checked or now_utc,
                etag=self._etag,
                cached=was_cached,
                active_count=len(selected),
                alerts=[al.to_schema() for al in selected],
                error_message=None,
                official_portals=portals,
            )


_sachet_cache = SachetFeedCache()


def get_sachet_cache() -> SachetFeedCache:
    """Return global NDMA SACHET feed cache instance."""
    return _sachet_cache
