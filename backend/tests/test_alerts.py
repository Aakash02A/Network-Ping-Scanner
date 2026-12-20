import sqlite3
import time
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.models.scan import ProbeOutcome, ProbeResult
from app.repositories.scan_repository import ScanRepository
from app.repositories.alert_repository import AlertRepository
from app.repositories.monitoring_repository import MonitoringRepository
from app.services.monitoring_service import MonitoringService
from app.services.scan_service import ScanService


class Probe:
    def __init__(self):
        self.outcome = ProbeOutcome.RESPONSE

    async def probe(self, ip, timeout_ms):
        latency = 2.0 if self.outcome == ProbeOutcome.RESPONSE else None
        return ProbeResult(ip, self.outcome, latency, datetime.now(timezone.utc))


def app_for(path):
    return create_app(ScanService(ScanRepository(path), Probe(), Settings(max_targets=256, max_active_scans=2)))


def wait_for(predicate, timeout=2):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        result = predicate()
        if result:
            return result
        time.sleep(.01)
    raise AssertionError('condition was not satisfied')


def setup_target(client, *, name='office monitor'):
    scan = client.post('/api/scans', json={'target': '127.0.0.1'}).json()
    wait_for(lambda: client.get(f"/api/scans/{scan['scan_id']}").json()['status'] == 'completed')
    device = client.get('/api/devices').json()['items'][0]
    session = client.post('/api/monitoring/sessions', json={'name': name, 'interval_seconds': 5,
        'timeout_ms': 1000, 'concurrency': 1}).json()
    target_response = client.post(f"/api/monitoring/sessions/{session['session_id']}/targets",
                                  json={'device_ids': [device['device_id']]})
    assert target_response.status_code == 201
    return session['session_id'], target_response.json()['items'][0]['target_id'], device


def add_observation(client, session_id, target_id, at, outcome, latency=None):
    monitoring = client.app.state.monitoring_service.repository
    target = next(item for item in monitoring.targets(session_id) if item['target_id'] == target_id)
    timestamp = at if isinstance(at, datetime) else datetime.fromisoformat(at)
    result = ProbeResult(target['ip_address'], ProbeOutcome(outcome), latency, timestamp,
                         'probe_error' if outcome == 'error' else None)
    cycle = f"test-cycle-{timestamp.timestamp()}"
    evaluated = []

    def evaluate(connection, observation):
        evaluated.extend(client.app.state.alert_service.process_observation(
            session_id, target_id, observation_id=observation['observation_id'], connection=connection))

    assert monitoring.record(session_id, target, cycle, result, on_persist=evaluate)
    return evaluated


def test_unreachable_alert_requires_three_consecutive_no_response_and_recovers_once(tmp_path):
    with TestClient(app_for(tmp_path / 'unreachable.sqlite3')) as client:
        session_id, target_id, _ = setup_target(client)
        start = datetime(2026, 1, 1, tzinfo=timezone.utc)
        assert add_observation(client, session_id, target_id, start, 'no_response') == []
        assert add_observation(client, session_id, target_id, start + timedelta(seconds=5), 'no_response') == []
        third = add_observation(client, session_id, target_id, start + timedelta(seconds=10), 'no_response')
        assert len(third) == 1 and third[0]['severity'] == 'Critical' and third[0]['status'] == 'Active'
        assert third[0]['ip_address'] == '127.0.0.1'
        assert third[0]['trigger_rule'] == '3 consecutive no-response checks'
        latest_id = client.app.state.monitoring_service.repository.recent_target_observations(
            session_id, target_id)[0]['observation_id']
        assert client.app.state.alert_service.process_observation(
            session_id, target_id, observation_id=latest_id) == []
        assert add_observation(client, session_id, target_id, start + timedelta(seconds=15), 'no_response') == []
        assert client.get('/api/alerts').json()['total'] == 1
        detail = client.get(f"/api/alerts/{third[0]['alert_id']}")
        assert detail.status_code == 200 and detail.json()['alert_id'] == third[0]['alert_id']
        assert client.get('/api/alerts?type=host_unreachable').json()['total'] == 1
        assert client.get('/api/alerts?type=host_recovered').json()['total'] == 0
        assert client.get('/api/alerts?type=invalid').status_code == 422
        assert client.get('/api/alerts/missing-alert').status_code == 404

        recovered = add_observation(client, session_id, target_id, start + timedelta(seconds=20), 'response', 4.5)
        assert len(recovered) == 1 and recovered[0]['event_type'] == 'incident'
        rows = client.get('/api/alerts').json()['items']
        assert len(rows) == 1
        incident = next(item for item in rows if item['event_type'] == 'incident')
        assert incident['status'] == 'Resolved'
        assert incident['resolution_reason'] == 'recovered'
        assert incident['recovery_observation_id'] is not None
        assert incident['resolved_at'] == '2026-01-01T00:00:20.000000+00:00'


