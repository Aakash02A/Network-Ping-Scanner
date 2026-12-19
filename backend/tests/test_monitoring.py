import asyncio
import sqlite3
import time
from datetime import datetime, timezone

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.models.scan import ProbeOutcome, ProbeResult
from app.repositories.scan_repository import ScanRepository
from app.repositories.monitoring_repository import MonitoringRepository
from app.services.scan_service import ScanService
from app.services.monitoring_service import MonitoringService


class Probe:
    def __init__(self):
        self.outcomes = {}

    async def probe(self, ip, timeout_ms):
        outcome, latency = self.outcomes.get(ip, (ProbeOutcome.RESPONSE, 2.5))
        return ProbeResult(ip, outcome, latency, datetime.now(timezone.utc),
                           "probe_failed" if outcome == ProbeOutcome.ERROR else None)


def wait_for(predicate, timeout=2):
    deadline=time.monotonic()+timeout
    while time.monotonic()<deadline:
        value=predicate()
        if value: return value
        time.sleep(.01)
    raise AssertionError('condition was not satisfied')


def test_monitoring_session_observations_and_target_relationships(tmp_path):
    path=tmp_path/'monitor.sqlite3'
    probe=Probe()
    service=ScanService(ScanRepository(path),probe,Settings(max_targets=256,max_active_scans=2))
    with TestClient(create_app(service)) as client:
        scan=client.post('/api/scans',json={'target':'127.0.0.1'}).json()
        wait_for(lambda: client.get(f"/api/scans/{scan['scan_id']}").json()['status']=='completed')
        device=client.get('/api/devices').json()['items'][0]
        created=client.post('/api/monitoring/sessions',json={'name':'loopback','interval_seconds':5,'timeout_ms':1000,'concurrency':2})
        assert created.status_code==201,created.text
        sid=created.json()['session_id']
        assert client.post(f'/api/monitoring/sessions/{sid}/targets',json={'device_ids':[device['device_id']]}).status_code==201
        assert client.post(f'/api/monitoring/sessions/{sid}/start').status_code==200
        def fetch_observations():
            data=client.get(f'/api/monitoring/sessions/{sid}/observations').json()
            return data if data.get('total') else None
        obs=wait_for(fetch_observations)
        assert obs['items'][0]['outcome']=='response'
        assert obs['items'][0]['response_time_ms']==2.5
        targets=client.get(f'/api/monitoring/sessions/{sid}/targets').json()['items']
        status_response=client.get('/api/monitoring/status')
        assert status_response.status_code==200
        state=status_response.json()
        assert set(state)=={'sessions','active_sessions','configured_targets','latest_observations'}
        assert state['active_sessions'][0]['session_id']==sid
        assert state['configured_targets'][0]['target_id']==targets[0]['target_id']
        assert len(state['latest_observations'])==1
        assert state['latest_observations'][0]['outcome']=='response'
        assert state['latest_observations'][0]['response_time_ms']==2.5
        assert state['latest_observations'][0]['observed_at']
        tid=targets[0]['target_id']
        assert client.patch(f'/api/monitoring/sessions/{sid}/targets/{tid}',json={'enabled':False}).status_code==200
        assert client.delete(f'/api/monitoring/sessions/{sid}').status_code==409
        stopped=client.post(f'/api/monitoring/sessions/{sid}/stop')
        assert stopped.status_code==200 and stopped.json()['status']=='stopped'
        assert client.get(f'/api/monitoring/sessions/{sid}/observations?outcome=response&limit=1').json()['total']>=1
        assert client.delete(f'/api/monitoring/sessions/{sid}/targets/{tid}').status_code==204
        assert client.delete(f'/api/monitoring/sessions/{sid}').status_code==204


def test_monitoring_status_has_no_synthetic_observations_for_unchecked_targets(tmp_path):
    service=ScanService(ScanRepository(tmp_path/'empty-status.sqlite3'),Probe(),Settings(max_targets=256,max_active_scans=2))
    with TestClient(create_app(service)) as client:
        scan=client.post('/api/scans',json={'target':'127.0.0.1'}).json()
        wait_for(lambda: client.get(f"/api/scans/{scan['scan_id']}").json()['status']=='completed')
        device=client.get('/api/devices').json()['items'][0]
        session=client.post('/api/monitoring/sessions',json={'name':'not started','interval_seconds':5}).json()
        sid=session['session_id']
        assert client.post(f'/api/monitoring/sessions/{sid}/targets',json={'device_ids':[device['device_id']]}).status_code==201
        state=client.get('/api/monitoring/status').json()
        assert state['sessions'][0]['status']=='stopped'
        assert state['active_sessions']==[]
        assert len(state['configured_targets'])==1
        assert state['configured_targets'][0]['last_successful_response'] is None
        assert state['latest_observations']==[]


