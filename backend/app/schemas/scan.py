"""Pydantic schemas for scan creation, status, and results."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.config import settings
from app.models.scan import ProbeOutcome, ScanStatus


class ScanCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    target: str = Field(min_length=1, max_length=64, description="IPv4, inclusive IPv4 range, or IPv4 CIDR")
    timeout: int = Field(default=settings.default_timeout_ms, ge=100, le=settings.max_timeout_ms)
    concurrency: int = Field(default=settings.default_concurrency, ge=1, le=settings.max_concurrency)

    @field_validator("target")
    @classmethod
    def target_not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Target must not be blank")
        return value


class ScanCreatedResponse(BaseModel):
    scan_id: str
    status: ScanStatus
    total_targets: int
    start_time: datetime


class ScanStatusResponse(BaseModel):
    scan_id: str
    target: str
    status: ScanStatus
    total_targets: int
    completed_targets: int
    responding_targets: int
    start_time: datetime | None
    completion_time: datetime | None


class HostResultResponse(BaseModel):
    ip_address: str
    outcome: ProbeOutcome
    response_time_ms: float | None
    timestamp: datetime
    error: str | None


class ScanResultsResponse(BaseModel):
    scan_id: str
    status: ScanStatus
    results: list[HostResultResponse]


class ScanHistoryItem(BaseModel):
    scan_id: str
    target: str
    status: ScanStatus
    total_targets: int
    completed_targets: int
    responding_targets: int
    timeout_ms: int
    concurrency: int
    created_at: datetime
    start_time: datetime | None
    completion_time: datetime | None
    error: str | None


class ScanHistoryResponse(BaseModel):
    items: list[ScanHistoryItem]
    total: int
    limit: int
    offset: int


class HealthResponse(BaseModel):
    status: Literal["healthy"] = "healthy"
    service: Literal["network-ping-scanner-backend"] = "network-ping-scanner-backend"
