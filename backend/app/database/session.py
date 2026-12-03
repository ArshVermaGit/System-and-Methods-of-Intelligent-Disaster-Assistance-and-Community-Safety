"""Database engine initialization, connection pooling, and session dependencies."""

import logging
from typing import Dict, Generator, Optional

from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import OperationalError, SQLAlchemyError
from sqlalchemy.orm import Session, sessionmaker

from backend.app.core.config import get_settings
from backend.app.core.errors import DatabaseUnavailableError

logger = logging.getLogger("nirvyx.database")

# Thread-safe/module-level lazy engine caches
_engines: Dict[str, Engine] = {}
_sessionmakers: Dict[str, sessionmaker] = {}


def get_engine(database_url: Optional[str] = None) -> Engine:
    """Retrieve or lazily create an SQLAlchemy engine for the given database URL.

    Raises DatabaseUnavailableError if database URL is missing or cannot be initialized.
    """
    settings = get_settings()
    url = database_url or settings.DATABASE_URL

    if not url:
        raise DatabaseUnavailableError(
            message="Database connection is not configured.",
            details={"configured": False},
        )

    # Normalize url if scheme lacks dialect
    if url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+psycopg2://", 1)

    if url in _engines:
        return _engines[url]

    try:
        engine = create_engine(
            url,
            pool_pre_ping=True,
            pool_size=5,
            max_overflow=10,
            connect_args={"connect_timeout": 3},
        )
        _engines[url] = engine
        _sessionmakers[url] = sessionmaker(
            autocommit=False,
            autoflush=False,
            bind=engine,
        )
        return engine
    except Exception as exc:
        logger.error("Failed to initialize database engine: %s", exc)
        raise DatabaseUnavailableError(
            message="Failed to initialize database engine.",
            details={"error": str(exc)},
        ) from exc


def get_db_sessionmaker(database_url: Optional[str] = None) -> sessionmaker:
    """Get or create sessionmaker for the active engine."""
    settings = get_settings()
    url = database_url or settings.DATABASE_URL
    if not url or url not in _sessionmakers:
        get_engine(url)
    return _sessionmakers[url]


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding an active SQLAlchemy session.

    Raises DatabaseUnavailableError if the database is unreachable or connection fails.
    """
    try:
        session_factory = get_db_sessionmaker()
        db: Session = session_factory()
    except DatabaseUnavailableError:
        raise
    except Exception as exc:
        logger.warning("Database unavailable when opening session: %s", exc)
        raise DatabaseUnavailableError(
            message="Database service is currently unavailable.",
            details={"reason": "connection_initialization_failed"},
        ) from exc

    try:
        # Validate connection is live
        db.execute(text("SELECT 1"))
        yield db
    except (OperationalError, SQLAlchemyError) as exc:
        db.rollback()
        logger.warning("Database operation failed or connection lost: %s", exc)
        raise DatabaseUnavailableError(
            message="Database service is currently unavailable.",
            details={"reason": "connection_lost"},
        ) from exc
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def get_optional_db() -> Generator[Optional[Session], None, None]:
    """FastAPI dependency yielding an active SQLAlchemy session, or None when DB is down."""
    try:
        session_factory = get_db_sessionmaker()
        db: Optional[Session] = session_factory()
    except Exception as exc:
        logger.warning("Database unavailable when opening optional session: %s", exc)
        yield None
        return

    try:
        db.execute(text("SELECT 1"))
        yield db
    except (OperationalError, SQLAlchemyError) as exc:
        db.rollback()
        logger.warning("Database unavailable or connection lost: %s", exc)
        yield None
    finally:
        db.close()


def check_db_connectivity(database_url: Optional[str] = None) -> bool:
    """Execute a lightweight health check query with a short timeout.

    Returns True if database is reachable and responding, False otherwise.
    """
    settings = get_settings()
    url = database_url or settings.DATABASE_URL
    if not url:
        return False

    try:
        engine = get_engine(url)
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True
    except Exception as exc:
        logger.debug("Database health check failed: %s", exc)
        return False


def get_db_status() -> str:
    """Determine current database operational status.

    Returns:
        'ready': configured and responding
        'unavailable': configured but unresponsive
        'not_configured': DATABASE_URL is unset
    """
    settings = get_settings()
    if not settings.DATABASE_URL:
        return "not_configured"
    if check_db_connectivity(settings.DATABASE_URL):
        return "ready"
    return "unavailable"


def reset_engine() -> None:
    """Dispose and clear all cached database engines (primarily for testing)."""
    global _engines, _sessionmakers
    for engine in _engines.values():
        try:
            engine.dispose()
        except Exception:
            pass
    _engines.clear()
    _sessionmakers.clear()
