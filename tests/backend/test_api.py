"""Comprehensive tests for NIRVYX backend API endpoints, error shapes, and CORS."""

from fastapi import APIRouter
from fastapi.testclient import TestClient
from pydantic import BaseModel

from backend.app.core.config import get_settings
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
    # CONTRACTS.md requirement: exactly includes status=running and application=NIRVYX
    assert data["status"] == "running"
    assert data["application"] == "NIRVYX"
    assert data["version"] == "1.0.0"


def test_system_info_endpoint():
    """Verify GET /api/system/info requires team auth and GET /api/public/config stays clean."""
    unauth_resp = client.get("/api/system/info")
    assert unauth_resp.status_code == 401

    pub_resp = client.get("/api/public/config")
    assert pub_resp.status_code == 200
    pub_data = pub_resp.json()
    assert pub_data["application"] == "NIRVYX"
    assert "database" not in pub_data
    assert "models" not in pub_data

    team_key = get_settings().TEAM_API_KEY
    response = client.get("/api/system/info", headers={"X-Team-Key": team_key})
    assert response.status_code == 200
    data = response.json()

    assert data["application"] == "NIRVYX"
    assert data["version"] == "1.0.0"

    # Database status reflects connectivity (ready, not_configured, or unavailable)
    assert data["database"]["status"] in ("ready", "not_configured", "unavailable")
    assert "message" in data["database"]

    # Models must report valid CONTRACTS.md status with explicit reasons (no local paths)
    assert data["models"]["flood"]["status"] in ("unavailable", "mock", "ready")
    assert "reason" in data["models"]["flood"]
    assert data["models"]["landslide"]["status"] in ("unavailable", "mock", "ready")
    assert "reason" in data["models"]["landslide"]

    # Limits and specs
    assert data["limits"]["max_upload_mb"] > 0
    assert data["limits"]["max_pixels"] > 0
    assert data["input_specs"]["flood"]["channels"] == 2
    assert data["input_specs"]["landslide"]["channels"] == 14

    # Disclaimer
    assert "does not forecast" in data["disclaimer"]
    assert "official warning authorities" in data["disclaimer"]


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
    # Use isolated app instance to prevent test router pollution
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
    # Should NOT return the unauthorized origin in access-control-allow-origin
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

        # /api/health must still work without database
        health_resp = client.get("/api/health")
        assert health_resp.status_code == 200
        assert health_resp.json()["status"] == "running"
    finally:
        app.dependency_overrides.pop(get_db, None)
