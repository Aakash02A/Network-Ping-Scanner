"""SQLite persistence and queries for observed devices and configured networks."""

import ipaddress
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from app.models.scan import ProbeOutcome, ScanJob


class InventoryRepository:
    def __init__(self, database_path: str | Path) -> None:
        self.database_path = Path(database_path)

    def _connect(self) -> sqlite3.Connection:
        db = sqlite3.connect(self.database_path, timeout=10)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys = ON")
        return db

    def initialize(self) -> None:
        with self._connect() as db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS inventory_schema (
                    version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS devices (
                    device_id TEXT PRIMARY KEY,
                    ip_address TEXT NOT NULL UNIQUE,
                    name TEXT,
                    description TEXT,
                    hostname TEXT,
                    mac_address TEXT,
                    vendor TEXT,
                    first_seen TEXT NOT NULL,
                    last_seen TEXT NOT NULL,
                    last_successful_response TEXT NOT NULL,
                    last_observed_at TEXT,
                    last_response_time_ms REAL,
                    observed_status TEXT NOT NULL CHECK(observed_status IN ('response','no_response','probe_error')),
                    source_scan_id TEXT REFERENCES scans(scan_id) ON DELETE SET NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS networks (
                    network_id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    cidr TEXT NOT NULL UNIQUE,
                    description TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS device_observations (
                    observation_id INTEGER PRIMARY KEY AUTOINCREMENT,
                    device_id TEXT NOT NULL REFERENCES devices(device_id) ON DELETE CASCADE,
                    scan_id TEXT NOT NULL REFERENCES scans(scan_id) ON DELETE CASCADE,
                    result_id INTEGER NOT NULL REFERENCES scan_results(id) ON DELETE CASCADE,
                    outcome TEXT NOT NULL CHECK(outcome IN ('response','no_response','error')),
                    response_time_ms REAL,
                    observed_at TEXT NOT NULL,
                    error_code TEXT,
                    UNIQUE(device_id, scan_id)
                );
                CREATE TABLE IF NOT EXISTS device_networks (
                    device_id TEXT NOT NULL REFERENCES devices(device_id) ON DELETE CASCADE,
                    network_id TEXT NOT NULL REFERENCES networks(network_id) ON DELETE CASCADE,
                    source_scan_id TEXT REFERENCES scans(scan_id) ON DELETE SET NULL,
                    associated_at TEXT NOT NULL,
                    PRIMARY KEY(device_id, network_id)
                );
                CREATE INDEX IF NOT EXISTS idx_devices_ip ON devices(ip_address);
                CREATE INDEX IF NOT EXISTS idx_devices_status ON devices(observed_status);
                CREATE INDEX IF NOT EXISTS idx_devices_first_seen ON devices(first_seen DESC);
                CREATE INDEX IF NOT EXISTS idx_devices_last_seen ON devices(last_seen DESC);
                CREATE INDEX IF NOT EXISTS idx_device_observations_device_time ON device_observations(device_id, observed_at DESC);
                CREATE INDEX IF NOT EXISTS idx_device_observations_scan ON device_observations(scan_id);
                CREATE INDEX IF NOT EXISTS idx_device_networks_network ON device_networks(network_id, device_id);
                CREATE INDEX IF NOT EXISTS idx_networks_cidr ON networks(cidr);
            """)
            db.execute("INSERT OR IGNORE INTO inventory_schema(version, applied_at) VALUES(1, ?)",
                       (datetime.now(timezone.utc).isoformat(),))
            columns = {row["name"] for row in db.execute("PRAGMA table_info(devices)").fetchall()}
            if "last_response_time_ms" not in columns:
                db.execute("ALTER TABLE devices ADD COLUMN last_response_time_ms REAL")
            if "last_observed_at" not in columns:
                db.execute("ALTER TABLE devices ADD COLUMN last_observed_at TEXT")
                db.execute("UPDATE devices SET last_observed_at=last_seen WHERE last_observed_at IS NULL")

    @staticmethod
    def normalize_cidr(value: str) -> str:
        try:
            network = ipaddress.ip_network(value.strip(), strict=False)
        except ValueError as exc:
            raise ValueError("CIDR must be a valid IPv4 network address and prefix") from exc
        if not isinstance(network, ipaddress.IPv4Network) or "/" not in value:
            raise ValueError("CIDR must be a valid IPv4 network address and prefix")
        return str(network)

    @staticmethod
    def _scan_contains(scan_target: str, address: str) -> bool:
        try:
            ip = ipaddress.IPv4Address(address)
            if "/" in scan_target:
                return ip in ipaddress.IPv4Network(scan_target, strict=False)
            if "-" in scan_target:
                start, end = scan_target.split("-", 1)
                return ipaddress.IPv4Address(start) <= ip <= ipaddress.IPv4Address(end)
            return ip == ipaddress.IPv4Address(scan_target)
        except (ValueError, TypeError):
            return False

    def process_scan(self, job: ScanJob) -> None:
        """Idempotently persist observations for this scan and update successful devices."""
        now = datetime.now(timezone.utc).isoformat()
        with self._connect() as db:
            for result in job.results:
                if not self._scan_contains(job.target, result.ip):
                    continue
                row = db.execute("SELECT device_id FROM devices WHERE ip_address = ?", (result.ip,)).fetchone()
                if result.outcome == ProbeOutcome.RESPONSE:
                    stamp = result.timestamp.isoformat()
                    if row is None:
                        device_id = uuid4().hex
                        db.execute("""INSERT INTO devices
                            (device_id,ip_address,first_seen,last_seen,last_successful_response,last_observed_at,last_response_time_ms,
                             observed_status,source_scan_id,created_at,updated_at)
                            VALUES(?,?,?,?,?,?,?,'response',?,?,?)""",
                            (device_id, result.ip, stamp, stamp, stamp, stamp, result.response_time_ms, job.scan_id, now, now))
                    else:
                        device_id = row["device_id"]
                        db.execute("""UPDATE devices SET first_seen=MIN(first_seen,?),
                            last_seen=MAX(last_seen,?),
                            last_response_time_ms=CASE WHEN ?>=last_successful_response THEN ? ELSE last_response_time_ms END,
                            source_scan_id=CASE WHEN ?>=last_successful_response THEN ? ELSE source_scan_id END,
                            last_successful_response=MAX(last_successful_response,?),
                            observed_status=CASE WHEN ?>=COALESCE(last_observed_at,last_seen) THEN 'response' ELSE observed_status END,
                            last_observed_at=MAX(COALESCE(last_observed_at,last_seen),?),updated_at=? WHERE device_id=?""",
                            (stamp, stamp, stamp, result.response_time_ms, stamp, job.scan_id, stamp,
                             stamp, stamp, now, device_id))
                    for network in db.execute("SELECT network_id,cidr FROM networks").fetchall():
                        if ipaddress.IPv4Address(result.ip) in ipaddress.IPv4Network(network["cidr"]):
                            db.execute("""INSERT INTO device_networks(device_id,network_id,source_scan_id,associated_at)
                                VALUES(?,?,?,?) ON CONFLICT(device_id,network_id) DO UPDATE SET
                                source_scan_id=excluded.source_scan_id, associated_at=excluded.associated_at
                                WHERE excluded.associated_at>=device_networks.associated_at""",
                                (device_id, network["network_id"], job.scan_id, stamp))
                elif row is not None:
                    device_id = row["device_id"]
                    observed_status = "no_response" if result.outcome == ProbeOutcome.NO_RESPONSE else "probe_error"
                    stamp = result.timestamp.isoformat()
                    db.execute("""UPDATE devices SET observed_status=?,last_observed_at=?,updated_at=?
                        WHERE device_id=? AND ?>=COALESCE(last_observed_at,last_seen)""",
                        (observed_status, stamp, now, device_id, stamp))
                else:
                    # An unanswered address is not evidence of a device to create.
                    continue

                outcome = result.outcome.value
                db.execute("""INSERT INTO device_observations
                    (device_id,scan_id,result_id,outcome,response_time_ms,observed_at,error_code)
                    VALUES(?,?,?,?,?,?,?) ON CONFLICT(device_id,scan_id) DO UPDATE SET
                    result_id=excluded.result_id,outcome=excluded.outcome,
                    response_time_ms=excluded.response_time_ms,observed_at=excluded.observed_at,
                    error_code=excluded.error_code""",
                    (device_id, job.scan_id, self._result_id(db, job.scan_id, result.ip), outcome,
                     result.response_time_ms, result.timestamp.isoformat(), result.error_code))

    @staticmethod
    def _result_id(db: sqlite3.Connection, scan_id: str, ip: str) -> int:
        row = db.execute("SELECT id FROM scan_results WHERE scan_id=? AND ip=?", (scan_id, ip)).fetchone()
        if row is None:
            raise RuntimeError("Inventory observation has no persisted scan result")
        return int(row["id"])

    @staticmethod
    def _device_dict(row: sqlite3.Row, networks: list[sqlite3.Row] | None = None) -> dict:
        item = dict(row)
        item["network_ids"] = [network["network_id"] for network in networks or []]
        item["networks"] = [dict(network) for network in networks or []]
        return item

    def list_devices(self, *, search: str | None, status: str | None, sort_by: str,
                     sort_order: str, limit: int, offset: int) -> tuple[list[dict], int, dict[str, int]]:
        clauses, params = [], []
        if search:
            clauses.append("(ip_address LIKE ? ESCAPE '\\' OR COALESCE(name,'') LIKE ? ESCAPE '\\' OR COALESCE(hostname,'') LIKE ? ESCAPE '\\')")
            escaped = search.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
            params.extend([f"%{escaped}%"] * 3)
        if status:
            clauses.append("observed_status=?")
            params.append(status)
        where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        column = "first_seen" if sort_by == "first_seen" else "last_seen"
        direction = "ASC" if sort_order == "asc" else "DESC"
        with self._connect() as db:
            total = db.execute(f"SELECT COUNT(*) FROM devices {where}", params).fetchone()[0]
            count_rows = db.execute("SELECT observed_status,COUNT(*) AS count FROM devices GROUP BY observed_status").fetchall()
            counts = {"total": sum(row["count"] for row in count_rows),
                      "responding": 0, "no_response": 0, "probe_error": 0}
            for row in count_rows:
                key = "responding" if row["observed_status"] == "response" else row["observed_status"]
                counts[key] = row["count"]
            rows = db.execute(f"SELECT * FROM devices {where} ORDER BY {column} {direction}, ip_address ASC LIMIT ? OFFSET ?",
                              (*params, limit, offset)).fetchall()
            items = []
            for row in rows:
                networks = db.execute("""SELECT n.network_id,n.name,n.cidr FROM networks n
                    JOIN device_networks dn ON dn.network_id=n.network_id WHERE dn.device_id=?
                    ORDER BY n.name COLLATE NOCASE""", (row["device_id"],)).fetchall()
                items.append(self._device_dict(row, networks))
        return items, total, counts

    def get_device(self, device_id: str) -> dict | None:
        with self._connect() as db:
            row = db.execute("SELECT * FROM devices WHERE device_id=?", (device_id,)).fetchone()
            if row is None:
                return None
            networks = db.execute("""SELECT n.network_id,n.name,n.cidr FROM networks n
                JOIN device_networks dn ON dn.network_id=n.network_id WHERE dn.device_id=?
                ORDER BY n.name COLLATE NOCASE""", (device_id,)).fetchall()
            return self._device_dict(row, networks)

    def device_history(self, device_id: str, *, limit: int, offset: int) -> tuple[list[dict], int]:
        with self._connect() as db:
            total = db.execute("SELECT COUNT(*) FROM device_observations WHERE device_id=?", (device_id,)).fetchone()[0]
            rows = db.execute("SELECT * FROM device_observations WHERE device_id=? ORDER BY observed_at DESC, observation_id DESC LIMIT ? OFFSET ?",
                              (device_id, limit, offset)).fetchall()
        return [dict(row) for row in rows], total

    def update_device(self, device_id: str, *, name: str | None, description: str | None) -> dict | None:
        with self._connect() as db:
            exists = db.execute("SELECT 1 FROM devices WHERE device_id=?", (device_id,)).fetchone()
            if exists is None:
                return None
            db.execute("UPDATE devices SET name=?,description=?,updated_at=? WHERE device_id=?",
                       (name, description, datetime.now(timezone.utc).isoformat(), device_id))
        return self.get_device(device_id)

    def delete_device(self, device_id: str) -> bool:
        with self._connect() as db:
            cursor = db.execute("DELETE FROM devices WHERE device_id=?", (device_id,))
            return cursor.rowcount > 0

    def list_networks(self, *, search: str | None = None) -> list[dict]:
        with self._connect() as db:
            clauses, params = [], []
            if search:
                clauses.append("(name LIKE ? OR cidr LIKE ?)")
                params.extend((f"%{search}%", f"%{search}%"))
            where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
            rows = db.execute(f"SELECT * FROM networks {where} ORDER BY name COLLATE NOCASE, cidr", params).fetchall()
            results = []
            for row in rows:
                devices = db.execute("""SELECT d.device_id,d.ip_address,d.name FROM devices d
                    JOIN device_networks dn ON dn.device_id=d.device_id WHERE dn.network_id=?
                    ORDER BY d.ip_address LIMIT 20""", (row["network_id"],)).fetchall()
                item = dict(row)
                item["device_count"] = db.execute("SELECT COUNT(*) FROM device_networks WHERE network_id=?", (row["network_id"],)).fetchone()[0]
                item["devices"] = [dict(device) for device in devices]
                results.append(item)
            return results

    def get_network(self, network_id: str) -> dict | None:
        items = self.list_networks()
        return next((item for item in items if item["network_id"] == network_id), None)

    def create_network(self, *, name: str, cidr: str, description: str | None) -> dict:
        network_id = uuid4().hex
        now = datetime.now(timezone.utc).isoformat()
        canonical = self.normalize_cidr(cidr)
        with self._connect() as db:
            db.execute("INSERT INTO networks(network_id,name,cidr,description,created_at,updated_at) VALUES(?,?,?,?,?,?)",
                       (network_id, name, canonical, description, now, now))
            self._rebuild_network_associations(db, network_id, canonical)
        return self.get_network(network_id)  # type: ignore[return-value]

    def update_network(self, network_id: str, *, name: str, cidr: str, description: str | None) -> dict | None:
        canonical = self.normalize_cidr(cidr)
        with self._connect() as db:
            cursor = db.execute("UPDATE networks SET name=?,cidr=?,description=?,updated_at=? WHERE network_id=?",
                                (name, canonical, description, datetime.now(timezone.utc).isoformat(), network_id))
            if not cursor.rowcount:
                return None
            self._rebuild_network_associations(db, network_id, canonical)
        return self.get_network(network_id)

    def _rebuild_network_associations(self, db: sqlite3.Connection, network_id: str, cidr: str) -> None:
        network = ipaddress.IPv4Network(cidr)
        db.execute("DELETE FROM device_networks WHERE network_id=?", (network_id,))
        rows = db.execute("""SELECT d.device_id,d.ip_address,o.scan_id,o.observed_at,s.target
            FROM devices d JOIN device_observations o ON o.device_id=d.device_id
            JOIN scans s ON s.scan_id=o.scan_id WHERE o.outcome='response'
            ORDER BY o.observed_at DESC""").fetchall()
        seen: set[str] = set()
        for row in rows:
            device_id = row["device_id"]
            if device_id in seen:
                continue
            seen.add(device_id)
            address = ipaddress.IPv4Address(row["ip_address"])
            if address in network and self._scan_contains(row["target"], row["ip_address"]):
                db.execute("INSERT INTO device_networks(device_id,network_id,source_scan_id,associated_at) VALUES(?,?,?,?)",
                           (device_id, network_id, row["scan_id"], row["observed_at"]))

    def delete_network(self, network_id: str) -> bool:
        with self._connect() as db:
            cursor = db.execute("DELETE FROM networks WHERE network_id=?", (network_id,))
            return cursor.rowcount > 0
