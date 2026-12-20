from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, HTTPException, Query, Request

from app.schemas.alerts import AlertEvent, AlertListResponse, AlertSummary, AlertType

router = APIRouter(prefix='/alerts', tags=['alerts'])


def _repository(request: Request):
    return request.app.state.alert_repository


def _time_bound(value: str | None, field: str):
    if value is None:
        return None
    try:
        parsed = datetime.fromisoformat(value.replace('Z', '+00:00'))
    except ValueError as exc:
        raise HTTPException(422, detail={'code': 'invalid_alert_time', 'message': f'{field} must be ISO-8601'}) from exc
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc).isoformat(timespec='microseconds')


def _not_found(alert_id: str):
    return HTTPException(404, detail={'code': 'alert_not_found', 'message': f'Alert {alert_id} was not found'})


def _wrong_state():
    return HTTPException(409, detail={'code': 'alert_not_actionable', 'message': 'A resolved alert cannot be acknowledged'})


@router.get('', response_model=AlertListResponse)
async def list_alerts(
    request: Request,
    search: str | None = Query(default=None, max_length=120),
    severity: Literal['Critical', 'Warning', 'Info'] | None = None,
    status: Literal['Active', 'Open', 'Acknowledged', 'Resolved'] | None = None,
    alert_type: AlertType | None = Query(default=None, alias='type'),
    session_id: str | None = None,
    start_time: str | None = None,
    end_time: str | None = None,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> AlertListResponse:
    start = _time_bound(start_time, 'start_time')
    end = _time_bound(end_time, 'end_time')
    if start and end and end < start:
        raise HTTPException(422, detail={'code': 'invalid_alert_time_range', 'message': 'end_time must not be earlier than start_time'})
    items, total, counts = _repository(request).list_alerts(search=search, severity=severity, status=status,
        alert_type=alert_type,
        session_id=session_id, start_time=start, end_time=end, limit=limit, offset=offset)
    return AlertListResponse(items=items, total=total, limit=limit, offset=offset, counts=counts)


@router.get('/summary', response_model=AlertSummary)
async def alert_summary(request: Request) -> AlertSummary:
    return AlertSummary(**_repository(request).summary())


@router.get('/{alert_id}', response_model=AlertEvent)
async def get_alert(alert_id: str, request: Request) -> AlertEvent:
    item = _repository(request).get_alert(alert_id)
    if item is None:
        raise _not_found(alert_id)
    return AlertEvent(**item)


@router.post('/{alert_id}/acknowledge', response_model=AlertEvent)
async def acknowledge_alert(alert_id: str, request: Request) -> AlertEvent:
    item = _repository(request).acknowledge(alert_id)
    if item is None:
        raise _not_found(alert_id)
    if item['status'] == 'Resolved':
        raise _wrong_state()
    return AlertEvent(**item)


@router.post('/{alert_id}/resolve', response_model=AlertEvent)
async def resolve_alert(alert_id: str, request: Request) -> AlertEvent:
    item = _repository(request).resolve(alert_id)
    if item is None:
        raise _not_found(alert_id)
    return AlertEvent(**item)
