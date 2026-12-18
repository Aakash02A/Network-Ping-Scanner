import asyncio
import time
from datetime import datetime, timezone

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.models.scan import ProbeOutcome, ProbeResult
from app.services.scan_service import ScanService


class RespondingProbe:
    async def probe(self, ip: str, timeout_ms: int) -> ProbeResult:
        return ProbeResult(ip, ProbeOutcome.RESPONSE, 1.25, datetime.now(timezone.utc))


def make_client() -> TestClient:
    config = Settings(max_targets=256, max_active_scans=2)
    return TestClient(create_app(ScanService(probe=RespondingProbe(), config=config)))


def test_health() -> None:
    with make_client() as client:
        response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {
        "status": "healthy",
        "service": "network-ping-scanner-backend",
    }


def test_scan_create_status_and_results() -> None:
    with make_client() as client:
        created = client.post("/api/scans", json={"target": "192.168.1.10"})
        assert created.status_code == 202
        scan_id = created.json()["scan_id"]
        deadline = time.monotonic() + 2
        while time.monotonic() < deadline:
            status_response = client.get(f"/api/scans/{scan_id}")
            if status_response.json()["status"] in {"completed", "partial", "failed"}:
                break
            time.sleep(0.01)
        assert status_response.status_code == 200
        assert status_response.json()["completed_targets"] == 1
        results = client.get(f"/api/scans/{scan_id}/results")
        assert results.status_code == 200
        result = results.json()["results"][0]
        assert result["ip_address"] == "192.168.1.10"
        assert result["outcome"] == "response"


def test_invalid_target_and_unknown_scan() -> None:
    with make_client() as client:
        invalid = client.post("/api/scans", json={"target": "2001:db8::1"})
        unknown = client.get("/api/scans/not-a-scan")
    assert invalid.status_code == 422
    assert unknown.status_code == 404


def test_bounded_cidr_scan() -> None:
    with make_client() as client:
        created = client.post("/api/scans", json={"target": "192.168.1.0/30"})
        assert created.status_code == 202
        scan_id = created.json()["scan_id"]
        deadline = time.monotonic() + 2
        while time.monotonic() < deadline:
            result = client.get(f"/api/scans/{scan_id}").json()
            if result["status"] in {"completed", "partial", "failed"}:
                break
            time.sleep(0.01)
        assert result["total_targets"] == 2
        assert result["completed_targets"] == 2


def test_cancel_scan() -> None:
    class WaitingProbe:
        async def probe(self, ip: str, timeout_ms: int) -> ProbeResult:
            await asyncio.Event().wait()
            return ProbeResult(ip, ProbeOutcome.RESPONSE, 1.0, datetime.now(timezone.utc))

    service = ScanService(probe=WaitingProbe(), config=Settings(max_targets=256, max_active_scans=2))
    with TestClient(create_app(service)) as client:
        created = client.post("/api/scans", json={"target": "192.168.1.0/24"})
        scan_id = created.json()["scan_id"]
        cancelled = client.post(f"/api/scans/{scan_id}/cancel")
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"
