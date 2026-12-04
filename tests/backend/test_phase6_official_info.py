"""Official NDMA SACHET CAP/RSS alerts tests and static frontend helpline/safety verification."""

import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import MagicMock, patch

import requests
from fastapi.testclient import TestClient

from backend.app.core.areas import get_monitored_area
from backend.app.main import app
from backend.app.services.official.sachet import (
    alert_matches_area,
    get_sachet_cache,
    parse_cap_xml,
    resolve_active_alerts,
)


def _build_cap_xml(
    *,
    identifier: str,
    sender: str = "imd.gov.in",
    sent: str = "2026-12-01T08:20:00+05:30",
    status: str = "Actual",
    msg_type: str = "Alert",
    references: str | None = None,
    headline: str = "Heavy Rain Warning for Bhopal",
    description: str = "Heavy rainfall likely over Bhopal district.",
    instruction: str = "Avoid low-lying waterlogged roads.",
    area_desc: str = "Bhopal, Madhya Pradesh",
    polygon: str | None = "23.10,77.25 23.40,77.25 23.40,77.55 23.10,77.55 23.10,77.25",
    expires: str = "2026-12-05T12:00:00+05:30",
) -> bytes:
    ref_tag = f"<references>{references}</references>" if references else ""
    poly_tag = f"<polygon>{polygon}</polygon>" if polygon else ""
    xml = f"""<?xml version="1.0" encoding="UTF-8"?>
<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">
  <identifier>{identifier}</identifier>
  <sender>{sender}</sender>
  <sent>{sent}</sent>
  <status>{status}</status>
  <msgType>{msg_type}</msgType>
  <scope>Public</scope>
  {ref_tag}
  <info>
    <language>en-IN</language>
    <category>Met</category>
    <event>Heavy Rain</event>
    <urgency>Expected</urgency>
    <severity>Moderate</severity>
    <certainty>Likely</certainty>
    <effective>{sent}</effective>
    <expires>{expires}</expires>
    <headline>{headline}</headline>
    <description>{description}</description>
    <instruction>{instruction}</instruction>
    <area>
      <areaDesc>{area_desc}</areaDesc>
      {poly_tag}
    </area>
  </info>
</alert>
"""
    return xml.encode("utf-8")


def _mock_response(
    status_code: int,
    content: bytes = b"",
    headers: dict | None = None,
) -> MagicMock:
    resp = MagicMock()
    resp.status_code = status_code
    resp.content = content
    resp.headers = headers or {}
    return resp


def test_cap_xml_parsing_and_area_matching() -> None:
    xml_bytes = _build_cap_xml(
        identifier="IN-TEST-1",
        headline="Heavy Rain Warning for Bhopal",
        area_desc="Bhopal District, Madhya Pradesh",
    )
    parsed = parse_cap_xml(
        xml_bytes,
        source_url="https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=IN-TEST-1",
    )
    assert parsed is not None
    assert parsed.identifier == "IN-TEST-1"
    assert parsed.headline == "Heavy Rain Warning for Bhopal"
    assert parsed.description == "Heavy rainfall likely over Bhopal district."
    assert parsed.instruction == "Avoid low-lying waterlogged roads."

    bhopal = get_monitored_area("bhopal")
    assert bhopal is not None
    assert alert_matches_area(parsed, bhopal) is True

    assam_xml = _build_cap_xml(
        identifier="IN-TEST-ASSAM",
        headline="Flood Advisory in Kamrup",
        description="River Brahmaputra rising.",
        area_desc="Kamrup, Assam",
        polygon="26.0,91.5 26.2,91.5 26.2,91.9 26.0,91.9 26.0,91.5",
    )
    assam_parsed = parse_cap_xml(assam_xml)
    assert assam_parsed is not None
    assert alert_matches_area(assam_parsed, bhopal) is False


