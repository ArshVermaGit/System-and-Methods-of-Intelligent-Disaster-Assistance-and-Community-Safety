"""Shared pytest fixtures across test suites."""

import pytest

from backend.app.core.rate_limit import get_rate_limiter


@pytest.fixture(autouse=True)
def reset_rate_limiter_between_tests() -> None:
    """Ensure sliding-window rate limiter buckets start clean for every test case."""
    get_rate_limiter().reset()
    yield
    get_rate_limiter().reset()