def test_monitoring_status_latest_rows_cover_multiple_targets_sessions_and_stopped_state(tmp_path):
    path=tmp_path/'multi-status.sqlite3'
    probe=Probe()
    service=ScanService(ScanRepository(path),probe,Settings(max_targets=256,max_active_scans=2))
    with TestClient(create_app(service)) as client:
        scan=client.post('/api/scans',json={'target':'127.0.0.1-127.0.0.2'}).json()
        wait_for(lambda: client.get(f"/api/scans/{scan['scan_id']}").json()['status']=='completed')
        devices={d['ip_address']:d for d in client.get('/api/devices').json()['items']}
        assert set(devices)=={'127.0.0.1','127.0.0.2'}
        probe.outcomes['127.0.0.2']=(ProbeOutcome.NO_RESPONSE,None)

        first=client.post('/api/monitoring/sessions',json={'name':'first','interval_seconds':5}).json()['session_id']
        second=client.post('/api/monitoring/sessions',json={'name':'second','interval_seconds':5}).json()['session_id']
        assert client.post(f'/api/monitoring/sessions/{first}/targets',json={'device_ids':[devices['127.0.0.1']['device_id'],devices['127.0.0.2']['device_id']]}).status_code==201
        assert client.post(f'/api/monitoring/sessions/{second}/targets',json={'device_ids':[devices['127.0.0.2']['device_id']]}).status_code==201

        assert client.post(f'/api/monitoring/sessions/{first}/start').status_code==200
        wait_for(lambda: client.get(f'/api/monitoring/sessions/{first}/observations').json()['total']>=2)
        assert client.post(f'/api/monitoring/sessions/{second}/start').status_code==200
        wait_for(lambda: client.get(f'/api/monitoring/sessions/{second}/observations').json()['total']>=1)
        assert client.post(f'/api/monitoring/sessions/{first}/stop').json()['status']=='stopped'
        assert client.post(f'/api/monitoring/sessions/{second}/stop').json()['status']=='stopped'

        response=client.get('/api/monitoring/status')
        assert response.status_code==200
        state=response.json()
        assert len(state['sessions'])==2
        assert state['active_sessions']==[]
        assert len(state['configured_targets'])==3
        assert len(state['latest_observations'])==3
        latest={(o['session_id'],o['ip_address']):o for o in state['latest_observations']}
        assert latest[(first,'127.0.0.1')]['outcome']=='response'
        assert latest[(first,'127.0.0.2')]['outcome']=='no_response'
        assert latest[(second,'127.0.0.2')]['outcome']=='no_response'
        assert all(o['observed_at'] and o['cycle_id'] for o in latest.values())
        targets={(t['session_id'],t['ip_address']):t for t in state['configured_targets']}
        assert targets[(first,'127.0.0.1')]['last_successful_response']
        assert targets[(first,'127.0.0.2')]['last_successful_response'] is None


def test_monitoring_validates_devices_and_restart_recovery(tmp_path):
    path=tmp_path/'restart.sqlite3'
    service=ScanService(ScanRepository(path),Probe(),Settings(max_targets=256,max_active_scans=2))
    with TestClient(create_app(service)) as client:
        created=client.post('/api/monitoring/sessions',json={'name':'persist','interval_seconds':5})
        sid=created.json()['session_id']
        assert client.post(f'/api/monitoring/sessions/{sid}/targets',json={'device_ids':['missing']}).status_code==404
        assert client.post(f'/api/monitoring/sessions/{sid}/start').status_code==409
        assert client.post('/api/monitoring/sessions',json={'name':'bad','interval_seconds':1}).status_code==422

    # Simulate an unclean process exit: a durable running state is recovered as failed on next startup.
    with __import__('sqlite3').connect(path) as db:
        db.execute("UPDATE monitoring_sessions SET status='running' WHERE session_id=?",(sid,))
    next_service=ScanService(ScanRepository(path),Probe(),Settings(max_targets=256,max_active_scans=2))
    with TestClient(create_app(next_service)) as client:
        recovered=client.get(f'/api/monitoring/sessions/{sid}').json()
        assert recovered['status']=='failed'
        assert recovered['last_error']=='interrupted_by_restart'


