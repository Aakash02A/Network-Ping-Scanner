import time
from datetime import datetime, timezone

from fastapi.testclient import TestClient

from app.main import create_app
from app.models.scan import ProbeOutcome, ProbeResult, ScanJob, ScanStatus
from app.repositories.inventory_repository import InventoryRepository
from app.repositories.scan_repository import ScanRepository
from app.services.scan_service import ScanService


class OutcomeProbe:
    def __init__(self, outcomes=None):
        self.outcomes = outcomes or {}

    async def probe(self, ip: str, timeout_ms: int) -> ProbeResult:
        outcome = self.outcomes.get(ip, ProbeOutcome.RESPONSE)
        return ProbeResult(ip, outcome, 1.75 if outcome == ProbeOutcome.RESPONSE else None,
                           datetime.now(timezone.utc), "probe_failed" if outcome == ProbeOutcome.ERROR else None)


def make_client(path, probe=None):
    repo = ScanRepository(path)
    service = ScanService(repository=repo, probe=probe or OutcomeProbe())
    return TestClient(create_app(service)), service


def scan(client: TestClient, target: str) -> str:
    created = client.post("/api/scans", json={"target": target, "concurrency": 1})
    assert created.status_code == 202
    scan_id = created.json()["scan_id"]
    deadline = time.monotonic() + 3
    while time.monotonic() < deadline:
        current = client.get(f"/api/scans/{scan_id}").json()
        if current["status"] in {"completed", "partial", "failed", "cancelled"}:
            return scan_id
        time.sleep(0.01)
    raise AssertionError("scan did not reach a terminal state")


def test_additive_schema_initialization_preserves_existing_scan_rows(tmp_path):
    path = tmp_path / "existing.sqlite3"
    scans = ScanRepository(path)
    scans.initialize()
    job = ScanJob("existing-scan", "127.0.0.1", ScanStatus.COMPLETED, 1, 1000, 1, datetime.now(timezone.utc))
    scans.add(job)
    result = ProbeResult("127.0.0.1", ProbeOutcome.RESPONSE, 1.0, datetime.now(timezone.utc))
    scans.record_result(job, result)
    inventory = InventoryRepository(path)
    inventory.initialize()
    inventory.initialize()
    reloaded = ScanRepository(path)
    reloaded.initialize()
    assert reloaded.get("existing-scan") is not None
    assert reloaded.get("existing-scan").target == "127.0.0.1"
    assert reloaded.get("existing-scan").results[0].ip == "127.0.0.1"


def test_scan_creates_real_device_and_only_associates_matching_network(tmp_path):
    client, _ = make_client(tmp_path / "inventory.sqlite3", OutcomeProbe({"127.0.0.2": ProbeOutcome.NO_RESPONSE}))
    with client:
        network = client.post("/api/networks", json={"name": "Loopback", "cidr": "127.0.0.0/30"})
        other = client.post("/api/networks", json={"name": "Unrelated", "cidr": "192.168.10.0/24"})
        assert network.status_code == other.status_code == 201
        scan_id = scan(client, "127.0.0.0/30")
        devices = client.get("/api/devices").json()
        assert devices["total"] == 1
        device = devices["items"][0]
        assert device["ip_address"] == "127.0.0.1"
        assert device["observed_status"] == "response"
        assert device["hostname"] is device["mac_address"] is device["vendor"] is None
        assert device["network_ids"] == [network.json()["network_id"]]
        assert client.get(f"/api/scans/{scan_id}/results").json()["results"][0]["outcome"] == "response"
        history = client.get(f"/api/devices/{device['device_id']}/history").json()
        assert history["total"] == 1
        assert history["items"][0]["scan_id"] == scan_id
        listed_network = client.get("/api/networks").json()["items"]
        loopback = next(item for item in listed_network if item["network_id"] == network.json()["network_id"])
        assert loopback["device_count"] == 1
        assert loopback["devices"][0]["ip_address"] == "127.0.0.1"


