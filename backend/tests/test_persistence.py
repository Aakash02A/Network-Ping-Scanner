import asyncio
import time
from datetime import datetime, timezone

from fastapi.testclient import TestClient

from app.main import create_app
from app.models.scan import ProbeOutcome, ProbeResult, ScanJob, ScanStatus
from app.repositories.scan_repository import ScanRepository
from app.services.scan_service import ScanService


class RespondingProbe:
    async def probe(self, ip: str, timeout_ms: int) -> ProbeResult:
        return ProbeResult(ip, ProbeOutcome.RESPONSE, 1.5, datetime.now(timezone.utc))


def make_client(path):
    repo = ScanRepository(path)
    service = ScanService(repository=repo, probe=RespondingProbe())
    return TestClient(create_app(service)), repo


def test_scan_and_results_survive_repository_reload(tmp_path):
    path = tmp_path / "history.sqlite3"
    with make_client(path)[0] as client:
        created = client.post("/api/scans", json={"target": "127.0.0.1"}).json()
        scan_id = created["scan_id"]
        deadline = time.monotonic() + 2
        while time.monotonic() < deadline:
            status = client.get(f"/api/scans/{scan_id}").json()
            if status["status"] == "completed":
                break
            time.sleep(0.01)
        assert status["completed_targets"] == 1
    repo = ScanRepository(path)
    repo.initialize()
    restored = repo.get(scan_id)
    assert restored is not None
    assert restored.status == ScanStatus.COMPLETED
    assert restored.results[0].ip == "127.0.0.1"


def test_history_search_status_and_pagination(tmp_path):
    path = tmp_path / "history.sqlite3"
    with make_client(path)[0] as client:
        ids = []
        for target in ("127.0.0.1", "127.0.0.2", "192.0.2.1"):
            response = client.post("/api/scans", json={"target": target})
            assert response.status_code == 202
            ids.append(response.json()["scan_id"])
        deadline = time.monotonic() + 2
        while time.monotonic() < deadline:
            items = client.get("/api/scans").json()["items"]
            if len(items) == 3 and all(item["status"] == "completed" for item in items):
                break
            time.sleep(0.01)
        found = client.get("/api/scans", params={"search": "127.0.0.", "status": "completed", "limit": 1}).json()
        assert found["total"] == 2
        assert len(found["items"]) == 1
        assert found["items"][0]["scan_id"] == ids[1]
        second = client.get("/api/scans", params={"search": "127.0.0.", "status": "completed", "limit": 1, "offset": 1}).json()
        assert second["items"][0]["scan_id"] == ids[0]


def test_history_reports_incremental_progress(tmp_path):
    class SlowProbe:
        async def probe(self, ip: str, timeout_ms: int) -> ProbeResult:
            await asyncio.sleep(0.08)
            return ProbeResult(ip, ProbeOutcome.NO_RESPONSE, None, datetime.now(timezone.utc))

    repo = ScanRepository(tmp_path / "progress.sqlite3")
    service = ScanService(repository=repo, probe=SlowProbe())
    with TestClient(create_app(service)) as client:
        created = client.post("/api/scans", json={"target": "127.0.0.1-127.0.0.2", "concurrency": 1})
        scan_id = created.json()["scan_id"]
        deadline = time.monotonic() + 2
        progress = 0
        while time.monotonic() < deadline:
            history = client.get("/api/scans", params={"search": scan_id}).json()
            progress = history["items"][0]["completed_targets"]
            if progress > 0:
                break
            time.sleep(0.01)
        assert 0 < progress < 2


def test_restart_marks_active_scan_interrupted_and_preserves_results(tmp_path):
    path = tmp_path / "history.sqlite3"
    repo = ScanRepository(path)
    repo.initialize()
    job = ScanJob("interrupted", "127.0.0.1", ScanStatus.RUNNING, 1, 1000, 1, datetime.now(timezone.utc))
    repo.add(job)
    result = ProbeResult("127.0.0.1", ProbeOutcome.RESPONSE, 1.0, datetime.now(timezone.utc))
    job.results.append(result)
    repo.record_result(job, result)
    restarted = ScanRepository(path)
    restarted.initialize()
    restored = restarted.get("interrupted")
    assert restored is not None
    assert restored.status == ScanStatus.FAILED
    assert restored.fatal_error == "interrupted_by_restart"
    assert len(restored.results) == 1


def test_cancelled_scan_is_in_history_and_contract_is_unchanged(tmp_path):
    class WaitingProbe:
        async def probe(self, ip: str, timeout_ms: int) -> ProbeResult:
            await asyncio.Event().wait()

    repo = ScanRepository(tmp_path / "history.sqlite3")
    service = ScanService(repository=repo, probe=WaitingProbe())
    with TestClient(create_app(service)) as client:
        created = client.post("/api/scans", json={"target": "127.0.0.0/24"})
        scan_id = created.json()["scan_id"]
        cancelled = client.post(f"/api/scans/{scan_id}/cancel")
        assert cancelled.json()["status"] == "cancelled"
        assert set(cancelled.json()) == {"scan_id", "target", "status", "total_targets", "completed_targets", "responding_targets", "start_time", "completion_time"}
        history = client.get("/api/scans", params={"status": "cancelled"}).json()
        assert history["total"] == 1
        assert history["items"][0]["scan_id"] == scan_id

