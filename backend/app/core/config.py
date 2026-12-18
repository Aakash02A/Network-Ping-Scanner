"""Validated runtime configuration for the local scanning service."""

from dataclasses import dataclass
import os


def _positive_int(name: str, default: int, *, maximum: int) -> int:
    raw = os.getenv(name)
    try:
        value = default if raw is None else int(raw)
    except ValueError as exc:
        raise ValueError(f"{name} must be an integer") from exc
    if not 1 <= value <= maximum:
        raise ValueError(f"{name} must be between 1 and {maximum}")
    return value


@dataclass(frozen=True, slots=True)
class Settings:
    default_timeout_ms: int = 1000
    max_timeout_ms: int = 10_000
    default_concurrency: int = 32
    max_concurrency: int = 64
    max_targets: int = 256
    max_active_scans: int = 2
    monitoring_default_interval_seconds: int = 30
    monitoring_max_interval_seconds: int = 3600
    monitoring_max_targets: int = 256
    monitoring_retention_days: int = 30
    database_path: str | None = None
    cors_origins: tuple[str, ...] = (
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    )

    def __post_init__(self) -> None:
        if not 100 <= self.default_timeout_ms <= self.max_timeout_ms <= 30_000:
            raise ValueError("Timeout settings must satisfy 100 <= default <= max <= 30000 ms")
        if not 1 <= self.default_concurrency <= self.max_concurrency <= 128:
            raise ValueError("Concurrency settings must satisfy 1 <= default <= max <= 128")
        if not 1 <= self.max_targets <= 4096:
            raise ValueError("max_targets must be between 1 and 4096")
        if not 1 <= self.max_active_scans <= 16:
            raise ValueError("max_active_scans must be between 1 and 16")
        if not 5 <= self.monitoring_default_interval_seconds <= self.monitoring_max_interval_seconds <= 3600:
            raise ValueError("monitoring interval settings must satisfy 5 <= default <= max <= 3600 seconds")
        if not 1 <= self.monitoring_retention_days <= 3650:
            raise ValueError("monitoring_retention_days must be between 1 and 3650")
        if "*" in self.cors_origins:
            raise ValueError("CORS origins must be explicit origins; wildcard access is not allowed")

    @classmethod
    def from_environment(cls) -> "Settings":
        timeout = _positive_int("NPS_DEFAULT_TIMEOUT_MS", 1000, maximum=10_000)
        max_timeout = _positive_int("NPS_MAX_TIMEOUT_MS", 10_000, maximum=30_000)
        max_concurrency = _positive_int("NPS_MAX_CONCURRENCY", 64, maximum=128)
        concurrency = _positive_int("NPS_DEFAULT_CONCURRENCY", 32, maximum=128)
        if timeout > max_timeout:
            raise ValueError("NPS_DEFAULT_TIMEOUT_MS cannot exceed NPS_MAX_TIMEOUT_MS")
        if concurrency > max_concurrency:
            raise ValueError("NPS_DEFAULT_CONCURRENCY cannot exceed NPS_MAX_CONCURRENCY")
        max_targets = _positive_int("NPS_MAX_TARGETS", 256, maximum=4096)
        max_active = _positive_int("NPS_MAX_ACTIVE_SCANS", 2, maximum=16)
        monitor_interval = _positive_int("NPS_MONITORING_DEFAULT_INTERVAL_SECONDS", 30, maximum=3600)
        monitor_retention = _positive_int("NPS_MONITORING_RETENTION_DAYS", 30, maximum=3650)
        cors_origins = tuple(
            origin.strip().rstrip("/")
            for origin in os.getenv(
                "NPS_CORS_ORIGINS",
                "http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173",
            ).split(",")
            if origin.strip()
        )
        return cls(
            default_timeout_ms=timeout,
            max_timeout_ms=max_timeout,
            default_concurrency=concurrency,
            max_concurrency=max_concurrency,
            max_targets=max_targets,
            max_active_scans=max_active,
            monitoring_default_interval_seconds=monitor_interval,
            monitoring_retention_days=monitor_retention,
            cors_origins=cors_origins,
            database_path=os.getenv("NETWORK_SCANNER_DATABASE_PATH"),
        )


settings = Settings.from_environment()
