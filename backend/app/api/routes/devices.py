from typing import Literal

from fastapi import APIRouter, HTTPException, Query, Request, Response, status

from app.schemas.inventory import DeviceCounts, DeviceHistoryResponse, DeviceListResponse, DeviceSummary, DeviceUpdateRequest

router = APIRouter(prefix="/devices", tags=["devices"])


def _repository(request: Request):
    return request.app.state.scan_service.inventory_repository


def _not_found(device_id: str) -> HTTPException:
    return HTTPException(status_code=404, detail={"code": "device_not_found", "message": f"Device {device_id} was not found"})


@router.get("", response_model=DeviceListResponse)
async def list_devices(
    request: Request,
    search: str | None = Query(default=None, max_length=120),
    observed_status: Literal["response", "no_response", "probe_error"] | None = None,
    sort_by: Literal["first_seen", "last_seen"] = "last_seen",
    sort_order: Literal["asc", "desc"] = "desc",
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> DeviceListResponse:
    items, total, counts = _repository(request).list_devices(search=search, status=observed_status,
        sort_by=sort_by, sort_order=sort_order, limit=limit, offset=offset)
    return DeviceListResponse(items=items, total=total, counts=DeviceCounts(**counts), limit=limit, offset=offset)


@router.get("/{device_id}", response_model=DeviceSummary)
async def get_device(device_id: str, request: Request) -> DeviceSummary:
    item = _repository(request).get_device(device_id)
    if item is None:
        raise _not_found(device_id)
    return DeviceSummary(**item)


@router.get("/{device_id}/history", response_model=DeviceHistoryResponse)
async def get_device_history(
    device_id: str,
    request: Request,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> DeviceHistoryResponse:
    if _repository(request).get_device(device_id) is None:
        raise _not_found(device_id)
    items, total = _repository(request).device_history(device_id, limit=limit, offset=offset)
    return DeviceHistoryResponse(items=items, total=total, limit=limit, offset=offset)


@router.patch("/{device_id}", response_model=DeviceSummary)
async def update_device(device_id: str, body: DeviceUpdateRequest, request: Request) -> DeviceSummary:
    repository = _repository(request)
    existing = repository.get_device(device_id)
    if existing is None:
        raise _not_found(device_id)
    values = body.model_dump(exclude_unset=True)
    item = repository.update_device(device_id,
        name=values.get("name", existing["name"]),
        description=values.get("description", existing["description"]))
    return DeviceSummary(**item)


@router.delete("/{device_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_device(device_id: str, request: Request) -> Response:
    if not _repository(request).delete_device(device_id):
        raise _not_found(device_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