def test_cap_expiry_update_and_cancel_resolution() -> None:
    now = datetime(2026, 12, 2, 7, 0, tzinfo=timezone.utc)
    past = (now - timedelta(hours=2)).isoformat()
    future = (now + timedelta(hours=6)).isoformat()

    expired = parse_cap_xml(_build_cap_xml(identifier="ID-EXPIRED", expires=past))
    orig_for_update = parse_cap_xml(
        _build_cap_xml(identifier="ID-ORIG-UPD", headline="Initial warning", expires=future)
    )
    update_msg = parse_cap_xml(
        _build_cap_xml(
            identifier="ID-UPDATE-2",
            msg_type="Update",
            references="imd.gov.in,ID-ORIG-UPD,2026-12-02T05:00:00+00:00",
            headline="Updated warning",
            expires=future,
        )
    )
    orig_for_cancel = parse_cap_xml(
        _build_cap_xml(identifier="ID-ORIG-CAN", headline="To cancel", expires=future)
    )
    cancel_msg = parse_cap_xml(
        _build_cap_xml(
            identifier="ID-CANCEL-2",
            msg_type="Cancel",
            references="imd.gov.in,ID-ORIG-CAN,2026-12-02T05:00:00+00:00",
            headline="Cancelled warning",
            expires=future,
        )
    )

    resolved = resolve_active_alerts(
        [a for a in [expired, orig_for_update, update_msg, orig_for_cancel, cancel_msg] if a],
        now=now,
    )
    resolved_ids = [a.identifier for a in resolved]
    assert resolved_ids == ["ID-UPDATE-2"]


def test_sachet_etag_if_none_match_and_304_caching() -> None:
    cache = get_sachet_cache()
    cache.reset()

    future_exp = (datetime.now(timezone.utc) + timedelta(hours=12)).isoformat()
    cap_link = "https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=BHOPAL-1"
    rss_xml = f"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>NDMA CAP Alerts</title>
    <item>
      <title>Thunderstorm over Bhopal</title>
      <link>{cap_link}</link>
      <guid>BHOPAL-1</guid>
    </item>
  </channel>
</rss>
""".encode("utf-8")
    cap_xml = _build_cap_xml(
        identifier="BHOPAL-1",
        headline="Thunderstorm with Lightning in Bhopal",
        area_desc="Bhopal, Madhya Pradesh",
        expires=future_exp,
    )

    seen_headers: list[dict] = []

    def fake_get(url: str, headers: dict | None = None, timeout: int = 15) -> MagicMock:
        seen_headers.append(dict(headers or {}))
        if "rss_india.xml" in url:
            if (headers or {}).get("If-None-Match") == 'W/"sachet-etag-v1"':
                return _mock_response(304)
            return _mock_response(200, rss_xml, headers={"ETag": 'W/"sachet-etag-v1"'})
        return _mock_response(200, cap_xml)

    client = TestClient(app)
    with patch("backend.app.services.official.sachet.requests.get", side_effect=fake_get):
        r1 = client.get("/api/official/alerts?area_id=bhopal&scope=area")
        assert r1.status_code == 200
        b1 = r1.json()
        assert set(b1.keys()) == {"available", "data", "source", "updatedAt"}
        assert b1["available"] is True
        assert b1["updatedAt"] is not None
        d1 = b1["data"]
        assert d1["etag"] == 'W/"sachet-etag-v1"'
        assert d1["cached"] is False
        assert d1["active_count"] == 1
        assert d1["alerts"][0]["headline"] == "Thunderstorm with Lightning in Bhopal"

        r2 = client.get("/api/official/alerts?area_id=bhopal&scope=area&refresh=true")
        assert r2.status_code == 200
        b2 = r2.json()
        assert b2["available"] is True
        assert b2["updatedAt"] == b1["updatedAt"]
        d2 = b2["data"]
        assert d2["cached"] is True
        assert d2["active_count"] == 1

    assert seen_headers[2].get("If-None-Match") == 'W/"sachet-etag-v1"'
    cache.reset()


def test_sachet_feed_returns_html_error_page_without_parser_leak(caplog) -> None:
    """When SACHET returns non-CAP HTML, fail cleanly without leaking parser errors."""
    cache = get_sachet_cache()
    cache.reset()
    client = TestClient(app)

    html_error_page = b"""<html>
