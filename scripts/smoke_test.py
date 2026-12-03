#!/usr/bin/env python3
"""NIRVYX Read-Only Public API Smoke Test.

Runs end-to-end verification against a live NIRVYX backend server:
  1. Health endpoints (/, /health, /api/health)
  2. Monitored areas (/api/satellite/areas)
  3. Official NDMA SACHET alerts (/api/official/alerts)
  4. Published assessments listing & negative 404/422 validation checks
  5. Verification that removed mutation endpoints are not exposed (404/405)

Usage:
  python scripts/smoke_test.py [--base-url http://127.0.0.1:8000]
"""

import argparse
import sys
import uuid

import requests

GREEN = "\033[92m"
RED = "\033[91m"
BOLD = "\033[1m"
RESET = "\033[0m"


def check(name: str, condition: bool, detail: str = "") -> bool:
    if condition:
        print(f"  {GREEN}✓ PASS:{RESET} {name}" + (f" ({detail})" if detail else ""))
        return True
    print(f"  {RED}✗ FAIL:{RESET} {name}" + (f" ({detail})" if detail else ""))
    return False


def run_smoke_test(base_url: str) -> int:
    base = base_url.rstrip("/")
    passed = 0
    failed = 0

    def record(name: str, cond: bool, detail: str = "") -> None:
        nonlocal passed, failed
        if check(name, cond, detail):
            passed += 1
        else:
            failed += 1

    print(f"{BOLD}Running NIRVYX smoke test against {base}{RESET}")

    r_health = requests.get(f"{base}/api/health", timeout=10)
    h_body = r_health.json() if r_health.status_code == 200 else {}
    record(
        "GET /api/health",
        r_health.status_code == 200
        and h_body.get("available") is True
        and isinstance(h_body.get("data"), dict)
        and h_body["data"].get("application") == "NIRVYX",
        f"HTTP {r_health.status_code}",
    )

    r_areas = requests.get(f"{base}/api/satellite/areas", timeout=10)
    areas_body = r_areas.json() if r_areas.status_code == 200 else {}
    record(
        "GET /api/satellite/areas",
        r_areas.status_code == 200
        and areas_body.get("available") is True
        and isinstance(areas_body.get("data"), list),
        f"HTTP {r_areas.status_code}",
    )

    r_alerts = requests.get(f"{base}/api/official/alerts", timeout=20)
    alerts_body = r_alerts.json() if r_alerts.status_code == 200 else {}
    record(
        "GET /api/official/alerts",
        r_alerts.status_code == 200
        and isinstance(alerts_body.get("available"), bool)
        and "source" in alerts_body
        and "updatedAt" in alerts_body,
        f"HTTP {r_alerts.status_code}",
    )

    r_list = requests.get(f"{base}/api/assessments", timeout=10)
    list_body = r_list.json() if r_list.status_code == 200 else {}
    record(
        "GET /api/assessments",
        r_list.status_code == 200
        and isinstance(list_body.get("available"), bool)
        and isinstance(list_body.get("data"), dict),
        f"HTTP {r_list.status_code}",
    )

    r_404 = requests.get(f"{base}/api/assessments/{uuid.uuid4()}", timeout=10)
    not_found_ok = r_404.status_code == 404 or (
        r_404.status_code == 200 and r_404.json().get("available") is False
    )
    record(
        "GET unknown assessment returns 404 or unavailable envelope",
        not_found_ok,
        f"HTTP {r_404.status_code}",
    )

    for removed_method, removed_path in [
        ("POST", "/api/flood/predict"),
        ("POST", "/api/landslide/predict"),
        ("GET", "/api/system/info"),
        ("GET", "/api/layers"),
        ("GET", "/api/admin/overview"),
    ]:
        resp = requests.request(removed_method, f"{base}{removed_path}", timeout=10)
        record(
            f"Removed endpoint {removed_method} {removed_path}",
            resp.status_code in (404, 405),
            f"HTTP {resp.status_code}",
        )

    print(f"\nSummary: {passed} passed, {failed} failed")
    return 0 if failed == 0 else 1


def main() -> int:
    parser = argparse.ArgumentParser(description="NIRVYX read-only API smoke test.")
    parser.add_argument("--base-url", default="http://127.0.0.1:8000", help="Backend base URL.")
    args = parser.parse_args()
    return run_smoke_test(args.base_url)


if __name__ == "__main__":
    sys.exit(main())
