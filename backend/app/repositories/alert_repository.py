"""SQLite persistence for alert events generated from monitoring observations."""

import sqlite3
from contextlib import nullcontext
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4


class AlertRepository:
    def __init__(self, database_path: str | Path):
        self.database_path = Path(database_path)

    def _connect(self):
        db = sqlite3.connect(self.database_path, timeout=10)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        return db

    def connection(self, existing=None):
        """Reuse an observation transaction when supplied; otherwise open a local transaction."""
        return nullcontext(existing) if existing is not None else self._connect()

    def initialize(self):
        self.database_path.parent.mkdir(parents=True, exist_ok=True)
        now = datetime.now(timezone.utc).isoformat()
        with self._connect() as db:
            db.executescript("""
            CREATE TABLE IF NOT EXISTS alerts_schema(
              version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS alerts(
              alert_id TEXT PRIMARY KEY,
              related_alert_id TEXT REFERENCES alerts(alert_id) ON DELETE SET NULL,
              trigger_observation_id INTEGER REFERENCES monitoring_observations(observation_id) ON DELETE SET NULL,
              recovery_observation_id INTEGER REFERENCES monitoring_observations(observation_id) ON DELETE SET NULL,
              session_id TEXT REFERENCES monitoring_sessions(session_id) ON DELETE SET NULL,
              target_id TEXT REFERENCES monitoring_targets(target_id) ON DELETE SET NULL,
              device_id TEXT REFERENCES devices(device_id) ON DELETE SET NULL,
              ip_address TEXT NOT NULL, device_name TEXT NOT NULL, session_name TEXT NOT NULL,
              rule_code TEXT NOT NULL CHECK(rule_code IN ('host_unreachable','high_latency','host_recovered','latency_recovered')),
              event_type TEXT NOT NULL CHECK(event_type IN ('incident','recovery')),
              severity TEXT NOT NULL CHECK(severity IN ('Critical','Warning','Info')),
              status TEXT NOT NULL CHECK(status IN ('Open','Acknowledged','Resolved')),
              description TEXT NOT NULL, trigger_rule TEXT NOT NULL,
              trigger_value_ms REAL, triggered_at TEXT NOT NULL,
              acknowledged_at TEXT, resolved_at TEXT, resolution_reason TEXT,
              created_at TEXT NOT NULL,
              UNIQUE(trigger_observation_id, rule_code));
            CREATE INDEX IF NOT EXISTS idx_alerts_triggered ON alerts(triggered_at DESC, alert_id DESC);
            CREATE INDEX IF NOT EXISTS idx_alerts_status_triggered ON alerts(status, triggered_at DESC);
            CREATE INDEX IF NOT EXISTS idx_alerts_device_triggered ON alerts(device_id, triggered_at DESC);
            CREATE INDEX IF NOT EXISTS idx_alerts_session_triggered ON alerts(session_id, triggered_at DESC);
            """)
            db.execute("INSERT OR IGNORE INTO alerts_schema(version,applied_at) VALUES(1,?)", (now,))
            current_version = db.execute("SELECT MAX(version) FROM alerts_schema").fetchone()[0]
            if current_version < 2:
                db.execute("""CREATE TABLE alerts_v2(
                  alert_id TEXT PRIMARY KEY,
                  related_alert_id TEXT REFERENCES alerts_v2(alert_id) ON DELETE SET NULL,
                  trigger_observation_id INTEGER REFERENCES monitoring_observations(observation_id) ON DELETE SET NULL,
                  recovery_observation_id INTEGER REFERENCES monitoring_observations(observation_id) ON DELETE SET NULL,
                  session_id TEXT REFERENCES monitoring_sessions(session_id) ON DELETE SET NULL,
                  target_id TEXT REFERENCES monitoring_targets(target_id) ON DELETE SET NULL,
                  device_id TEXT REFERENCES devices(device_id) ON DELETE SET NULL,
                  ip_address TEXT NOT NULL, device_name TEXT NOT NULL, session_name TEXT NOT NULL,
                  rule_code TEXT NOT NULL CHECK(rule_code IN ('host_unreachable','high_latency','host_recovered','latency_recovered')),
                  event_type TEXT NOT NULL CHECK(event_type IN ('incident','recovery')),
                  severity TEXT NOT NULL CHECK(severity IN ('Critical','Warning','Info')),
                  status TEXT NOT NULL CHECK(status IN ('Active','Acknowledged','Resolved')),
                  description TEXT NOT NULL, trigger_rule TEXT NOT NULL,
                  trigger_value_ms REAL, triggered_at TEXT NOT NULL,
                  acknowledged_at TEXT, resolved_at TEXT, resolution_reason TEXT,
                  created_at TEXT NOT NULL,
                  UNIQUE(trigger_observation_id,rule_code)
                )""")
                db.execute("""INSERT INTO alerts_v2(
                  alert_id,related_alert_id,trigger_observation_id,recovery_observation_id,session_id,target_id,
                  device_id,ip_address,device_name,session_name,rule_code,event_type,severity,status,description,
                  trigger_rule,trigger_value_ms,triggered_at,acknowledged_at,resolved_at,resolution_reason,created_at)
                  SELECT alert_id,related_alert_id,trigger_observation_id,recovery_observation_id,session_id,target_id,
                  device_id,ip_address,device_name,session_name,rule_code,event_type,severity,
                  CASE status WHEN 'Open' THEN 'Active' ELSE status END,description,trigger_rule,trigger_value_ms,
                  triggered_at,acknowledged_at,resolved_at,resolution_reason,created_at FROM alerts""")
                db.execute("DROP TABLE alerts")
                db.execute("ALTER TABLE alerts_v2 RENAME TO alerts")
                db.execute("INSERT INTO alerts_schema(version,applied_at) VALUES(2,?)", (now,))
            db.execute("CREATE INDEX IF NOT EXISTS idx_alerts_triggered ON alerts(triggered_at DESC, alert_id DESC)")
            db.execute("CREATE INDEX IF NOT EXISTS idx_alerts_status_triggered ON alerts(status, triggered_at DESC)")
            db.execute("CREATE INDEX IF NOT EXISTS idx_alerts_device_triggered ON alerts(device_id, triggered_at DESC)")
            db.execute("CREATE INDEX IF NOT EXISTS idx_alerts_session_triggered ON alerts(session_id, triggered_at DESC)")
            db.execute("""CREATE UNIQUE INDEX IF NOT EXISTS idx_alerts_one_active_rule
              ON alerts(session_id,target_id,rule_code)
              WHERE event_type='incident' AND status IN ('Active','Acknowledged')""")

    @staticmethod
    def _dict(row):
        return dict(row) if row is not None else None

    @staticmethod
    def _utc_timestamp(value: str) -> str:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=timezone.utc)
        return parsed.astimezone(timezone.utc).isoformat(timespec="microseconds")

    def target_context(self, session_id: str, target_id: str, *, connection=None) -> dict | None:
        with self.connection(connection) as db:
            row = db.execute("""SELECT s.session_id,s.name AS session_name,t.target_id,t.device_id,t.ip_address,
                COALESCE(NULLIF(d.name,''),NULLIF(d.hostname,''),t.ip_address) AS device_name
                FROM monitoring_sessions s JOIN monitoring_targets t ON t.session_id=s.session_id
                LEFT JOIN devices d ON d.device_id=t.device_id
                WHERE s.session_id=? AND t.target_id=?""", (session_id, target_id)).fetchone()
        return self._dict(row)

    def active_incident(self, session_id: str, target_id: str, rule_code: str, *, connection=None) -> dict | None:
        with self.connection(connection) as db:
            row = db.execute("""SELECT * FROM alerts WHERE session_id=? AND target_id=? AND rule_code=?
                AND event_type='incident' AND status IN ('Active','Acknowledged') ORDER BY created_at DESC LIMIT 1""",
                (session_id, target_id, rule_code)).fetchone()
        return self._dict(row)

    def create_incident(self, *, context: dict, rule_code: str, severity: str, description: str,
                        trigger_rule: str, observation: dict, trigger_value_ms: float | None = None,
                        connection=None) -> dict | None:
        now = datetime.now(timezone.utc).isoformat()
        alert_id = uuid4().hex
        with self.connection(connection) as db:
            try:
                db.execute("""INSERT INTO alerts(alert_id,trigger_observation_id,session_id,target_id,device_id,
                    ip_address,device_name,session_name,rule_code,event_type,severity,status,description,trigger_rule,
                    trigger_value_ms,triggered_at,created_at)
                    VALUES(?,?,?,?,?,?,?,?,?,'incident',?,'Active',?,?,?,?,?)""",
                    (alert_id, observation['observation_id'], context['session_id'], context['target_id'],
                     context['device_id'], context['ip_address'], context['device_name'], context['session_name'],
                     rule_code, severity, description, trigger_rule, trigger_value_ms,
                     self._utc_timestamp(observation['observed_at']), now))
            except sqlite3.IntegrityError as exc:
                if "UNIQUE constraint failed:" in str(exc):
                    return None
                raise
            row = db.execute("SELECT * FROM alerts WHERE alert_id=?", (alert_id,)).fetchone()
        return self._dict(row)

    def resolve_incident(self, incident: dict, *, observation: dict, reason: str, connection=None) -> dict | None:
        resolved_at = self._utc_timestamp(observation['observed_at']) if reason == 'recovered' else datetime.now(timezone.utc).isoformat()
        with self.connection(connection) as db:
            updated = db.execute("""UPDATE alerts SET status='Resolved',resolved_at=?,resolution_reason=?,
                recovery_observation_id=? WHERE alert_id=? AND status IN ('Active','Acknowledged')""",
                (resolved_at, reason, observation['observation_id'], incident['alert_id']))
            if not updated.rowcount:
                return None
            row = db.execute("SELECT * FROM alerts WHERE alert_id=?", (incident['alert_id'],)).fetchone()
        return self._dict(row)

    def create_recovery(self, *, incident: dict, observation: dict, rule_code: str, description: str,
                        trigger_rule: str) -> dict | None:
        now = datetime.now(timezone.utc).isoformat()
        alert_id = uuid4().hex
        with self._connect() as db:
            try:
                db.execute("""INSERT INTO alerts(alert_id,related_alert_id,trigger_observation_id,recovery_observation_id,
                    session_id,target_id,device_id,ip_address,device_name,session_name,rule_code,event_type,severity,status,
                    description,trigger_rule,triggered_at,resolved_at,resolution_reason,created_at)
                    VALUES(?,?,?,?,?,?,?,?,?,?,?,'recovery','Info','Resolved',?,?,?,?,?,?)""",
                    (alert_id, incident['alert_id'], observation['observation_id'], observation['observation_id'],
                     incident['session_id'], incident['target_id'], incident['device_id'], incident['ip_address'],
                     incident['device_name'], incident['session_name'], rule_code, description, trigger_rule,
                     self._utc_timestamp(observation['observed_at']), now, 'recovered', now))
            except sqlite3.IntegrityError:
                return None
            row = db.execute("SELECT * FROM alerts WHERE alert_id=?", (alert_id,)).fetchone()
        return self._dict(row)

    def get_alert(self, alert_id: str) -> dict | None:
        with self._connect() as db:
            row = db.execute("SELECT * FROM alerts WHERE alert_id=?", (alert_id,)).fetchone()
        return self._dict(row)

    def acknowledge(self, alert_id: str) -> dict | None:
        now = datetime.now(timezone.utc).isoformat()
        with self._connect() as db:
            row = db.execute("SELECT * FROM alerts WHERE alert_id=?", (alert_id,)).fetchone()
            if row is None:
                return None
            if row['status'] == 'Active':
                db.execute("UPDATE alerts SET status='Acknowledged',acknowledged_at=? WHERE alert_id=? AND status='Active'", (now, alert_id))
                row = db.execute("SELECT * FROM alerts WHERE alert_id=?", (alert_id,)).fetchone()
        return self._dict(row)

    def resolve(self, alert_id: str) -> dict | None:
        now = datetime.now(timezone.utc).isoformat()
        with self._connect() as db:
            row = db.execute("SELECT * FROM alerts WHERE alert_id=?", (alert_id,)).fetchone()
            if row is None:
                return None
            if row['status'] != 'Resolved':
                db.execute("UPDATE alerts SET status='Resolved',resolved_at=?,resolution_reason='operator' WHERE alert_id=?", (now, alert_id))
                row = db.execute("SELECT * FROM alerts WHERE alert_id=?", (alert_id,)).fetchone()
        return self._dict(row)

    @staticmethod
    def _where(*, search=None, severity=None, status=None, alert_type=None, session_id=None,
               start_time=None, end_time=None):
        clauses, params = [], []
        if search:
            clauses.append("(ip_address LIKE ? OR device_name LIKE ? OR session_name LIKE ? OR description LIKE ?)")
            value = f"%{search}%"
            params.extend([value] * 4)
        if severity:
            clauses.append("severity=?")
            params.append(severity)
        if status:
            clauses.append("status=?")
            params.append('Active' if status == 'Open' else status)
        if alert_type:
            clauses.append("rule_code=?")
            params.append(alert_type)
        if session_id:
            clauses.append("session_id=?")
            params.append(session_id)
        if start_time:
            clauses.append("triggered_at>=?")
            params.append(start_time)
        if end_time:
            clauses.append("triggered_at<=?")
            params.append(end_time)
        return (" WHERE " + " AND ".join(clauses) if clauses else ""), params

    def list_alerts(self, *, search=None, severity=None, status=None, alert_type=None, session_id=None,
                    start_time=None, end_time=None, limit=50, offset=0):
        where, params = self._where(search=search, severity=severity, status=status, alert_type=alert_type, session_id=session_id,
                                    start_time=start_time, end_time=end_time)
        with self._connect() as db:
            total = db.execute("SELECT COUNT(*) FROM alerts" + where, params).fetchone()[0]
            rows = db.execute("SELECT * FROM alerts" + where + " ORDER BY triggered_at DESC,alert_id DESC LIMIT ? OFFSET ?",
                              (*params, limit, offset)).fetchall()
            counts = self._summary(db)
        return [dict(row) for row in rows], total, counts

    @staticmethod
    def _summary(db):
        rows = db.execute("SELECT severity,status,COUNT(*) AS n FROM alerts GROUP BY severity,status").fetchall()
        result = {"total": 0, "active": 0, "open": 0, "acknowledged": 0, "resolved": 0,
                  "critical": 0, "warning": 0, "info": 0}
        for row in rows:
            count = row['n']
            result['total'] += count
            if row['status'] == 'Active':
                result['active'] += count
                result['open'] += count
            else:
                result[row['status'].lower()] += count
            result[row['severity'].lower()] += count
        return result

    def summary(self):
        with self._connect() as db:
            return self._summary(db)