<head>
<META http-equiv="Content-Type" content="text/html; charset=UTF-8">
<title>Service Notice</title>
</head>
<body><h1>Temporarily Unavailable</h1></body>
</html>"""

    with caplog.at_level("WARNING", logger="nirvyx.official.sachet"):
        with patch(
            "backend.app.services.official.sachet.requests.get",
            return_value=_mock_response(
                200,
                html_error_page,
                headers={"Content-Type": "text/html;charset=UTF-8"},
            ),
        ):
            resp = client.get("/api/official/alerts?area_id=bhopal&refresh=true")
            assert resp.status_code == 200
            body = resp.json()
            assert set(body.keys()) == {"available", "data", "source", "updatedAt"}
            assert body["available"] is False
            assert body["updatedAt"] is None
            assert body["data"]["alerts"] == []
            assert body["data"]["active_count"] == 0
            assert body["data"]["message"] == "Official alerts are not available."
            assert "mismatched tag" not in resp.text.lower()
            assert "line 10" not in resp.text.lower()
            assert "traceback" not in resp.text.lower()

    log_text = "\n".join(rec.getMessage() for rec in caplog.records)
    assert "status=200" in log_text
    assert "text/html;charset=UTF-8" in log_text
    assert "Temporarily Unavailable" in log_text
    cache.reset()


def test_sachet_xslt_html_index_parses_official_cap_xml() -> None:
    """Verify SACHET's XSLT-rendered text/html index resolves official FetchXMLFile CAP XMLs."""
    cache = get_sachet_cache()
    cache.reset()
    future_exp = (datetime.now(timezone.utc) + timedelta(hours=8)).isoformat()
    cap_link = "https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=HTML-CAP-1"
    sachet_html = (
        '<html><head><META http-equiv="Content-Type" content="text/html; charset=UTF-8">\n'
        "<title>All India: CAP Disaster Alert Feeds</title></head><body>\n"
        '<div id="logo"></div>\n'
        f'<dl><dd><a href="{cap_link}">Heavy Rain Alert Bhopal</a></dd></dl>\n'
        "</body></html>"
    ).encode("utf-8")
    cap_xml = _build_cap_xml(
        identifier="HTML-CAP-1",
        headline="Heavy Rain in Bhopal",
        area_desc="Bhopal, Madhya Pradesh",
        expires=future_exp,
    )

    def fake_get(url: str, headers: dict | None = None, timeout: int = 15) -> MagicMock:
        if "rss_india.xml" in url:
            return _mock_response(
                200,
                sachet_html,
                headers={"Content-Type": "text/html;charset=UTF-8"},
            )
        return _mock_response(200, cap_xml, headers={"Content-Type": "text/xml;charset=UTF-8"})

    client = TestClient(app)
    with patch("backend.app.services.official.sachet.requests.get", side_effect=fake_get):
        resp = client.get("/api/official/alerts?area_id=bhopal&scope=area&refresh=true")
        assert resp.status_code == 200
        body = resp.json()
        assert body["available"] is True
        assert body["data"]["active_count"] == 1
        assert body["data"]["alerts"][0]["identifier"] == "HTML-CAP-1"
    cache.reset()


def test_sachet_feed_timeout_and_non_200_return_unavailable_no_leak() -> None:
    cache = get_sachet_cache()
    cache.reset()
    client = TestClient(app)

    with patch(
        "backend.app.services.official.sachet.requests.get",
        side_effect=requests.Timeout("Read timed out after 15 seconds"),
    ):
        resp = client.get("/api/official/alerts?area_id=bhopal&refresh=true")
        assert resp.status_code == 200
        body = resp.json()
        assert set(body.keys()) == {"available", "data", "source", "updatedAt"}
        assert body["available"] is False
        assert body["updatedAt"] is None
        assert body["data"]["alerts"] == []
        assert body["data"]["message"] == "Official alerts are not available."
        assert "timed out" not in resp.text.lower()
        assert "https://sachet.ndma.gov.in" in body["data"]["portal_url"]

    with patch(
        "backend.app.services.official.sachet.requests.get",
        return_value=_mock_response(
            503,
            b"Service Unavailable",
            headers={"Content-Type": "text/plain"},
        ),
    ):
        resp_503 = client.get("/api/official/alerts?area_id=bhopal&refresh=true")
        assert resp_503.status_code == 200
        b503 = resp_503.json()
        assert b503["available"] is False
        assert b503["updatedAt"] is None
        assert b503["data"]["message"] == "Official alerts are not available."

    cache.reset()