def test_errors_and_long_observation_gaps_do_not_count_as_consecutive_failures(tmp_path):
    with TestClient(app_for(tmp_path / 'unknown.sqlite3')) as client:
        session_id, target_id, _ = setup_target(client)
        start = datetime(2026, 1, 1, tzinfo=timezone.utc)
        add_observation(client, session_id, target_id, start, 'no_response')
        add_observation(client, session_id, target_id, start + timedelta(seconds=5), 'no_response')
        assert add_observation(client, session_id, target_id, start + timedelta(seconds=10), 'error') == []
        add_observation(client, session_id, target_id, start + timedelta(seconds=15), 'no_response')
        add_observation(client, session_id, target_id, start + timedelta(seconds=20), 'no_response')
        assert add_observation(client, session_id, target_id, start + timedelta(seconds=25), 'no_response')
        assert client.get('/api/alerts').json()['total'] == 1

    with TestClient(app_for(tmp_path / 'gap.sqlite3')) as client:
        session_id, target_id, _ = setup_target(client)
        start = datetime(2026, 1, 1, tzinfo=timezone.utc)
        add_observation(client, session_id, target_id, start, 'no_response')
        add_observation(client, session_id, target_id, start + timedelta(seconds=5), 'no_response')
        assert add_observation(client, session_id, target_id, start + timedelta(seconds=30), 'no_response') == []
        assert client.get('/api/alerts').json()['total'] == 0


def test_high_rtt_responses_do_not_create_out_of_scope_alerts(tmp_path):
    with TestClient(app_for(tmp_path / 'high-rtt.sqlite3')) as client:
        session_id, target_id, _ = setup_target(client)
        start = datetime(2026, 1, 1, tzinfo=timezone.utc)
        for index, value in enumerate((36.0, 80.0, 350.0, 900.0)):
            assert add_observation(client, session_id, target_id,
                                   start + timedelta(seconds=index * 5), 'response', value) == []
        assert client.get('/api/alerts').json()['total'] == 0


def test_acknowledged_unreachable_alert_auto_resolves_on_response(tmp_path):
    with TestClient(app_for(tmp_path / 'ack-recovery.sqlite3')) as client:
        session_id, target_id, _ = setup_target(client)
        start = datetime(2026, 1, 1, tzinfo=timezone.utc)
        for index in range(3):
            add_observation(client, session_id, target_id,
                            start + timedelta(seconds=index * 5), 'no_response')
        alert = client.get('/api/alerts').json()['items'][0]

        acknowledged = client.post(f"/api/alerts/{alert['alert_id']}/acknowledge").json()
        assert acknowledged['status'] == 'Acknowledged'
        assert acknowledged['acknowledged_at'] is not None

        add_observation(client, session_id, target_id, start + timedelta(seconds=15), 'response', 2.0)
        resolved = client.get(f"/api/alerts/{alert['alert_id']}").json()
        assert resolved['status'] == 'Resolved'
        assert resolved['resolution_reason'] == 'recovered'
        assert resolved['resolved_at'] == '2026-01-01T00:00:15.000000+00:00'
        assert resolved['recovery_observation_id'] is not None


