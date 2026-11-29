"""Test to ensure exported docs/openapi.json matches the FastAPI application schema."""

import json
from pathlib import Path

from backend.app.main import create_app

REPO_ROOT = Path(__file__).resolve().parents[1]
OPENAPI_JSON_PATH = REPO_ROOT / "docs" / "openapi.json"


def test_openapi_json_is_up_to_date():
    """Verify that docs/openapi.json is present and matches the current app OpenAPI schema.

    If this test fails, regenerate the OpenAPI schema by running:
        python -c "import json; from backend.app.main import app; ... "
    """
    assert OPENAPI_JSON_PATH.exists(), f"Missing {OPENAPI_JSON_PATH}."

    with open(OPENAPI_JSON_PATH, "r", encoding="utf-8") as f:
        stored_schema = json.load(f)

    fresh_app = create_app()
    current_schema = fresh_app.openapi()

    regen_cmd = (
        'python -c "import json; from backend.app.main import app; '
        "open('docs/openapi.json', 'w').write(json.dumps(app.openapi(), indent=2) + '\\n')\""
    )
    assert stored_schema == current_schema, (
        f"docs/openapi.json is stale or differs from app.openapi().\n"
        f"Regenerate it using:\n{regen_cmd}"
    )
