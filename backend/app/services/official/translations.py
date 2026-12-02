"""Versioned bilingual translation loader and human-review state manager."""

import json
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from backend.app.core.config import REPO_ROOT, get_settings
from backend.app.schemas.admin import HindiTranslationReviewInfo

TRANSLATIONS_CONTENT_PATH = REPO_ROOT / "backend" / "app" / "content" / "translations.json"

_lock = threading.Lock()


def _state_file_path() -> Path:
    return get_settings().storage_path / "translation_state.json"


def _load_base_translations() -> dict:
    if not TRANSLATIONS_CONTENT_PATH.exists():
        return {"en": {"strings": {}}, "hi": {"strings": {}}}
    with open(TRANSLATIONS_CONTENT_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def get_hindi_translation_state() -> HindiTranslationReviewInfo:
    """Return Hindi translation review state; machine-drafted stays unpublished by default."""
    settings = get_settings()
    base = _load_base_translations()
    hi_section = base.get("hi", {})

    review_status = hi_section.get("review_status", "needs_human_review")
    published = bool(hi_section.get("published", False)) or bool(
        settings.HINDI_TRANSLATION_APPROVED
    )
    approved_by: Optional[str] = None
    approved_at: Optional[datetime] = None

    with _lock:
        state_path = _state_file_path()
        if state_path.exists():
            try:
                with open(state_path, "r", encoding="utf-8") as f:
                    override = json.load(f)
                published = bool(override.get("published", published))
                review_status = override.get("review_status", review_status)
                approved_by = override.get("approved_by")
                raw_ts = override.get("approved_at")
                if raw_ts:
                    approved_at = datetime.fromisoformat(raw_ts)
            except Exception:
                pass

    return HindiTranslationReviewInfo(
        review_status=review_status,
        published=published,
        note=hi_section.get(
            "note",
            "Machine-drafted Hindi translation requires human review before public publication.",
        ),
        approved_by=approved_by,
        approved_at=approved_at,
        strings=hi_section.get("strings", {}),
    )


def set_hindi_translation_approval(
    approved: bool,
    reviewer: Optional[str] = None,
) -> HindiTranslationReviewInfo:
    """Record explicit team approval or revert Hindi translation back to unpublished."""
    now = datetime.now(timezone.utc)
    state_payload = {
        "published": bool(approved),
        "review_status": "approved" if approved else "needs_human_review",
        "approved_by": (reviewer or "team_member") if approved else None,
        "approved_at": now.isoformat() if approved else None,
    }
    with _lock:
        state_path = _state_file_path()
        state_path.parent.mkdir(parents=True, exist_ok=True)
        with open(state_path, "w", encoding="utf-8") as f:
            json.dump(state_payload, f, indent=2)
    return get_hindi_translation_state()