def test_reprocessing_and_repeated_scans_do_not_duplicate_devices_or_observations(tmp_path):
    path = tmp_path / "idempotent.sqlite3"
    client, service = make_client(path)
    device_id = ""
    with client:
        first_scan = scan(client, "127.0.0.1")
        device = client.get("/api/devices").json()["items"][0]
        device_id = device["device_id"]
        service.inventory_repository.process_scan(service.repository.get(first_scan))
        second_scan = scan(client, "127.0.0.1")
        devices = client.get("/api/devices").json()
        assert devices["total"] == 1
        assert devices["items"][0]["device_id"] == device["device_id"]
        history = client.get(f"/api/devices/{device['device_id']}/history?limit=10").json()
        assert history["total"] == 2
        assert {item["scan_id"] for item in history["items"]} == {first_scan, second_scan}
    restarted_client, _ = make_client(path)
    with restarted_client:
        persisted = restarted_client.get(f"/api/devices/{device_id}").json()
        assert persisted["device_id"] == device_id
        assert restarted_client.get(f"/api/devices/{device_id}/history").json()["total"] == 2


def test_no_response_and_error_update_observation_without_deleting_device(tmp_path):
    outcomes = {"127.0.0.1": ProbeOutcome.RESPONSE}
    client, service = make_client(tmp_path / "outcomes.sqlite3", OutcomeProbe(outcomes))
    with client:
        scan(client, "127.0.0.1")
        device = client.get("/api/devices").json()["items"][0]
        outcomes["127.0.0.1"] = ProbeOutcome.NO_RESPONSE
        scan(client, "127.0.0.1")
        no_response = client.get(f"/api/devices/{device['device_id']}").json()
        assert no_response["observed_status"] == "no_response"
        assert no_response["last_successful_response"] == device["last_successful_response"]
        assert client.get("/api/devices").json()["total"] == 1
        outcomes["127.0.0.1"] = ProbeOutcome.ERROR
        scan(client, "127.0.0.1")
        error_device = client.get(f"/api/devices/{device['device_id']}").json()
        assert error_device["observed_status"] == "probe_error"
        history = client.get(f"/api/devices/{device['device_id']}/history?limit=10").json()
        assert {item["outcome"] for item in history["items"]} == {"response", "no_response", "error"}
        assert client.get("/api/devices").json()["total"] == 1
        assert service.repository.get(service.repository.all()[-1].scan_id) is not None


def test_device_search_filter_sort_pagination_update_and_delete(tmp_path):
    client, _ = make_client(tmp_path / "device-api.sqlite3")
    with client:
        scan(client, "127.0.0.1-127.0.0.3")
        first_page = client.get("/api/devices?sort_by=first_seen&sort_order=asc&limit=2&offset=0").json()
        second_page = client.get("/api/devices?sort_by=last_seen&sort_order=desc&limit=2&offset=2").json()
        assert first_page["total"] == 3 and len(first_page["items"]) == 2
        assert len(second_page["items"]) == 1
        device = first_page["items"][0]
        named = client.patch(f"/api/devices/{device['device_id']}", json={"name": "Gateway", "description": "User note"})
        assert named.status_code == 200 and named.json()["name"] == "Gateway"
        assert client.get("/api/devices?search=Gateway").json()["total"] == 1
        assert client.get("/api/devices?observed_status=response").json()["counts"]["responding"] == 3
        deleted = client.delete(f"/api/devices/{device['device_id']}")
        assert deleted.status_code == 204
        assert client.get(f"/api/devices/{device['device_id']}").status_code == 404
        assert client.get("/api/devices").json()["total"] == 2


def test_network_crud_cidr_validation_duplicates_and_association_safety(tmp_path):
    client, _ = make_client(tmp_path / "network-api.sqlite3")
    with client:
        scan(client, "127.0.0.1")
        invalid = client.post("/api/networks", json={"name": "Bad", "cidr": "2001:db8::/64"})
        assert invalid.status_code == 422
        created = client.post("/api/networks", json={"name": "Loopback", "cidr": "127.0.0.1/24", "description": "local"})
        assert created.status_code == 201
        network = created.json()
        assert network["cidr"] == "127.0.0.0/24"
        assert network["device_count"] == 1
        duplicate = client.post("/api/networks", json={"name": "Duplicate", "cidr": "127.0.0.0/24"})
        assert duplicate.status_code == 409
        updated = client.patch(f"/api/networks/{network['network_id']}", json={"name": "Private", "cidr": "10.0.0.0/24"})
        assert updated.status_code == 200 and updated.json()["device_count"] == 0
        deleted = client.delete(f"/api/networks/{network['network_id']}")
        assert deleted.status_code == 204
        device = client.get("/api/devices").json()["items"][0]
        assert device["network_ids"] == []
        assert client.get("/api/scans").json()["total"] == 1