def test_observation_and_alert_are_committed_atomically(tmp_path, monkeypatch):
    with TestClient(app_for(tmp_path / 'atomic.sqlite3')) as client:
        session_id, target_id, _ = setup_target(client)
        start = datetime(2026, 1, 1, tzinfo=timezone.utc)
        add_observation(client, session_id, target_id, start, 'no_response')
        add_observation(client, session_id, target_id, start + timedelta(seconds=5), 'no_response')

        repository = client.app.state.alert_repository
        original_create = repository.create_incident

        def fail_create(**kwargs):
            context = dict(kwargs['context'])
            context['device_id'] = 'missing-device-reference'
            kwargs['context'] = context
            return original_create(**kwargs)

        with monkeypatch.context() as patcher:
            patcher.setattr(repository, 'create_incident', fail_create)
            with pytest.raises(sqlite3.IntegrityError, match='FOREIGN KEY constraint failed'):
                add_observation(client, session_id, target_id, start + timedelta(seconds=10), 'no_response')

        observations = client.app.state.monitoring_service.repository.observations(
            session_id=session_id, limit=20)[0]
        assert len(observations) == 2
        assert client.get('/api/alerts').json()['total'] == 0

        created = add_observation(client, session_id, target_id, start + timedelta(seconds=10), 'no_response')
        assert len(created) == 1
        assert client.get('/api/alerts').json()['total'] == 1


def test_sessions_are_isolated_and_operator_actions_are_persistent_and_idempotent(tmp_path):
    path = tmp_path / 'actions.sqlite3'
    with TestClient(app_for(path)) as client:
        first, target_id, _ = setup_target(client, name='first')
        device_id = client.get('/api/devices').json()['items'][0]['device_id']
        second_response = client.post('/api/monitoring/sessions', json={'name': 'second', 'interval_seconds': 5})
        second = second_response.json()['session_id']
        second_target = client.post(f'/api/monitoring/sessions/{second}/targets', json={'device_ids': [device_id]}).json()['items'][0]['target_id']
        start = datetime(2026, 1, 1, tzinfo=timezone.utc)
        for index in range(3):
            add_observation(client, first, target_id, start + timedelta(seconds=index * 5), 'no_response')
        for index in range(2):
            add_observation(client, second, second_target, start + timedelta(seconds=index * 5), 'no_response')
        assert client.get('/api/alerts').json()['total'] == 1
        alert = client.get('/api/alerts').json()['items'][0]
        ack = client.post(f"/api/alerts/{alert['alert_id']}/acknowledge")
        assert ack.status_code == 200 and ack.json()['status'] == 'Acknowledged'
        assert ack.json()['acknowledged_at'] is not None
        assert client.post(f"/api/alerts/{alert['alert_id']}/acknowledge").json()['status'] == 'Acknowledged'
        resolved = client.post(f"/api/alerts/{alert['alert_id']}/resolve")
        assert resolved.status_code == 200 and resolved.json()['resolution_reason'] == 'operator'
        assert resolved.json()['resolved_at'] is not None
        assert client.post(f"/api/alerts/{alert['alert_id']}/resolve").json()['status'] == 'Resolved'
        assert client.post(f"/api/alerts/{alert['alert_id']}/acknowledge").status_code == 409
        for index in range(3, 5):
            add_observation(client, first, target_id, start + timedelta(seconds=index * 5), 'no_response')
        assert client.get('/api/alerts').json()['total'] == 1
        add_observation(client, first, target_id, start + timedelta(seconds=25), 'response', 1.0)
        for index in range(6, 9):
            add_observation(client, first, target_id, start + timedelta(seconds=index * 5), 'no_response')
        assert client.get('/api/alerts').json()['total'] == 2

        rows = client.get('/api/alerts?severity=Critical&session_id=' + first).json()
        assert rows['total'] == 2
        assert client.get('/api/alerts?severity=Warning').json()['total'] == 0
        page_one = client.get('/api/alerts?limit=1&offset=0').json()
        page_two = client.get('/api/alerts?limit=1&offset=1').json()
        assert page_one['total'] == 2 and len(page_one['items']) == 1
        assert page_two['total'] == 2 and len(page_two['items']) == 1
        assert page_one['items'][0]['alert_id'] != page_two['items'][0]['alert_id']
        assert client.get('/api/alerts?status=Resolved').json()['total'] == 1
        date_slice = client.get('/api/alerts?start_time=2026-01-01T00:00:40Z&end_time=2026-01-01T00:00:40Z').json()
        assert date_slice['total'] == 1
        assert date_slice['items'][0]['triggered_at'] == '2026-01-01T00:00:40.000000+00:00'
        summary = client.get('/api/alerts/summary').json()
        assert summary['critical'] == 2
        assert summary['resolved'] == 1
        assert client.get('/api/alerts?start_time=bad').status_code == 422

    with TestClient(app_for(path)) as client:
        persisted = client.get('/api/alerts').json()
        assert persisted['total'] == 2
        assert any(row['resolution_reason'] == 'operator' for row in persisted['items'])


