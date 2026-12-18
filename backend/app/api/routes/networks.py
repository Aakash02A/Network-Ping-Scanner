import sqlite3

from fastapi import APIRouter, HTTPException, Query, Request, Response, status

from app.repositories.inventory_repository import InventoryRepository
from app.schemas.inventory import NetworkListResponse, NetworkRequest, NetworkSummary, NetworkUpdateRequest

router = APIRouter(prefix="/networks", tags=["networks"])


def _repository(request: Request) -> InventoryRepository:
    return request.app.state.scan_service.inventory_repository


def _not_found(network_id: str) -> HTTPException:
    return HTTPException(status_code=404, detail={"code": "network_not_found", "message": f"Network {network_id} was not found"})


def _create_error(exc: Exception) -> HTTPException:
    if isinstance(exc, ValueError):
        return HTTPException(status_code=422, detail={"code": "invalid_cidr", "message": str(exc)})
    return HTTPException(status_code=409, detail={"code": "duplicate_network", "message": "A network with this CIDR already exists"})


@router.get("", response_model=NetworkListResponse)
async def list_networks(request: Request, search: str | None = Query(default=None, max_length=120)) -> NetworkListResponse:
    items = _repository(request).list_networks(search=search)
    return NetworkListResponse(items=items, total=len(items))


@router.post("", response_model=NetworkSummary, status_code=status.HTTP_201_CREATED)
async def create_network(body: NetworkRequest, request: Request) -> NetworkSummary:
    try:
        return NetworkSummary(**_repository(request).create_network(name=body.name, cidr=body.cidr, description=body.description))
    except (ValueError, sqlite3.IntegrityError) as exc:
        raise _create_error(exc) from exc


@router.get("/{network_id}", response_model=NetworkSummary)
async def get_network(network_id: str, request: Request) -> NetworkSummary:
    item = _repository(request).get_network(network_id)
    if item is None:
        raise _not_found(network_id)
    return NetworkSummary(**item)


@router.patch("/{network_id}", response_model=NetworkSummary)
async def update_network(network_id: str, body: NetworkUpdateRequest, request: Request) -> NetworkSummary:
    repository = _repository(request)
    existing = repository.get_network(network_id)
    if existing is None:
        raise _not_found(network_id)
    values = body.model_dump(exclude_unset=True)
    if not values:
        raise HTTPException(status_code=422, detail={"code": "empty_update", "message": "At least one network field must be supplied"})
    try:
        item = repository.update_network(network_id, name=values.get("name", existing["name"]),
            cidr=values.get("cidr", existing["cidr"]), description=values.get("description", existing["description"]))
    except (ValueError, sqlite3.IntegrityError) as exc:
        raise _create_error(exc) from exc
    if item is None:
        raise _not_found(network_id)
    return NetworkSummary(**item)


@router.delete("/{network_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_network(network_id: str, request: Request) -> Response:
    if not _repository(request).delete_network(network_id):
        raise _not_found(network_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
