"""Alert event and API response schemas."""

from typing import Literal

from pydantic import BaseModel


AlertSeverity = Literal['Critical', 'Warning', 'Info']
AlertStatus = Literal['Active', 'Acknowledged', 'Resolved']
AlertType = Literal['host_unreachable', 'high_latency', 'host_recovered', 'latency_recovered']


class AlertEvent(BaseModel):
    alert_id: str
    related_alert_id: str | None
    trigger_observation_id: int | None
    recovery_observation_id: int | None
    session_id: str | None
    target_id: str | None
    device_id: str | None
    ip_address: str
    device_name: str
    session_name: str
    rule_code: AlertType
    event_type: Literal['incident', 'recovery']
    severity: AlertSeverity
    status: AlertStatus
    description: str
    trigger_rule: str
    trigger_value_ms: float | None
    triggered_at: str
    acknowledged_at: str | None
    resolved_at: str | None
    resolution_reason: str | None
    created_at: str


class AlertSummary(BaseModel):
    total: int
    active: int
    # Compatibility alias for clients that used the earlier Open state name.
    open: int
    acknowledged: int
    resolved: int
    critical: int
    warning: int
    info: int


class AlertListResponse(BaseModel):
    items: list[AlertEvent]
    total: int
    limit: int
    offset: int
    counts: AlertSummary
