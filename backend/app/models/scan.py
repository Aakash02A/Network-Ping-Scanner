"""Scanner domain models, independent of HTTP schemas."""

from dataclasses import dataclass, field
from datetime import datetime
from enum import StrEnum


class ProbeOutcome(StrEnum):
    RESPONSE = "response"
    NO_RESPONSE = "no_response"
    ERROR = "error"


class ScanStatus(StrEnum):
    QUEUED = "queued"
    RUNNING = "running"
    COMPLETED = "completed"
    PARTIAL = "partial"
    FAILED = "failed"
    CANCELLING = "cancelling"
    CANCELLED = "cancelled"


@dataclass(slots=True)
class ProbeResult:
    ip: str
    outcome: ProbeOutcome
    response_time_ms: float | None
    timestamp: datetime
    error_code: str | None = None


@dataclass(slots=True)
class ScanJob:
    scan_id: str
    target: str
    status: ScanStatus
    total_targets: int
    timeout_ms: int
    concurrency: int
    created_at: datetime
    started_at: datetime | None = None
    completed_at: datetime | None = None
    results: list[ProbeResult] = field(default_factory=list)
    task: object | None = field(default=None, repr=False)
    fatal_error: str | None = None

    @property
    def completed_targets(self) -> int:
        return len(self.results)

    @property
    def responding_targets(self) -> int:
        return sum(result.outcome == ProbeOutcome.RESPONSE for result in self.results)
