"""Phase 6 tests: Official NDMA SACHET CAP/RSS alerts, ETag caching, failure surfacing,
verified helplines, and versioned safety content.
"""

from datetime import datetime, timedelta, timezone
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
        d1 = r1.json()
        assert d1["feed_status"] == "ok"
        assert d1["etag"] == 'W/"sachet-etag-v1"'
        assert d1["cached"] is False
        assert d1["active_count"] == 1
        assert d1["alerts"][0]["headline"] == "Thunderstorm with Lightning in Bhopal"

        # Forced refresh sends If-None-Match and honours 304 Not Modified
        r2 = client.get("/api/official/alerts?area_id=bhopal&scope=area&refresh=true")
        assert r2.status_code == 200
        d2 = r2.json()
        assert d2["feed_status"] == "ok"
        assert d2["cached"] is True
        assert d2["active_count"] == 1

    assert seen_headers[2].get("If-None-Match") == 'W/"sachet-etag-v1"'
    cache.reset()


def test_sachet_feed_failure_returns_unavailable_never_no_alerts() -> None:
    cache = get_sachet_cache()
    cache.reset()
    client = TestClient(app)

    with patch(
        "backend.app.services.official.sachet.requests.get",
        side_effect=requests.ConnectionError("DNS timeout"),
    ):
        resp = client.get("/api/official/alerts?area_id=bhopal&refresh=true")
        assert resp.status_code == 200
        data = resp.json()
        assert data["feed_status"] == "unavailable"
        assert data["alerts"] == []
        assert data["error_message"]
        assert "https://sachet.ndma.gov.in" in data["portal_url"]
        portal_ids = {p["id"] for p in data["official_portals"]}
        assert {"ndma_sachet", "imd", "cwc_floodwatch", "gsi_bhusanket"} <= portal_ids

    with patch(
        "backend.app.services.official.sachet.requests.get",
        return_value=_mock_response(503),
    ):
        resp_503 = client.get("/api/official/alerts?area_id=bhopal&refresh=true")
        assert resp_503.status_code == 200
        assert resp_503.json()["feed_status"] == "unavailable"

    cache.reset()


def test_official_info_verified_helplines_and_safety_content() -> None:
    client = TestClient(app)
    resp = client.get("/api/official/info")
    assert resp.status_code == 200
    body_text = resp.text
    data = resp.json()

    # Pending / unverified numbers must never be published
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
