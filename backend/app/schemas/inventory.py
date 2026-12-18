"""Request and response schemas for device inventory and network profiles."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


ObservedStatus = Literal["response", "no_response", "probe_error"]


class DeviceNetwork(BaseModel):
    network_id: str
    name: str
    cidr: str


class DeviceSummary(BaseModel):
    device_id: str
    ip_address: str
    name: str | None
    description: str | None
    hostname: str | None
    mac_address: str | None
    vendor: str | None
    first_seen: datetime
    last_seen: datetime
    last_successful_response: datetime
    last_response_time_ms: float | None
    observed_status: ObservedStatus
    source_scan_id: str | None
    created_at: datetime
    updated_at: datetime
    network_ids: list[str]
    networks: list["DeviceNetwork"]


class DeviceCounts(BaseModel):
    total: int
    responding: int
    no_response: int
    probe_error: int


class DeviceListResponse(BaseModel):
    items: list[DeviceSummary]
    total: int
    counts: DeviceCounts
    limit: int
    offset: int


class DeviceUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str | None = Field(default=None, max_length=120)
    description: str | None = Field(default=None, max_length=1000)

    @field_validator("name", "description")
    @classmethod
    def trim_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return value.strip() or None


class DeviceObservation(BaseModel):
    observation_id: int
    device_id: str
    scan_id: str
    result_id: int
    outcome: Literal["response", "no_response", "error"]
    response_time_ms: float | None
    observed_at: datetime
    error_code: str | None


class DeviceHistoryResponse(BaseModel):
    items: list[DeviceObservation]
    total: int
    limit: int
    offset: int


class NetworkDevice(BaseModel):
    device_id: str
    ip_address: str
    name: str | None


class NetworkSummary(BaseModel):
    network_id: str
    name: str
    cidr: str
    description: str | None
    created_at: datetime
    updated_at: datetime
    device_count: int
    devices: list[NetworkDevice]


class NetworkListResponse(BaseModel):
    items: list[NetworkSummary]
    total: int


class NetworkRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=1, max_length=120)
    cidr: str = Field(min_length=3, max_length=43)
    description: str | None = Field(default=None, max_length=1000)

    @field_validator("name")
    @classmethod
    def name_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Network name must not be blank")
        return value.strip()

    @field_validator("description")
    @classmethod
    def trim_description(cls, value: str | None) -> str | None:
        return value.strip() or None if value is not None else None


class NetworkUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str | None = Field(default=None, min_length=1, max_length=120)
    cidr: str | None = Field(default=None, min_length=3, max_length=43)
    description: str | None = Field(default=None, max_length=1000)

    @field_validator("name")
    @classmethod
    def update_name_not_blank(cls, value: str | None) -> str | None:
        if value is not None and not value.strip():
            raise ValueError("Network name must not be blank")
        return value.strip() if value is not None else None

    @field_validator("description")
    @classmethod
    def trim_update_description(cls, value: str | None) -> str | None:
        return value.strip() or None if value is not None else None
