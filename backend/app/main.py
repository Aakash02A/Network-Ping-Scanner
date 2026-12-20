"""FastAPI application factory and local Milestone 1 entry point."""

from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import alerts, devices, health, networks, scans, monitoring
from app.core.config import settings
from app.repositories.scan_repository import ScanRepository
from app.services.scan_service import ScanService
from app.repositories.monitoring_repository import MonitoringRepository
from app.repositories.alert_repository import AlertRepository
from app.services.monitoring_service import MonitoringService
from app.services.alert_service import AlertService


@asynccontextmanager
async def lifespan(app: FastAPI):
    service: ScanService = app.state.scan_service
    service.repository.initialize()
    service.inventory_repository.initialize()
    app.state.monitoring_service.initialize()
    app.state.alert_repository.initialize()
    yield
    await app.state.monitoring_service.shutdown()
    terminal = {"completed", "partial", "failed", "cancelled"}
    for job in service.repository.all():
        if job.status.value not in terminal:
            await service.cancel(job)


def create_app(scan_service: ScanService | None = None, monitoring_service: MonitoringService | None = None) -> FastAPI:
    app = FastAPI(
        title="Network Ping Scanner Backend",
        version="0.1.0",
        description="Local-only, bounded IPv4 ICMP scanning API.",
        lifespan=lifespan,
    )
    app.state.scan_service = scan_service or ScanService(ScanRepository(settings.database_path))
    database_path = app.state.scan_service.repository.database_path
    monitoring_repository = monitoring_service.repository if monitoring_service else MonitoringRepository(database_path)
    app.state.alert_repository = AlertRepository(monitoring_repository.database_path)
    app.state.alert_service = AlertService(monitoring_repository, app.state.alert_repository)
    app.state.monitoring_service = monitoring_service or MonitoringService(
        monitoring_repository,
        app.state.scan_service.probe,
        app.state.scan_service.config,
        app.state.alert_service,
    )
    if monitoring_service is not None:
        monitoring_service.alert_service = app.state.alert_service
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.cors_origins),
        allow_credentials=False,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type"],
    )
    app.include_router(health.router, prefix="/api")
    app.include_router(scans.router, prefix="/api")
    app.include_router(devices.router, prefix="/api")
    app.include_router(networks.router, prefix="/api")
    app.include_router(monitoring.router, prefix="/api")
    app.include_router(alerts.router, prefix="/api")

    @app.exception_handler(RequestValidationError)
    async def validation_error_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
        return JSONResponse(
            status_code=422,
            content={"error": {"code": "invalid_request", "message": "Request validation failed"}},
        )

    @app.exception_handler(HTTPException)
    async def http_error_handler(request: Request, exc: HTTPException) -> JSONResponse:
        detail = exc.detail
        if not isinstance(detail, dict) or "code" not in detail or "message" not in detail:
            detail = {"code": "request_failed", "message": str(detail)}
        return JSONResponse(status_code=exc.status_code, content={"error": detail})

    return app


app = create_app()
