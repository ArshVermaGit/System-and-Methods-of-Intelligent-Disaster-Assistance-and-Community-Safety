"""Tests for NIRVYX read-only backend API endpoints, error shapes, CORS, and rate limiting."""

from fastapi import APIRouter
from fastapi.testclient import TestClient
from pydantic import BaseModel

from backend.app.main import app, create_app

client = TestClient(app)


def test_app_starts_cleanly():
    """Verify fresh app creation without environment variables or dependencies."""
    new_app = create_app()
    assert new_app.title == "NIRVYX API"
    assert new_app.version == "1.0.0"


def test_root_endpoint():
    """Verify GET / root endpoint."""
    response = client.get("/")
    assert response.status_code == 200
    body = response.json()
    assert set(body.keys()) == {"available", "data", "source", "updatedAt"}
    assert body["available"] is True
    data = body["data"]
    assert (
        data["project"]
        == "System and Methods of Intelligent Disaster Assistance and Community Safety"
    )
    assert data["phase"] == "EPICS Phase I"
    assert data["status"] == "operational"
    assert data["docs"] == "/docs"


def test_legacy_health_endpoint():
    """Verify GET /health legacy endpoint."""
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert set(body.keys()) == {"available", "data", "source", "updatedAt"}
    assert body["available"] is True
    data = body["data"]
    assert data["status"] == "healthy"
    assert data["service"] == "backend"
    assert "environment" in data


def test_api_health_endpoint():
    """Verify GET /api/health returns consistent envelope and NIRVYX identity."""
    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert set(body.keys()) == {"available", "data", "source", "updatedAt"}
    assert body["available"] is True
    data = body["data"]
    assert data["status"] == "running"
    assert data["application"] == "NIRVYX"
    assert data["version"] == "1.0.0"


def test_removed_endpoints_are_not_exposed():
    """Verify removed team, upload, exposure, layer, and translation routes return 404/405."""
    removed = [
        ("POST", "/api/flood/predict"),
        ("POST", "/api/landslide/predict"),
        ("POST", "/api/satellite/fetch"),
        ("GET", "/api/system/info"),
        ("GET", "/api/public/config"),
        ("GET", "/api/layers"),
        ("POST", "/api/layers"),
        ("POST", "/api/layers/sync-osm"),
        ("GET", "/api/official/info"),
        ("POST", "/api/admin/auth/verify"),
        ("GET", "/api/admin/overview"),
        ("GET", "/api/admin/translations/hi"),
        ("POST", "/api/admin/translations/hi/approve"),
    ]
    for method, path in removed:
        resp = client.request(method, path)
        assert resp.status_code in (
            404,
            405,
        ), f"Expected 404/405 for {method} {path}, got {resp.status_code}"


def test_not_found_error_envelope():
    """Verify 404 errors use standard error envelope."""
    response = client.get("/api/nonexistent-endpoint-test-404")
    assert response.status_code == 404
    data = response.json()

    assert "error" in data
    assert data["error"]["code"] == "NOT_FOUND"
    assert "message" in data["error"]
    assert isinstance(data["error"]["details"], dict)


def test_validation_error_envelope():
    """Verify 422 validation errors use standard error envelope."""
    local_app = create_app()
    test_router = APIRouter()

    class TestPayload(BaseModel):
        count: int

    @test_router.post("/test-validation")
    def sample_endpoint(payload: TestPayload):
        return {"count": payload.count}

    local_app.include_router(test_router)
    local_client = TestClient(local_app)

    response = local_client.post("/test-validation", json={"count": "invalid-non-integer"})
    assert response.status_code == 422
    data = response.json()

    assert "error" in data
    assert data["error"]["code"] == "VALIDATION_ERROR"
    assert "validation_errors" in data["error"]["details"]


def test_cors_allowed_origin():
    """Verify CORS headers for allowed origin http://localhost:5173."""
    response = client.get(
        "/api/health",
        headers={"Origin": "http://localhost:5173"},
    )
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost:5173"


def test_cors_rejected_origin():
    """Verify CORS does not allow unauthorized origins."""
    response = client.get(
        "/api/health",
        headers={"Origin": "http://unauthorized-domain.com"},
    )
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") != "http://unauthorized-domain.com"


def test_database_down_degrades_gracefully_and_preserves_envelope():
    """When PostgreSQL is unavailable, API keeps running and returns available=False."""
    import uuid

    from backend.app.database.session import get_optional_db

    def mock_db_down():
        yield None

    app.dependency_overrides[get_optional_db] = mock_db_down
    try:
        response = client.get("/api/assessments")
        assert response.status_code == 200
        body = response.json()
        assert set(body.keys()) == {"available", "data", "source", "updatedAt"}
        assert body["available"] is False
        assert body["updatedAt"] is None
        assert body["data"]["items"] == []
        assert body["data"]["total"] == 0
        assert "postgresql" not in response.text.lower()
        assert "traceback" not in response.text.lower()

        detail_resp = client.get(f"/api/assessments/{uuid.uuid4()}")
        assert detail_resp.status_code == 200
        detail_body = detail_resp.json()
        assert set(detail_body.keys()) == {"available", "data", "source", "updatedAt"}
        assert detail_body["available"] is False
        assert detail_body["data"] is None
        assert detail_body["updatedAt"] is None

        health_resp = client.get("/api/health")
        assert health_resp.status_code == 200
        assert health_resp.json()["available"] is True
        assert health_resp.json()["data"]["status"] == "running"

        areas_resp = client.get("/api/satellite/areas")
        assert areas_resp.status_code == 200
        areas_body = areas_resp.json()
        assert areas_body["available"] is True
        assert len(areas_body["data"]) >= 1
    finally:
        app.dependency_overrides.pop(get_optional_db, None)


def test_empty_assessments_distinct_from_database_failure():
    """An empty DB query returns available=True and is distinct from DB failure."""
    from unittest.mock import MagicMock, patch

    from backend.app.database.session import get_optional_db

    def mock_db_up():
        yield MagicMock()

    app.dependency_overrides[get_optional_db] = mock_db_up
    try:
        with patch("backend.app.routes.assessments.list_assessments", return_value=([], 0)):
            response = client.get("/api/assessments")
            assert response.status_code == 200
            body = response.json()
            assert body["available"] is True
            assert body["data"]["items"] == []
            assert body["data"]["total"] == 0
            assert body["updatedAt"] is not None
    finally:
        app.dependency_overrides.pop(get_optional_db, None)


def test_rate_limiting_returns_429_and_retry_after(monkeypatch):
    """Verify public endpoints enforce sliding-window rate limits."""
    from backend.app.core.config import get_settings
    from backend.app.core.rate_limit import get_rate_limiter

    monkeypatch.setenv("RATE_LIMIT_ENABLED", "true")
    monkeypatch.setenv("RATE_LIMIT_PUBLIC_RPM", "2")
    get_settings.cache_clear()
    get_rate_limiter().reset()

    try:
        assert client.get("/api/satellite/areas").status_code == 200
        assert client.get("/api/satellite/areas").status_code == 200
        third = client.get("/api/satellite/areas")
        assert third.status_code == 429
        assert third.headers.get("Retry-After") is not None
        assert third.json()["error"]["code"] == "RATE_LIMIT_EXCEEDED"
    finally:
        get_settings.cache_clear()
        get_rate_limiter().reset()
