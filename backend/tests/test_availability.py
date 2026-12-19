from datetime import datetime, timedelta

from app.services.availability import calculate
from datetime import timezone
from fastapi.testclient import TestClient
from app.core.config import Settings
from app.main import create_app
from app.models.scan import ProbeOutcome, ProbeResult
from app.repositories.scan_repository import ScanRepository
from app.services.scan_service import ScanService
import time


class Probe:
    async def probe(self, ip, timeout_ms):
        return ProbeResult(ip, ProbeOutcome.RESPONSE, 1.0, datetime.now(timezone.utc))


def obs(at, outcome, interval=60, session='s', target='t'):
    return {'observed_at': at, 'outcome': outcome, 'interval_seconds': interval,
            'session_id': session, 'target_id': target}


def test_availability_counts_only_covered_response_and_no_response_time():
    start = datetime.fromisoformat('2026-01-01T00:00:00+00:00')
    end = datetime.fromisoformat('2026-01-01T00:03:00+00:00')
    rows = [obs('2026-01-01T00:00:00+00:00', 'response'),
            obs('2026-01-01T00:01:00+00:00', 'no_response')]
    assert calculate(rows, start, end) == {
        'uptime_seconds': 60.0, 'confirmed_non_response_seconds': 60.0,
        'unknown_seconds': 60.0, 'availability_percentage': 50.0,
        'coverage_percentage': 66.667,
    }


def test_errors_gaps_and_partial_edge_intervals_are_unknown():
    start = datetime.fromisoformat('2026-01-01T00:00:30+00:00')
    end = datetime.fromisoformat('2026-01-01T00:02:00+00:00')
    rows = [obs('2026-01-01T00:00:00+00:00', 'response'),
            obs('2026-01-01T00:01:00+00:00', 'error')]
    result = calculate(rows, start, end)
    assert result['uptime_seconds'] == 30
    assert result['confirmed_non_response_seconds'] == 0
    assert result['unknown_seconds'] == 60
    assert result['availability_percentage'] == 100


def test_next_observation_caps_interval_and_overlaps_are_not_double_counted():
    start = datetime.fromisoformat('2026-01-01T00:00:00+00:00')
    end = datetime.fromisoformat('2026-01-01T00:02:00+00:00')
    rows = [obs('2026-01-01T00:00:00+00:00', 'response', 120),
            obs('2026-01-01T00:00:30+00:00', 'no_response', 60, 's2', 't2')]
    result = calculate(rows, start, end)
    assert result['uptime_seconds'] == 60
    assert result['confirmed_non_response_seconds'] == 60
    assert result['unknown_seconds'] == 0


def test_no_observations_returns_unknown_and_no_percentage():
    start = datetime.fromisoformat('2026-01-01T00:00:00+00:00')
    end = datetime.fromisoformat('2026-01-01T00:01:00+00:00')
    result = calculate([], start, end)
    assert result['unknown_seconds'] == 60
    assert result['availability_percentage'] is None


def test_availability_api_summary_history_and_validation(tmp_path):
    path = tmp_path / 'availability.sqlite3'
    service = ScanService(ScanRepository(path), Probe(), Settings(max_targets=256, max_active_scans=2))
    with TestClient(create_app(service)) as client:
        scan = client.post('/api/scans', json={'target': '127.0.0.1'}).json()
        deadline = time.monotonic() + 2
        while time.monotonic() < deadline:
            if client.get(f"/api/scans/{scan['scan_id']}").json()['status'] == 'completed':
                break
            time.sleep(.01)
        device_id = client.get('/api/devices').json()['items'][0]['device_id']
        summary = client.get(f'/api/monitoring/devices/{device_id}/availability?period=custom&start_time=2026-01-01T00:00:00Z&end_time=2026-01-01T01:00:00Z')
        assert summary.status_code == 200
        assert summary.json()['unknown_seconds'] == 3600
        assert summary.json()['availability_percentage'] is None
        history = client.get(f'/api/monitoring/devices/{device_id}/availability/history?period=24h')
        assert history.status_code == 200
        assert len(history.json()['items']) == 24
        assert client.get('/api/monitoring/devices/missing/availability').status_code == 404
        assert client.get(f'/api/monitoring/devices/{device_id}/availability?period=custom').status_code == 422