def test_sachet_cached_alerts_keep_real_fetch_time_and_drop_expired_alerts() -> None:
    """Cached alerts preserve original fetch timestamp and evict alerts once expired."""
    cache = get_sachet_cache()
    cache.reset()

    t0 = datetime(2026, 12, 3, 10, 0, 0, tzinfo=timezone.utc)
    t1 = datetime(2026, 12, 3, 10, 10, 0, tzinfo=timezone.utc)

    short_cap_link = "https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=SHORT-1"
    long_cap_link = "https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=LONG-1"
    rss_xml = f"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>NDMA CAP Alerts</title>
  <item><title>Short</title><link>{short_cap_link}</link><guid>SHORT-1</guid></item>
  <item><title>Long</title><link>{long_cap_link}</link><guid>LONG-1</guid></item>
</channel></rss>""".encode("utf-8")

    short_xml = _build_cap_xml(
        identifier="SHORT-1",
        headline="Expiring Alert",
        expires=(t0 + timedelta(minutes=5)).isoformat(),
    )
    long_xml = _build_cap_xml(
        identifier="LONG-1",
        headline="Ongoing Alert",
        expires=(t0 + timedelta(hours=6)).isoformat(),
    )

    def fake_get(url: str, headers: dict | None = None, timeout: int = 15) -> MagicMock:
        if "rss_india.xml" in url:
            return _mock_response(200, rss_xml, headers={"Content-Type": "application/xml"})
        if "SHORT-1" in url:
            return _mock_response(200, short_xml, headers={"Content-Type": "text/xml"})
        return _mock_response(200, long_xml, headers={"Content-Type": "text/xml"})

    class _FakeDatetime(datetime):
        current = t0

        @classmethod
        def now(cls, tz=None):  # type: ignore[override]
            return cls.current

    client = TestClient(app)
    with patch("backend.app.services.official.sachet.requests.get", side_effect=fake_get):
        with patch("backend.app.services.official.sachet.datetime", _FakeDatetime):
            r1 = client.get("/api/official/alerts?area_id=bhopal&scope=all")
            assert r1.status_code == 200
            b1 = r1.json()
            assert b1["available"] is True
            assert b1["data"]["cached"] is False
            assert b1["data"]["active_count"] == 2
            first_updated_at = b1["updatedAt"]

            # 10 minutes later (within 30-min cache TTL), SHORT-1 is expired and must be dropped,
            # while updatedAt stays t0 (the real upstream fetch time).
            _FakeDatetime.current = t1
            r2 = client.get("/api/official/alerts?area_id=bhopal&scope=all")
            assert r2.status_code == 200
            b2 = r2.json()
            assert b2["available"] is True
            assert b2["data"]["cached"] is True
            assert b2["data"]["active_count"] == 1
            assert [a["identifier"] for a in b2["data"]["alerts"]] == ["LONG-1"]
            assert b2["updatedAt"] == first_updated_at

    cache.reset()


def test_sachet_empty_alerts_distinct_from_failure() -> None:
    """Zero active alerts returns available=True with updatedAt, distinct from available=False."""
    cache = get_sachet_cache()
    cache.reset()
    empty_rss = b"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>NDMA CAP Alerts</title></channel></rss>"""

    client = TestClient(app)
    with patch(
        "backend.app.services.official.sachet.requests.get",
        return_value=_mock_response(200, empty_rss, headers={"Content-Type": "application/xml"}),
    ):
        resp = client.get("/api/official/alerts?area_id=bhopal&refresh=true")
        assert resp.status_code == 200
        body = resp.json()
        assert body["available"] is True
        assert body["updatedAt"] is not None
        assert body["data"]["alerts"] == []
        assert body["data"]["active_count"] == 0
    cache.reset()


