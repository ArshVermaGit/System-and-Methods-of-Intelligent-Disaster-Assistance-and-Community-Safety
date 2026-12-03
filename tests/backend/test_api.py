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
    data = response.json()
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
    data = response.json()
    assert data["status"] == "healthy"
    assert data["service"] == "backend"
    assert "environment" in data


def test_api_health_endpoint():
    """Verify GET /api/health per CONTRACTS.md Section 3."""
    response = client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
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


def test_unreachable_database_returns_503_database_unavailable():
    """Verify that unreachable database returns 503 DATABASE_UNAVAILABLE while /api/health works."""
    from backend.app.core.errors import DatabaseUnavailableError
    from backend.app.database.session import get_db

    def mock_broken_db():
        raise DatabaseUnavailableError("Database connection failed.")

    app.dependency_overrides[get_db] = mock_broken_db
    try:
        response = client.get("/api/assessments")
        assert response.status_code == 503
        data = response.json()
        assert "error" in data
        assert data["error"]["code"] == "DATABASE_UNAVAILABLE"

        health_resp = client.get("/api/health")
        assert health_resp.status_code == 200
        assert health_resp.json()["status"] == "running"
    finally:
        app.dependency_overrides.pop(get_db, None)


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
