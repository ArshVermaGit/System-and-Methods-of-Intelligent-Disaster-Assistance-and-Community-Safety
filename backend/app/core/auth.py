"""Team authentication and authorization dependencies for NIRVYX.

Per prompt specifications:
- Manual upload stays as a team-only tool.
- New results are "pending review".
- Only an authenticated team member can publish or withdraw them.
"""

from typing import Optional

from fastapi import Depends, Header
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from backend.app.core.config import get_settings
from backend.app.core.errors import UnauthorizedError

bearer_security = HTTPBearer(auto_error=False)


def _extract_provided_key(
    x_team_key: Optional[str],
    auth: Optional[HTTPAuthorizationCredentials],
) -> Optional[str]:
    """Extract team secret key from X-Team-Key header or Authorization Bearer header."""
    if x_team_key:
        return x_team_key.strip()
    if auth and auth.credentials:
        return auth.credentials.strip()
    return None


def verify_team_member(
    x_team_key: Optional[str] = Header(None, alias="X-Team-Key"),
    auth: Optional[HTTPAuthorizationCredentials] = Depends(bearer_security),
) -> str:
    """Enforce team authentication. Raises HTTP 401 if unauthorized.

    Returns the authenticated team identifier (e.g. 'team_member').
    """
    settings = get_settings()
    expected_key = settings.TEAM_API_KEY.strip()

    provided = _extract_provided_key(x_team_key, auth)
    if not provided or provided != expected_key:
        raise UnauthorizedError(
            message=(
                "Team authentication required. Provide a valid 'X-Team-Key' header or Bearer token."
            ),
            details={"authenticated": False},
        )

    return "team_member"


def get_optional_team_member(
    x_team_key: Optional[str] = Header(None, alias="X-Team-Key"),
    auth: Optional[HTTPAuthorizationCredentials] = Depends(bearer_security),
) -> bool:
    """Check if the requester is an authenticated team member without raising 401.

    Returns True if valid team credentials were provided, False otherwise.
    """
    settings = get_settings()
    expected_key = settings.TEAM_API_KEY.strip()

    provided = _extract_provided_key(x_team_key, auth)
    return bool(provided and provided == expected_key)