def test_static_frontend_official_info_verified_helplines_and_safety() -> None:
    static_path = Path("frontend/src/data/officialInfo.json")
    assert static_path.exists()
    body_text = static_path.read_text(encoding="utf-8")
    data = json.loads(body_text)

    for forbidden in ("1070", "1077", "1078"):
        assert forbidden not in body_text

    helplines = data["helplines"]
    assert helplines[0]["number"] == "112"
    assert helplines[0]["is_primary"] is True

    numbers = [h["number"] for h in helplines]
    assert numbers == ["112", "1079", "108", "101", "100", "+91-11-26701728"]
    for entry in helplines:
        assert entry["tel_href"].startswith("tel:")
        assert entry["source_url"].startswith("https://")
        assert entry["last_checked"]

    safety_ids = [s["id"] for s in data["safety_sections"]]
    assert safety_ids == ["floods", "urban_floods", "landslides"]
    for section in data["safety_sections"]:
        assert section["summary_label"].startswith("Summarised from ")
        assert section["last_checked"]
        assert section["review_status"]
        assert len(section["sources"]) >= 1
        assert section["sources"][0]["url"].startswith("https://")


def test_static_india_locations_dataset_validity() -> None:
    loc_path = Path("frontend/src/data/indiaLocations.json")
    credits_path = Path("CREDITS.md")
    assert loc_path.exists()
    assert credits_path.exists()

    payload = json.loads(loc_path.read_text(encoding="utf-8"))
    assert "GeoNames" in payload["source"]
    assert "CC BY 4.0" in payload["licence"]
    assert "Does not include every village" in payload["coverage_note"]

    locations = payload["locations"]
    assert len(locations) >= 4000
    states = {row["state"] for row in locations}
    districts = {(row["state"], row["district"]) for row in locations if row["district"]}
    assert len(states) == 36
    assert len(districts) >= 750

    for row in locations:
        assert 6.0 <= row["lat"] <= 38.0
        assert 67.0 <= row["lon"] <= 98.0

    aurangabad_states = {row["state"] for row in locations if row["city"].lower() == "aurangabad"}
    assert {"Maharashtra", "Bihar"}.issubset(aurangabad_states)


def test_static_verified_helplines_and_coverage_report() -> None:
    helplines_path = Path("frontend/src/data/helplines.json")
    coverage_path = Path("HELPLINE_COVERAGE.md")
    loc_path = Path("frontend/src/data/indiaLocations.json")
    assert helplines_path.exists()
    assert coverage_path.exists()

    loc_payload = json.loads(loc_path.read_text(encoding="utf-8"))
    valid_districts = {
        (row["state"], row["district"]) for row in loc_payload["locations"] if row["district"]
    }

    payload = json.loads(helplines_path.read_text(encoding="utf-8"))
    helplines = payload["helplines"]
    assert len(helplines) >= 100

    all_numbers = {h["number"] for h in helplines}
    for required in ("112", "1079", "108", "101", "100", "+91-11-26701728"):
        assert required in all_numbers

    allowed_domains = (".gov.in", ".nic.in", "gsdma.org", "osdma.org")
    for entry in helplines:
        assert entry["state"]
        assert entry["service"]
        assert entry["number"]
        assert entry["tel_href"].startswith("tel:")
        assert entry["category"] in ("general", "flood", "landslide")
        assert entry["source_url"].startswith("https://")
        assert any(dom in entry["source_url"] for dom in allowed_domains)
        assert entry["date_checked"]
        if entry["district"] is not None:
            assert (entry["state"], entry["district"]) in valid_districts

    coverage_text = coverage_path.read_text(encoding="utf-8")
    assert "Full district coverage across India is **not** claimed" in coverage_text