def test_monitoring_restart_recovery_preserves_existing_observation(tmp_path):
    import sqlite3

    path=tmp_path/'restart-preserves-observation.sqlite3'
    first_service=ScanService(ScanRepository(path),Probe(),Settings(max_targets=256,max_active_scans=2))
    with TestClient(create_app(first_service)) as client:
        scan=client.post('/api/scans',json={'target':'127.0.0.1'}).json()
        wait_for(lambda: client.get(f"/api/scans/{scan['scan_id']}").json()['status']=='completed')
        device=client.get('/api/devices').json()['items'][0]
        created=client.post('/api/monitoring/sessions',json={
            'name':'restart observation preservation',
            'interval_seconds':5,
            'timeout_ms':1000,
            'concurrency':1,
        }).json()
        session_id=created['session_id']
        assert client.post(
            f'/api/monitoring/sessions/{session_id}/targets',
            json={'device_ids':[device['device_id']]},
        ).status_code==201
        assert client.post(f'/api/monitoring/sessions/{session_id}/start').status_code==200
        wait_for(lambda: client.get(
            f'/api/monitoring/sessions/{session_id}/observations?limit=100'
        ).json()['total']>=1)
        before=client.get(
            f'/api/monitoring/sessions/{session_id}/observations?limit=100'
        ).json()['items'][0]

    # Represent a process that was terminated without its lifespan shutdown handler.
    # The session and observation rows are already committed in this temporary DB.
    with sqlite3.connect(path) as db:
        db.execute(
            "UPDATE monitoring_sessions SET status='running',last_error=NULL WHERE session_id=?",
            (session_id,),
        )
        persisted_before=db.execute(
            "SELECT observation_id,session_id,target_id,device_id,ip_address,cycle_id,outcome,"
            "response_time_ms,error_code,observed_at FROM monitoring_observations "
            "WHERE observation_id=?",
            (before['observation_id'],),
        ).fetchone()
        assert persisted_before is not None

    restarted_service=ScanService(ScanRepository(path),Probe(),Settings(max_targets=256,max_active_scans=2))
    with TestClient(create_app(restarted_service)) as restarted_client:
        recovered=restarted_client.get(f'/api/monitoring/sessions/{session_id}')
        assert recovered.status_code==200
        assert recovered.json()['status']=='failed'
        assert recovered.json()['last_error']=='interrupted_by_restart'

        after_response=restarted_client.get(
            f'/api/monitoring/sessions/{session_id}/observations?limit=100'
        )
        assert after_response.status_code==200
        after=next(
            item for item in after_response.json()['items']
            if item['observation_id']==before['observation_id']
        )
        preserved=(
            after['observation_id'],after['session_id'],after['target_id'],after['device_id'],
            after['ip_address'],after['cycle_id'],after['outcome'],after['response_time_ms'],
            after['error_code'],after['observed_at'],
        )
        assert preserved==persisted_before


def test_removing_target_during_probe_does_not_fail_monitoring_session(tmp_path):
    class BlockingProbe:
        def __init__(self):
            self.started=asyncio.Event()
            self.release=asyncio.Event()

        async def probe(self, ip, timeout_ms):
            self.started.set()
            await self.release.wait()
            return ProbeResult(ip,ProbeOutcome.RESPONSE,1.5,datetime.now(timezone.utc))

    async def scenario():
        path=tmp_path/'target-removed-in-flight.sqlite3'
        with sqlite3.connect(path) as db:
            db.execute('CREATE TABLE devices(device_id TEXT PRIMARY KEY,ip_address TEXT NOT NULL)')
            db.execute('INSERT INTO devices VALUES(?,?)',('device-1','127.0.0.1'))
        repository=MonitoringRepository(path)
        repository.initialize()
        session=repository.create_session('remove in flight',5,1000,1)
        repository.add_targets(session['session_id'],['device-1'])
        target=repository.targets(session['session_id'])[0]
        probe=BlockingProbe()
        service=MonitoringService(repository,probe,Settings())

        service.start(session['session_id'])
        await asyncio.wait_for(probe.started.wait(),timeout=1)
        assert repository.delete_target(session['session_id'],target['target_id'])
        probe.release.set()
        await asyncio.sleep(0.05)

        assert repository.get_session(session['session_id'])['status']=='running'
        observations,total=repository.observations(session_id=session['session_id'])
        assert total==0
        assert observations==[]
        await service.stop(session['session_id'])

    asyncio.run(scenario())