def test_alert_schema_initializes_additively_and_deletion_preserves_event_snapshots(tmp_path):
    path = tmp_path / 'deletion.sqlite3'
    with TestClient(app_for(path)) as client:
        session_id, target_id, device = setup_target(client)
        start = datetime(2026, 1, 1, tzinfo=timezone.utc)
        for index in range(3):
            add_observation(client, session_id, target_id, start + timedelta(seconds=index * 5), 'no_response')
        event = client.get('/api/alerts').json()['items'][0]
        assert event['device_id'] == device['device_id']
        repo = client.app.state.alert_repository
        with sqlite3.connect(path) as db:
            tables = ('scans', 'scan_results', 'devices', 'networks', 'monitoring_sessions',
                      'monitoring_targets', 'monitoring_observations', 'alerts')
            before = {table: db.execute(f'SELECT COUNT(*) FROM {table}').fetchone()[0] for table in tables}
        repo.initialize()
        repo.initialize()
        with sqlite3.connect(path) as db:
            after = {table: db.execute(f'SELECT COUNT(*) FROM {table}').fetchone()[0] for table in tables}
            versions = db.execute('SELECT version FROM alerts_schema ORDER BY version').fetchall()
        assert after == before
        assert versions == [(1,), (2,)]
        assert client.post(f'/api/monitoring/sessions/{session_id}/stop').status_code == 200
        assert client.delete(f'/api/monitoring/sessions/{session_id}/targets/{target_id}').status_code == 204
        assert client.delete(f'/api/monitoring/sessions/{session_id}').status_code == 204
        rows = client.get('/api/alerts').json()['items']
        assert rows[0]['session_id'] is None and rows[0]['target_id'] is None
        assert rows[0]['ip_address'] == '127.0.0.1'
        assert rows[0]['device_name'] == '127.0.0.1'
        assert rows[0]['trigger_observation_id'] is None


def test_monitoring_scheduler_generates_alerts_from_persisted_observations(tmp_path):
    path = tmp_path / 'scheduler.sqlite3'
    probe = Probe()
    service = ScanService(ScanRepository(path), probe, Settings(max_targets=256, max_active_scans=2))
    with TestClient(create_app(service)) as client:
        scan = client.post('/api/scans', json={'target': '127.0.0.1'}).json()
        wait_for(lambda: client.get(f"/api/scans/{scan['scan_id']}").json()['status'] == 'completed')
        device = client.get('/api/devices').json()['items'][0]
        session = client.post('/api/monitoring/sessions', json={'name': 'scheduler alert', 'interval_seconds': 5,
            'timeout_ms': 1000, 'concurrency': 1}).json()
        session_id = session['session_id']
        assert client.post(f'/api/monitoring/sessions/{session_id}/targets',
                           json={'device_ids': [device['device_id']]}).status_code == 201
        probe.outcome = ProbeOutcome.NO_RESPONSE
        assert client.post(f'/api/monitoring/sessions/{session_id}/start').status_code == 200
        wait_for(lambda: client.get(f'/api/monitoring/sessions/{session_id}/observations').json()['total'] >= 3,
                 timeout=12)
        assert client.post(f'/api/monitoring/sessions/{session_id}/stop').json()['status'] == 'stopped'
        alerts = client.get('/api/alerts?session_id=' + session_id).json()
        assert alerts['total'] == 1
        assert alerts['items'][0]['rule_code'] == 'host_unreachable'
        assert client.get('/api/monitoring/sessions/' + session_id + '/observations?outcome=no_response').json()['total'] >= 3


def test_alert_repository_uses_the_monitoring_repository_database_path(tmp_path):
    config = Settings(max_targets=256, max_active_scans=2)
    probe = Probe()
    scan_service = ScanService(ScanRepository(tmp_path / 'scan-store.sqlite3'), probe, config)
    monitoring_repository = MonitoringRepository(tmp_path / 'monitoring-store.sqlite3')
    monitoring_service = MonitoringService(monitoring_repository, probe, config)

    app = create_app(scan_service, monitoring_service)

    assert app.state.alert_repository.database_path == monitoring_repository.database_path
    assert app.state.monitoring_service.alert_service.alert_repository is app.state.alert_repository


