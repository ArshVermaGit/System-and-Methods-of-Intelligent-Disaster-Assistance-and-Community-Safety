"""Phase 7 security, public/team separation, rate limiting, and bilingual review tests."""

import io
import uuid
from pathlib import Path
from typing import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from backend.app.core.config import get_settings
from backend.app.core.rate_limit import get_rate_limiter
from backend.app.database.models import AssessmentModel
from backend.app.main import app


@pytest.fixture(scope="function")
def phase7_db_session() -> Generator[Session, None, None]:
    """Isolated PostgreSQL test session for Phase 7 security and admin tests."""
    settings = get_settings()
    engine = create_engine(settings.TEST_DATABASE_URL)
    session_factory = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    session: Session = session_factory()
    try:
        session.execute(
            text("TRUNCATE TABLE assessments, assessment_events, datasets, models CASCADE")
        )
        session.commit()
    except Exception:
        session.rollback()
    try:
        yield session
    finally:
        session.rollback()
        session.close()
        engine.dispose()


def test_team_endpoints_require_authentication(monkeypatch) -> None:
    """Every prediction, admin, exposure mutation, and diagnostic endpoint must reject 401."""
    client = TestClient(app)

    assert client.get("/api/system/info").status_code == 401
    assert client.post("/api/admin/auth/verify").status_code == 401
    assert client.get("/api/admin/overview").status_code == 401
    assert client.get("/api/admin/translations/hi").status_code == 401
    assert (
        client.post("/api/admin/translations/hi/approve", json={"approved": True}).status_code
        == 401
    )

    dummy_file = io.BytesIO(b"not-a-geotiff")
    assert (
        client.post(
            "/api/landslide/predict",
            files={"file": ("patch.tif", dummy_file, "image/tiff")},
            data={"source_name": "test"},
        ).status_code
        == 401
    )

    dummy_id = str(uuid.uuid4())
    assert client.post(f"/api/assessments/{dummy_id}/exposure", json={}).status_code == 401


def test_public_config_hides_internal_details() -> None:
    """Public config exposes only non-sensitive metadata and never counts/DB/paths/device."""
    client = TestClient(app)
    resp = client.get("/api/public/config")
    assert resp.status_code == 200
    body = resp.text
    data = resp.json()

    assert data["application"] == "NIRVYX"
    assert data["observation_staleness_days"] >= 1
    assert data["hindi_published"] is False
    assert data["hindi_review_status"] == "needs_human_review"

    for forbidden_key in ("database", "models", "counts", "result_path", "device", "checkpoint"):
        assert forbidden_key not in body


def test_rate_limiting_returns_429_and_retry_after(monkeypatch) -> None:
    """Sliding-window rate limiter enforces configurable RPM limits and returns standard 429."""
    monkeypatch.setenv("RATE_LIMIT_ENABLED", "True")
    monkeypatch.setenv("RATE_LIMIT_PUBLIC_RPM", "2")
    monkeypatch.setenv("RATE_LIMIT_MUTATION_RPM", "2")
    get_settings.cache_clear()
    get_rate_limiter().reset()

    client = TestClient(app)
    assert client.get("/api/public/config").status_code == 200
    assert client.get("/api/public/config").status_code == 200
    blocked = client.get("/api/public/config")
    assert blocked.status_code == 429
    assert blocked.headers.get("Retry-After") is not None
    assert blocked.json()["error"]["code"] == "RATE_LIMIT_EXCEEDED"

    get_rate_limiter().reset()
    get_settings.cache_clear()


def test_hindi_translation_stays_unpublished_until_team_approved(
    tmp_path: Path, monkeypatch
) -> None:
    """Machine-drafted Hindi starts needs_human_review/unpublished and toggles cleanly via admin."""
    monkeypatch.setenv("STORAGE_DIR", str(tmp_path))
    monkeypatch.setenv("HINDI_TRANSLATION_APPROVED", "False")
    get_settings.cache_clear()

    client = TestClient(app)
    team_headers = {"X-Team-Key": get_settings().TEAM_API_KEY}

    # Initially unpublished
    pub_before = client.get("/api/public/config").json()
    assert pub_before["hindi_published"] is False
    assert pub_before["hindi_review_status"] == "needs_human_review"

    hi_admin = client.get("/api/admin/translations/hi", headers=team_headers).json()
    assert hi_admin["review_status"] == "needs_human_review"
    assert hi_admin["published"] is False
    assert "nav_dashboard" in hi_admin["strings"]

    # Explicit human approval publishes Hindi
    approved = client.post(
        "/api/admin/translations/hi/approve",
        headers=team_headers,
        json={"approved": True, "reviewer": "arsh"},
    )
    assert approved.status_code == 200
    assert approved.json()["published"] is True
    assert approved.json()["review_status"] == "approved"
    assert client.get("/api/public/config").json()["hindi_published"] is True

    # Revert back to unpublished
    reverted = client.post(
        "/api/admin/translations/hi/approve",
        headers=team_headers,
        json={"approved": False, "reviewer": "arsh"},
    )
    assert reverted.status_code == 200
    assert reverted.json()["published"] is False
    assert reverted.json()["review_status"] == "needs_human_review"
    get_settings.cache_clear()


@pytest.mark.db
def test_public_assessments_scrub_internal_paths_and_admin_overview(
    phase7_db_session: Session, monkeypatch
) -> None:
    """Public GET /api/assessments scrubs result_path/published_by while admin sees overview."""
    monkeypatch.setenv("DATABASE_URL", get_settings().TEST_DATABASE_URL or "")
    get_settings.cache_clear()

    aid_pub = uuid.uuid4()
    aid_pending = uuid.uuid4()
    phase7_db_session.add(
        AssessmentModel(
            assessment_id=aid_pub,
            hazard_type="flood",
            status="completed",
            publication_status="published",
            published_by="arsh_internal",
            source_name="Public Scene",
            result_path=f"results/flood/{aid_pub}",
            is_georeferenced=True,
        )
    )
    phase7_db_session.add(
        AssessmentModel(
            assessment_id=aid_pending,
            hazard_type="flood",
            status="completed",
            publication_status="pending_review",
            source_name="Hidden Pending Scene",
            result_path=f"results/flood/{aid_pending}",
            is_georeferenced=True,
        )
    )
    phase7_db_session.commit()

    from backend.app.database.session import get_db

    app.dependency_overrides[get_db] = lambda: phase7_db_session
    try:
        client = TestClient(app)
        team_headers = {"X-Team-Key": get_settings().TEAM_API_KEY}

        # Public view hides pending and scrubs internal paths & reviewer usernames
        pub_list = client.get("/api/assessments").json()
        pub_ids = [item["assessment_id"] for item in pub_list["items"]]
        assert str(aid_pub) in pub_ids
        assert str(aid_pending) not in pub_ids

        pub_detail = client.get(f"/api/assessments/{aid_pub}").json()
        assert pub_detail["result_path"] is None
        assert pub_detail["published_by"] is None
        assert pub_detail["links"]["overlay"] is not None

        # Pending direct URL returns 404 to unauthenticated callers
        assert client.get(f"/api/assessments/{aid_pending}").status_code == 404

        # Team admin overview includes counts & system info
        ov = client.get("/api/admin/overview", headers=team_headers)
        assert ov.status_code == 200
        ov_data = ov.json()
        assert ov_data["assessment_counts"]["published"] >= 1
        assert ov_data["assessment_counts"]["pending_review"] >= 1
        assert "system_info" in ov_data
        assert "source_health" in ov_data
    finally:
        app.dependency_overrides.clear()
        get_settings.cache_clear()
