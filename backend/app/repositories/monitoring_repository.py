"""SQLite persistence for backend-managed monitoring sessions and observations."""
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import uuid4


class MonitoringRepository:
    def __init__(self, database_path: str | Path):
        self.database_path = Path(database_path)

    def _connect(self):
        db = sqlite3.connect(self.database_path, timeout=10)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        return db

    def initialize(self):
        self.database_path.parent.mkdir(parents=True, exist_ok=True)
        now = datetime.now(timezone.utc).isoformat()
        with self._connect() as db:
            db.executescript("""
            CREATE TABLE IF NOT EXISTS monitoring_schema(version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS monitoring_sessions(
              session_id TEXT PRIMARY KEY, name TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('running','stopped','failed')),
              interval_seconds INTEGER NOT NULL, timeout_ms INTEGER NOT NULL, concurrency INTEGER NOT NULL,
              started_at TEXT, stopped_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, last_error TEXT);
            CREATE TABLE IF NOT EXISTS monitoring_targets(
              target_id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES monitoring_sessions(session_id) ON DELETE CASCADE,
              device_id TEXT REFERENCES devices(device_id) ON DELETE CASCADE, ip_address TEXT NOT NULL,
              enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)), created_at TEXT NOT NULL,
              UNIQUE(session_id, device_id));
            CREATE TABLE IF NOT EXISTS monitoring_observations(
              observation_id INTEGER PRIMARY KEY AUTOINCREMENT,
              session_id TEXT NOT NULL REFERENCES monitoring_sessions(session_id) ON DELETE CASCADE,
              target_id TEXT REFERENCES monitoring_targets(target_id) ON DELETE SET NULL,
              device_id TEXT REFERENCES devices(device_id) ON DELETE SET NULL, ip_address TEXT NOT NULL,
              cycle_id TEXT NOT NULL, outcome TEXT NOT NULL CHECK(outcome IN ('response','no_response','error')),
              response_time_ms REAL, error_code TEXT, observed_at TEXT NOT NULL,
              UNIQUE(cycle_id, session_id, ip_address));
            CREATE INDEX IF NOT EXISTS idx_monitor_targets_session ON monitoring_targets(session_id, enabled);
            CREATE INDEX IF NOT EXISTS idx_monitor_observations_session_time ON monitoring_observations(session_id, observed_at DESC);
            CREATE INDEX IF NOT EXISTS idx_monitor_observations_device_time ON monitoring_observations(device_id, observed_at DESC);
            CREATE INDEX IF NOT EXISTS idx_monitor_observations_outcome_time ON monitoring_observations(outcome, observed_at DESC);
            """)
            db.execute("INSERT OR IGNORE INTO monitoring_schema(version,applied_at) VALUES(1,?)", (now,))
            # Tasks are deliberately process-local; never report a task from a previous process as running.
            db.execute("UPDATE monitoring_sessions SET status='failed',stopped_at=?,updated_at=?,last_error='interrupted_by_restart' WHERE status='running'", (now, now))

    def create_session(self, name, interval_seconds, timeout_ms, concurrency):
        now, sid = datetime.now(timezone.utc).isoformat(), uuid4().hex
        with self._connect() as db:
            db.execute("INSERT INTO monitoring_sessions(session_id,name,status,interval_seconds,timeout_ms,concurrency,created_at,updated_at) VALUES(?,?,'stopped',?,?,?,?,?)",
                       (sid, name, interval_seconds, timeout_ms, concurrency, now, now))
        return self.get_session(sid)

    def get_session(self, sid):
        with self._connect() as db:
            row = db.execute("SELECT * FROM monitoring_sessions WHERE session_id=?", (sid,)).fetchone()
            if row is None: return None
            item = dict(row)
            item["targets"] = [dict(t) for t in db.execute("SELECT * FROM monitoring_targets WHERE session_id=? ORDER BY created_at", (sid,))]
            return item

    def list_sessions(self):
        with self._connect() as db:
            ids = [r[0] for r in db.execute("SELECT session_id FROM monitoring_sessions ORDER BY created_at DESC")]
        return [self.get_session(sid) for sid in ids]

    def set_status(self, sid, status, *, error=None):
        now = datetime.now(timezone.utc).isoformat()
        with self._connect() as db:
            db.execute("UPDATE monitoring_sessions SET status=?,started_at=CASE WHEN ?='running' THEN ? ELSE started_at END,stopped_at=CASE WHEN ?!='running' THEN ? ELSE stopped_at END,updated_at=?,last_error=? WHERE session_id=?",
                       (status, status, now, status, now, now, error, sid))
        return self.get_session(sid)

    def delete_session(self, sid):
        with self._connect() as db:
            cur = db.execute("DELETE FROM monitoring_sessions WHERE session_id=? AND status!='running'", (sid,))
            return cur.rowcount > 0

    def add_targets(self, sid, devices):
        now = datetime.now(timezone.utc).isoformat()
        with self._connect() as db:
            session = db.execute("SELECT 1 FROM monitoring_sessions WHERE session_id=?", (sid,)).fetchone()
            if not session: return None
            for did in devices:
                dev = db.execute("SELECT device_id,ip_address FROM devices WHERE device_id=?", (did,)).fetchone()
                if not dev: raise LookupError(did)
                db.execute("INSERT OR IGNORE INTO monitoring_targets(target_id,session_id,device_id,ip_address,enabled,created_at) VALUES(?,?,?,?,1,?)", (uuid4().hex,sid,did,dev['ip_address'],now))
        return self.get_session(sid)['targets']

    def targets(self, sid):
        with self._connect() as db:
            return [dict(r) for r in db.execute("SELECT * FROM monitoring_targets WHERE session_id=? ORDER BY created_at",(sid,))]

    def update_target(self, sid, tid, enabled):
        with self._connect() as db:
            cur=db.execute("UPDATE monitoring_targets SET enabled=? WHERE session_id=? AND target_id=?",(int(enabled),sid,tid))
            return cur.rowcount>0

    def delete_target(self, sid, tid):
        with self._connect() as db:
            return db.execute("DELETE FROM monitoring_targets WHERE session_id=? AND target_id=?",(sid,tid)).rowcount>0

    def record(self, sid, target, cycle_id, result, *, on_persist=None):
        with self._connect() as db:
            # A target can be removed while its async probe is in flight. Do not
            # let that stale snapshot create a foreign-key failure that stops
            # the entire monitoring session.
            exists = db.execute(
                "SELECT 1 FROM monitoring_targets WHERE target_id=? AND session_id=?",
                (target['target_id'], sid),
            ).fetchone()
            if exists is None:
                return False
            inserted = db.execute("INSERT OR IGNORE INTO monitoring_observations(session_id,target_id,device_id,ip_address,cycle_id,outcome,response_time_ms,error_code,observed_at) VALUES(?,?,?,?,?,?,?,?,?)",
                                  (sid,target['target_id'],target['device_id'],target['ip_address'],cycle_id,result.outcome.value,result.response_time_ms,result.error_code,result.timestamp.isoformat())).rowcount == 1
            if not inserted:
                return False
            observation = db.execute("SELECT * FROM monitoring_observations WHERE session_id=? AND target_id=? AND cycle_id=?",
                                     (sid, target['target_id'], cycle_id)).fetchone()
            if on_persist is not None:
                # The callback shares this SQLite transaction. If alert evaluation
                # fails, the observation is rolled back rather than left unalerted.
                on_persist(db, dict(observation))
            return True

    def recent_target_observations(self, sid, target_id, *, limit=4, connection=None):
        query = """SELECT observation_id,session_id,target_id,device_id,
                ip_address,outcome,response_time_ms,error_code,observed_at FROM monitoring_observations
                WHERE session_id=? AND target_id=? ORDER BY observed_at DESC,observation_id DESC LIMIT ?"""
        if connection is not None:
            return [dict(row) for row in connection.execute(query, (sid, target_id, limit)).fetchall()]
        with self._connect() as db:
            return [dict(row) for row in db.execute(query, (sid, target_id, limit)).fetchall()]

    def observations(self, *, session_id=None, device_id=None, outcome=None, start_time=None, end_time=None, limit=50, offset=0):
        clauses=[]; params=[]
        for col,val in [('session_id',session_id),('device_id',device_id),('outcome',outcome)]:
            if val is not None: clauses.append(f"{col}=?"); params.append(val)
        def normalize_bound(value):
            parsed=datetime.fromisoformat(value.replace("Z", "+00:00"))
            if parsed.tzinfo is None:
                parsed=parsed.replace(tzinfo=timezone.utc)
            return parsed.astimezone(timezone.utc).isoformat(timespec="microseconds")
        if start_time: clauses.append("observed_at>=?"); params.append(normalize_bound(start_time))
        if end_time: clauses.append("observed_at<=?"); params.append(normalize_bound(end_time))
        where=' WHERE '+ ' AND '.join(clauses) if clauses else ''
        with self._connect() as db:
            total=db.execute("SELECT COUNT(*) FROM monitoring_observations"+where,params).fetchone()[0]
            rows=db.execute("SELECT * FROM monitoring_observations"+where+" ORDER BY observed_at DESC,observation_id DESC LIMIT ? OFFSET ?",(*params,limit,offset)).fetchall()
        return [dict(r) for r in rows],total

    def current(self):
        with self._connect() as db:
            sessions=[dict(row) for row in db.execute(
                "SELECT * FROM monitoring_sessions ORDER BY created_at DESC"
            )]
            targets=[dict(row) for row in db.execute("""
                SELECT t.*,
                    (SELECT o.observed_at FROM monitoring_observations o
                     WHERE o.session_id=t.session_id AND o.target_id=t.target_id AND o.outcome='response'
                     ORDER BY o.observed_at DESC,o.observation_id DESC LIMIT 1) AS last_successful_response
                FROM monitoring_targets t ORDER BY t.session_id,t.created_at
            """)]
            latest=[dict(row) for row in db.execute("""
                SELECT observation_id,session_id,target_id,device_id,ip_address,cycle_id,outcome,
                       response_time_ms,error_code,observed_at
                FROM (
                    SELECT o.*, ROW_NUMBER() OVER (
                        PARTITION BY o.session_id,o.target_id
                        ORDER BY o.observed_at DESC,o.observation_id DESC
                    ) AS position
                    FROM monitoring_observations o
                    JOIN monitoring_targets t ON t.target_id=o.target_id
                ) WHERE position=1 ORDER BY observed_at DESC,observation_id DESC
            """)]
        active=[session for session in sessions if session['status']=='running']
        return {
            "sessions":sessions,
            "active_sessions":active,
            "configured_targets":targets,
            # Targets with no recorded observation are represented only in configured_targets;
            # no observation row or outcome is synthesized for them.
            "latest_observations":latest,
        }

    def prune(self, days):
        cutoff=(datetime.now(timezone.utc)-timedelta(days=days)).isoformat()
        with self._connect() as db:
            return db.execute("DELETE FROM monitoring_observations WHERE observed_at<?",(cutoff,)).rowcount

    def availability_observations(self, device_id, start_time, end_time):
        """Return persisted observations with their session's configured interval."""
        with self._connect() as db:
            device = db.execute("SELECT device_id FROM devices WHERE device_id=?", (device_id,)).fetchone()
            if device is None:
                return None
            return [dict(row) for row in db.execute("""
                SELECT o.observed_at,o.outcome,s.interval_seconds,o.session_id,o.target_id
                FROM monitoring_observations o
                JOIN monitoring_sessions s ON s.session_id=o.session_id
                WHERE o.device_id=? AND o.observed_at < ? AND o.observed_at >= ?
                ORDER BY o.observed_at,o.observation_id
            """, (device_id, end_time, start_time))]
