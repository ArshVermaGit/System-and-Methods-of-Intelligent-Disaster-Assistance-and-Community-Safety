"""Pydantic schemas for request/response serialization and validation."""

from backend.app.schemas.assessment import (
    AssessmentErrorInfo,
    AssessmentLinks,
    AssessmentListResponse,
    AssessmentResponse,
    AssessmentSummary,
)
from backend.app.schemas.error import ErrorDetail, ErrorResponse
from backend.app.schemas.health import ApiHealthResponse, LegacyHealthResponse
from backend.app.schemas.system import (
    DatabaseInfo,
    InputSpec,
    LimitsInfo,
    ModelInfo,
    SystemInfoResponse,
)

__all__ = [
    "ApiHealthResponse",
    "LegacyHealthResponse",
    "SystemInfoResponse",
    "DatabaseInfo",
    "ModelInfo",
    "LimitsInfo",
    "InputSpec",
    "ErrorResponse",
    "ErrorDetail",
    "AssessmentResponse",
    "AssessmentListResponse",
    "AssessmentSummary",
    "AssessmentLinks",
    "AssessmentErrorInfo",
]
