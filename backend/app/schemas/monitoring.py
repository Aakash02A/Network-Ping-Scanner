from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field
from app.core.config import settings

class SessionCreate(BaseModel):
    name: str = Field(min_length=1,max_length=120)
    interval_seconds: int = Field(default=settings.monitoring_default_interval_seconds,ge=5,le=3600)
    timeout_ms: int = Field(default=2000,ge=100,le=30000)
    concurrency: int = Field(default=8,ge=1,le=128)

class TargetCreate(BaseModel):
    device_ids: list[str] = Field(min_length=1,max_length=256)

class TargetUpdate(BaseModel):
    enabled: bool

class SessionResponse(BaseModel):
    session_id: str; name: str; status: Literal['running','stopped','failed']
    interval_seconds: int; timeout_ms: int; concurrency: int
    started_at: str | None; stopped_at: str | None; created_at: str; updated_at: str; last_error: str | None

class SessionList(BaseModel): items: list[SessionResponse]
class TargetResponse(BaseModel):
    target_id: str; session_id: str; device_id: str | None; ip_address: str; enabled: bool; created_at: str
class TargetList(BaseModel): items: list[TargetResponse]
class ObservationResponse(BaseModel):
    observation_id: int; session_id: str; target_id: str | None; device_id: str | None; ip_address: str; cycle_id: str
    outcome: Literal['response','no_response','error']; response_time_ms: float | None; error_code: str | None; observed_at: str
class ObservationList(BaseModel): items: list[ObservationResponse]; total: int; limit: int; offset: int
class CurrentTargetResponse(BaseModel):
    target_id: str
    session_id: str
    device_id: str | None
    ip_address: str
    enabled: bool
    created_at: str
    last_successful_response: str | None

class CurrentResponse(BaseModel):
    sessions: list[SessionResponse]
    active_sessions: list[SessionResponse]
    configured_targets: list[CurrentTargetResponse]
    latest_observations: list[ObservationResponse]
