"""In-memory sliding-window rate limiter middleware for NIRVYX API endpoints."""

import threading
import time
from collections import defaultdict, deque
from typing import Deque, Dict, Tuple

from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from backend.app.core.config import get_settings

_SAFE_EXEMPT_PATHS = {"/", "/health", "/api/health", "/docs", "/redoc", "/openapi.json"}


class SlidingWindowRateLimiter:
    """Thread-safe in-memory per-client-IP sliding window rate limiter."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._buckets: Dict[Tuple[str, str], Deque[float]] = defaultdict(deque)

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()

    def allow(
        self, client_key: str, bucket_name: str, limit: int, window_seconds: int = 60
    ) -> Tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - window_seconds
        key = (client_key, bucket_name)

        with self._lock:
            entries = self._buckets[key]
            while entries and entries[0] <= cutoff:
                entries.popleft()

            if len(entries) >= limit:
                retry_after = max(1, int(window_seconds - (now - entries[0])) + 1)
                return False, retry_after

            entries.append(now)
            return True, 0


_rate_limiter = SlidingWindowRateLimiter()


def get_rate_limiter() -> SlidingWindowRateLimiter:
    """Return global singleton rate limiter instance."""
    return _rate_limiter


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Apply separate RPM limits for read endpoints and authenticated mutation endpoints."""

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        settings = get_settings()
        path = request.url.path

        if (
            not settings.RATE_LIMIT_ENABLED
            or path in _SAFE_EXEMPT_PATHS
            or not path.startswith("/api")
        ):
            return await call_next(request)

        forwarded_for = request.headers.get("X-Forwarded-For", "").split(",")[0].strip()
        client_ip = forwarded_for or (request.client.host if request.client else "unknown")

        is_mutation = request.method.upper() in {"POST", "PUT", "PATCH", "DELETE"}
        bucket = "mutation" if is_mutation else "public"
        limit = settings.RATE_LIMIT_MUTATION_RPM if is_mutation else settings.RATE_LIMIT_PUBLIC_RPM

        allowed, retry_after = _rate_limiter.allow(
            client_key=client_ip,
            bucket_name=bucket,
            limit=max(1, limit),
            window_seconds=60,
        )
        if not allowed:
            return JSONResponse(
                status_code=429,
                headers={"Retry-After": str(retry_after)},
                content={
                    "error": {
                        "code": "RATE_LIMIT_EXCEEDED",
                        "message": "Too many requests. Please wait before retrying.",
                        "details": {"retry_after_seconds": retry_after},
                    }
                },
            )

        return await call_next(request)