def test_alert_schema_upgrade_preserves_preexisting_scan_inventory_and_monitoring_data(tmp_path):
    path = tmp_path / 'pre-alert-schema.sqlite3'
    with TestClient(app_for(path)) as client:
        session_id, target_id, _ = setup_target(client)
        add_observation(client, session_id, target_id, datetime.now(timezone.utc), 'response', 1.0)
        repository = client.app.state.alert_repository
        with sqlite3.connect(path) as db:
            tables = ('scans', 'scan_results', 'devices', 'networks', 'monitoring_sessions',
                      'monitoring_targets', 'monitoring_observations')
            before = {table: db.execute(f'SELECT COUNT(*) FROM {table}').fetchone()[0] for table in tables}

    # Simulate a database created before the alert schema version existed.
    with sqlite3.connect(path) as db:
        db.execute('DROP TABLE alerts')
        db.execute('DROP TABLE alerts_schema')
    repository.initialize()
    with sqlite3.connect(path) as db:
        after = {table: db.execute(f'SELECT COUNT(*) FROM {table}').fetchone()[0] for table in tables}
        version = db.execute('SELECT MAX(version) FROM alerts_schema').fetchone()[0]
        alerts_total = db.execute('SELECT COUNT(*) FROM alerts').fetchone()[0]

    assert after == before
    assert version == 2
    assert alerts_total == 0


def test_alert_schema_v1_migration_preserves_incidents_and_maps_open_to_active(tmp_path):
    path = tmp_path / 'alert-v1.sqlite3'
    with TestClient(app_for(path)) as client:
        session_id, target_id, _ = setup_target(client)
        start = datetime(2026, 1, 1, tzinfo=timezone.utc)
        for index in range(3):
            add_observation(client, session_id, target_id,
                            start + timedelta(seconds=index * 5), 'no_response')
        repository = client.app.state.alert_repository
        incident = next(item for item in client.get('/api/alerts').json()['items']
                        if item['rule_code'] == 'host_unreachable')
        observation = client.app.state.monitoring_service.repository.recent_target_observations(
            session_id, target_id)[0]
        legacy_warning = repository.create_incident(
            context=repository.target_context(session_id, target_id),
            rule_code='high_latency',
            severity='Warning',
            description='Legacy retained warning row',
            trigger_rule='legacy schema fixture',
            observation=observation,
        )

        # Recreate the prior v1 representation and version marker to exercise the
        # additive v1-to-v2 lifecycle-state migration on an isolated database.
        with sqlite3.connect(path) as db:
            db.execute("CREATE TABLE alerts_v1 AS SELECT *,CASE status WHEN 'Active' THEN 'Open' ELSE status END AS legacy_status FROM alerts")
            db.execute("ALTER TABLE alerts_v1 DROP COLUMN status")
            db.execute("ALTER TABLE alerts_v1 RENAME COLUMN legacy_status TO status")
            db.execute("DROP TABLE alerts")
            db.execute("ALTER TABLE alerts_v1 RENAME TO alerts")
            db.execute("DELETE FROM alerts_schema WHERE version=2")

        repository.initialize()
        after = repository.get_alert(incident['alert_id'])
        assert after is not None
        assert after['status'] == 'Active'
        assert after['ip_address'] == incident['ip_address']
        migrated_warning = repository.get_alert(legacy_warning['alert_id'])
        assert migrated_warning['status'] == 'Active'
        assert migrated_warning['rule_code'] == 'high_latency'
        with sqlite3.connect(path) as db:
            versions = db.execute('SELECT version FROM alerts_schema ORDER BY version').fetchall()
            foreign_key_errors = db.execute('PRAGMA foreign_key_check').fetchall()
            indexes = {row[1] for row in db.execute("PRAGMA index_list('alerts')").fetchall()}
        assert versions == [(1,), (2,)]
        assert foreign_key_errors == []
        assert {'idx_alerts_triggered', 'idx_alerts_status_triggered',
                'idx_alerts_device_triggered', 'idx_alerts_session_triggered',
                'idx_alerts_one_active_rule'} <= indexes