def test_availability_api_uses_a_persisted_monitoring_observation_and_reports_partial_coverage(tmp_path):
    import sqlite3

    path = tmp_path / 'persisted-availability.sqlite3'
    service = ScanService(ScanRepository(path), Probe(), Settings(max_targets=256, max_active_scans=2))
    with TestClient(create_app(service)) as client:
        scan = client.post('/api/scans', json={'target': '127.0.0.1'}).json()
        deadline = time.monotonic() + 2
        while time.monotonic() < deadline:
            if client.get(f"/api/scans/{scan['scan_id']}").json()['status'] == 'completed':
                break
            time.sleep(.01)
        device = client.get('/api/devices').json()['items'][0]
        session = client.post('/api/monitoring/sessions', json={
            'name': 'persisted availability', 'interval_seconds': 5, 'timeout_ms': 1000, 'concurrency': 1,
        }).json()
        session_id = session['session_id']
        assert client.post(f'/api/monitoring/sessions/{session_id}/targets', json={
            'device_ids': [device['device_id']],
        }).status_code == 201
        assert client.post(f'/api/monitoring/sessions/{session_id}/start').status_code == 200

        deadline = time.monotonic() + 2
        observation = None
        while time.monotonic() < deadline:
            result = client.get(f'/api/monitoring/sessions/{session_id}/observations?limit=10').json()
            if result['items']:
                observation = result['items'][0]
                break
            time.sleep(.01)
        assert observation is not None
        assert observation['outcome'] == 'response'
        assert observation['response_time_ms'] == 1.0
        assert client.post(f'/api/monitoring/sessions/{session_id}/stop').json()['status'] == 'stopped'

        observed_at = datetime.fromisoformat(observation['observed_at'].replace('Z', '+00:00'))
        end = observed_at + timedelta(seconds=60)
        summary = client.get(
            f"/api/monitoring/devices/{device['device_id']}/availability",
            params={
                'period': 'custom',
                'start_time': observed_at.isoformat(),
                'end_time': end.isoformat(),
            },
        ).json()
        assert summary['uptime_seconds'] == 5.0
        assert summary['confirmed_non_response_seconds'] == 0.0
        assert summary['unknown_seconds'] == 55.0
        assert summary['availability_percentage'] == 100.0
        assert summary['coverage_percentage'] == 8.333

        # Equivalent ISO timestamps with greater fractional precision must not
        # lose a row at an inclusive SQLite text boundary.
        exact_start = observed_at.isoformat(timespec='microseconds').replace('+00:00', '0+00:00')
        endpoint = f'/api/monitoring/devices/{device["device_id"]}/observations'
        canonical_observations = client.get(
            endpoint,
            params={'start_time': observation['observed_at'], 'end_time': end.isoformat(), 'limit': 100},
        ).json()
        precise_observations = client.get(
            endpoint,
            params={'start_time': exact_start, 'end_time': end.isoformat(), 'limit': 100},
        ).json()
        canonical_ids = [item['observation_id'] for item in canonical_observations['items']]
        precise_ids = [item['observation_id'] for item in precise_observations['items']]
        assert canonical_observations['total'] == len(canonical_ids)
        assert observation['observation_id'] in canonical_ids
        canonical_observation = next(item for item in canonical_observations['items'] if item['observation_id'] == observation['observation_id'])
        assert canonical_observation['observed_at'] == observation['observed_at']
        assert precise_ids == canonical_ids
        assert precise_observations['total'] == canonical_observations['total']

        with sqlite3.connect(path) as db:
            persisted = db.execute(
                'SELECT outcome,response_time_ms,observed_at FROM monitoring_observations WHERE observation_id=?',
                (observation['observation_id'],),
            ).fetchone()
        assert persisted == ('response', 1.0, observation['observed_at'])

