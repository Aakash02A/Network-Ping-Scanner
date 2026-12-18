from fastapi import APIRouter, HTTPException, Request, status

from app.models.scan import ScanJob
from app.schemas.scan import (
    HostResultResponse,
    ScanCreateRequest,
    ScanCreatedResponse,
    ScanResultsResponse,
    ScanStatusResponse,
)
from app.scanner.target_parser import TargetValidationError
from app.services.scan_service import ScanLimitError, ScanService

router = APIRouter(prefix="/scans", tags=["scans"])


def _service(request: Request) -> ScanService:
    return request.app.state.scan_service


def _find_job(service: ScanService, scan_id: str) -> ScanJob:
    job = service.repository.get(scan_id)
    if job is None:
        raise HTTPException(status_code=404, detail={"code": "scan_not_found", "message": "Scan ID was not found"})
    return job


@router.post("", response_model=ScanCreatedResponse, status_code=status.HTTP_202_ACCEPTED)
async def create_scan(body: ScanCreateRequest, request: Request) -> ScanCreatedResponse:
    service = _service(request)
    try:
        job = service.create(body.target, body.timeout, body.concurrency)
    except TargetValidationError as exc:
        raise HTTPException(status_code=422, detail={"code": "invalid_target", "message": str(exc)}) from exc
    except ScanLimitError as exc:
        raise HTTPException(status_code=429, detail={"code": "scan_limit_reached", "message": str(exc)}) from exc
    return ScanCreatedResponse(
        scan_id=job.scan_id,
        status=job.status,
        total_targets=job.total_targets,
        start_time=job.created_at,
    )


@router.get("/{scan_id}", response_model=ScanStatusResponse)
async def get_scan(scan_id: str, request: Request) -> ScanStatusResponse:
    job = _find_job(_service(request), scan_id)
    return ScanStatusResponse(
        scan_id=job.scan_id,
        target=job.target,
        status=job.status,
        total_targets=job.total_targets,
        completed_targets=job.completed_targets,
        responding_targets=job.responding_targets,
        start_time=job.started_at,
        completion_time=job.completed_at,
    )


@router.get("/{scan_id}/results", response_model=ScanResultsResponse)
async def get_scan_results(scan_id: str, request: Request) -> ScanResultsResponse:
    job = _find_job(_service(request), scan_id)
    return ScanResultsResponse(
        scan_id=job.scan_id,
        status=job.status,
        results=[
            HostResultResponse(
                ip_address=result.ip,
                outcome=result.outcome,
                response_time_ms=result.response_time_ms,
                timestamp=result.timestamp,
                error=result.error_code,
            )
            for result in job.results
        ],
    )


@router.post("/{scan_id}/cancel", response_model=ScanStatusResponse)
async def cancel_scan(scan_id: str, request: Request) -> ScanStatusResponse:
    service = _service(request)
    await service.cancel(_find_job(service, scan_id))
    return await get_scan(scan_id, request)
