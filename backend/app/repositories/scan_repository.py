"""SQLite-backed scan history with in-memory task handles for active jobs."""

import sqlite3
from datetime import datetime, timezone
from pathlib import Path

from app.models.scan import ProbeOutcome, ProbeResult, ScanJob, ScanStatus


class ScanRepository:
    def __init__(self, database_path: str | Path | None = None, *, max_jobs: int = 100) -> None:
        if max_jobs < 1:
            raise ValueError("max_jobs must be positive")
        default_path = Path(__file__).resolve().parents[2] / "data" / "scanner.sqlite3"
        self.database_path = Path(database_path) if database_path else default_path
        self._jobs: dict[str, ScanJob] = {}
        self.max_jobs = max_jobs

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self.database_path, timeout=10)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        return connection

    def initialize(self) -> None:
        self.database_path.parent.mkdir(parents=True, exist_ok=True)
        with self._connect() as db:
            db.execute("PRAGMA journal_mode = WAL")
            db.executescript("""
                CREATE TABLE IF NOT EXISTS scans (
                    scan_id TEXT PRIMARY KEY, target TEXT NOT NULL, status TEXT NOT NULL,
                    total_targets INTEGER NOT NULL, timeout_ms INTEGER NOT NULL,
                    concurrency INTEGER NOT NULL, created_at TEXT NOT NULL,
                    started_at TEXT, completed_at TEXT, fatal_error TEXT
                );
                CREATE TABLE IF NOT EXISTS scan_results (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    scan_id TEXT NOT NULL REFERENCES scans(scan_id) ON DELETE CASCADE,
                    ip TEXT NOT NULL, outcome TEXT NOT NULL, response_time_ms REAL,
                    timestamp TEXT NOT NULL, error_code TEXT,
                    UNIQUE(scan_id, ip)
                );
                CREATE INDEX IF NOT EXISTS idx_scans_created ON scans(created_at DESC);
                CREATE INDEX IF NOT EXISTS idx_scans_status ON scans(status);
                CREATE INDEX IF NOT EXISTS idx_scans_target ON scans(target);
                CREATE INDEX IF NOT EXISTS idx_results_scan ON scan_results(scan_id, id);
            """)
            rows = db.execute("SELECT * FROM scans ORDER BY created_at").fetchall()
            for row in rows:
                results = db.execute(
                    "SELECT * FROM scan_results WHERE scan_id = ? ORDER BY id", (row["scan_id"],)
                ).fetchall()
                job = self._job_from_row(row, results)
                self._jobs[job.scan_id] = job
            now = datetime.now(timezone.utc).isoformat()
            db.execute(
                "UPDATE scans SET status = 'failed', completed_at = ?, fatal_error = 'interrupted_by_restart' "
                "WHERE status IN ('queued', 'running', 'cancelling')", (now,)
            )
        for job in self._jobs.values():
            if job.status in {ScanStatus.QUEUED, ScanStatus.RUNNING, ScanStatus.CANCELLING}:
                job.status = ScanStatus.FAILED
                job.completed_at = datetime.fromisoformat(now)
                job.fatal_error = "interrupted_by_restart"
        terminal = {ScanStatus.COMPLETED, ScanStatus.PARTIAL, ScanStatus.FAILED, ScanStatus.CANCELLED}
        while len(self._jobs) > self.max_jobs:
            oldest = next((key for key, value in self._jobs.items() if value.status in terminal), None)
            if oldest is None:
                break
            self.remove(oldest)

    @staticmethod
    def _job_from_row(row: sqlite3.Row, results: list[sqlite3.Row]) -> ScanJob:
        parse = datetime.fromisoformat
        return ScanJob(
            scan_id=row["scan_id"], target=row["target"], status=ScanStatus(row["status"]),
            total_targets=row["total_targets"], timeout_ms=row["timeout_ms"],
            concurrency=row["concurrency"], created_at=parse(row["created_at"]),
            started_at=parse(row["started_at"]) if row["started_at"] else None,
            completed_at=parse(row["completed_at"]) if row["completed_at"] else None,
            fatal_error=row["fatal_error"],
            results=[ProbeResult(r["ip"], ProbeOutcome(r["outcome"]), r["response_time_ms"],
                                 parse(r["timestamp"]), r["error_code"]) for r in results],
        )

    def add(self, job: ScanJob) -> None:
        terminal = {ScanStatus.COMPLETED, ScanStatus.PARTIAL, ScanStatus.FAILED, ScanStatus.CANCELLED}
        while len(self._jobs) >= self.max_jobs:
            oldest = next((key for key, value in self._jobs.items() if value.status in terminal), None)
            if oldest is None:
                raise RuntimeError("Scan repository is full")
            self.remove(oldest)
        with self._connect() as db:
            db.execute("""INSERT INTO scans
                (scan_id,target,status,total_targets,timeout_ms,concurrency,created_at,started_at,completed_at,fatal_error)
                VALUES (?,?,?,?,?,?,?,?,?,?)""", self._scan_values(job))
        self._jobs[job.scan_id] = job

    @staticmethod
    def _scan_values(job: ScanJob) -> tuple:
        iso = lambda value: value.isoformat() if value else None
        return (job.scan_id, job.target, job.status.value, job.total_targets, job.timeout_ms,
                job.concurrency, iso(job.created_at), iso(job.started_at), iso(job.completed_at), job.fatal_error)

    def save(self, job: ScanJob) -> None:
        with self._connect() as db:
            db.execute("""UPDATE scans SET target=?,status=?,total_targets=?,timeout_ms=?,concurrency=?,
                created_at=?,started_at=?,completed_at=?,fatal_error=? WHERE scan_id=?""",
                (*self._scan_values(job)[1:], job.scan_id))

    def record_result(self, job: ScanJob, result: ProbeResult) -> None:
        with self._connect() as db:
            db.execute("INSERT OR REPLACE INTO scan_results(scan_id,ip,outcome,response_time_ms,timestamp,error_code) VALUES(?,?,?,?,?,?)",
                       (job.scan_id, result.ip, result.outcome.value, result.response_time_ms,
                        result.timestamp.isoformat(), result.error_code))
            db.execute("UPDATE scans SET status=?,started_at=? WHERE scan_id=?",
                       (job.status.value, job.started_at.isoformat() if job.started_at else None, job.scan_id))

    def get(self, scan_id: str) -> ScanJob | None:
        return self._jobs.get(scan_id)

    def remove(self, scan_id: str) -> ScanJob | None:
        job = self._jobs.pop(scan_id, None)
        if job is not None:
            with self._connect() as db:
                db.execute("DELETE FROM scans WHERE scan_id = ?", (scan_id,))
        return job

    def active_count(self) -> int:
        active = {ScanStatus.QUEUED, ScanStatus.RUNNING, ScanStatus.CANCELLING}
        return sum(job.status in active for job in self._jobs.values())

    def all(self) -> list[ScanJob]:
        return list(self._jobs.values())

    def list_history(self, *, search: str | None, status: str | None, limit: int, offset: int) -> tuple[list[ScanJob], int]:
        clauses, params = [], []
        if search:
            clauses.append("(target LIKE ? ESCAPE '\\' OR scan_id LIKE ? ESCAPE '\\')")
            escaped = search.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
            params.extend((f"%{escaped}%", f"%{escaped}%"))
        if status:
            clauses.append("status = ?")
            params.append(status)
        where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        with self._connect() as db:
            total = db.execute(f"SELECT COUNT(*) FROM scans {where}", params).fetchone()[0]
            rows = db.execute(f"SELECT * FROM scans {where} ORDER BY created_at DESC LIMIT ? OFFSET ?", (*params, limit, offset)).fetchall()
            jobs = [self._job_from_row(row, db.execute("SELECT * FROM scan_results WHERE scan_id=? ORDER BY id", (row["scan_id"],)).fetchall()) for row in rows]
        return jobs, total
