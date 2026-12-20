"""Process-local scheduler for persisted, explicit device monitoring sessions."""
import asyncio
import logging
from uuid import uuid4

from app.repositories.monitoring_repository import MonitoringRepository

logger = logging.getLogger(__name__)


class MonitoringService:
    def __init__(self, repository, probe, config, alert_service=None):
        self.repository, self.probe, self.config = repository, probe, config
        self.alert_service = alert_service
        self.tasks: dict[str, asyncio.Task] = {}
        self._semaphore = asyncio.Semaphore(config.max_concurrency)

    def initialize(self):
        self.repository.initialize()

    def create(self, name, interval_seconds, timeout_ms, concurrency):
        if not 5 <= interval_seconds <= 3600: raise ValueError("interval_seconds must be between 5 and 3600")
        if not 100 <= timeout_ms <= self.config.max_timeout_ms: raise ValueError("timeout_ms is outside configured bounds")
        if not 1 <= concurrency <= self.config.max_concurrency: raise ValueError("concurrency is outside configured bounds")
        return self.repository.create_session(name, interval_seconds, timeout_ms, concurrency)

    def start(self, sid):
        session=self.repository.get_session(sid)
        if session is None: raise LookupError("session")
        task=self.tasks.get(sid)
        if session['status']=='running' and task and not task.done(): raise RuntimeError("session_already_running")
        if not any(t['enabled'] for t in session['targets']): raise ValueError("session_requires_enabled_target")
        self.repository.set_status(sid,'running')
        self.tasks[sid]=asyncio.create_task(self._run(sid),name=f"monitor-{sid}")
        return self.repository.get_session(sid)

    async def stop(self, sid):
        session=self.repository.get_session(sid)
        if session is None: raise LookupError("session")
        task=self.tasks.get(sid)
        if task and not task.done():
            task.cancel()
            await asyncio.gather(task,return_exceptions=True)
        current=self.repository.get_session(sid)
        if current and current['status']=='running': self.repository.set_status(sid,'stopped')
        return self.repository.get_session(sid)

    async def _run(self,sid):
        try:
            while True:
                targets=[t for t in self.repository.targets(sid) if t['enabled']]
                session=self.repository.get_session(sid)
                if not session or session['status']!='running': return
                session_semaphore=asyncio.Semaphore(session['concurrency'])
                cycle=uuid4().hex
                async def one(target):
                    try:
                        async with session_semaphore:
                            async with self._semaphore:
                                result=await asyncio.wait_for(self.probe.probe(target['ip_address'],session['timeout_ms']),session['timeout_ms']/1000+1)
                    except asyncio.TimeoutError:
                        from app.models.scan import ProbeOutcome, ProbeResult
                        from datetime import datetime, timezone
                        result=ProbeResult(ip=target['ip_address'],outcome=ProbeOutcome.ERROR,response_time_ms=None,timestamp=datetime.now(timezone.utc),error_code='probe_timeout')
                    except Exception:
                        logger.exception("Monitoring probe failed for %s",target['ip_address'])
                        from app.models.scan import ProbeOutcome, ProbeResult
                        from datetime import datetime, timezone
                        result=ProbeResult(ip=target['ip_address'],outcome=ProbeOutcome.ERROR,response_time_ms=None,timestamp=datetime.now(timezone.utc),error_code='probe_execution_error')
                    def process_alert(connection, observation):
                        if self.alert_service is not None:
                            self.alert_service.process_observation(
                                sid,
                                target['target_id'],
                                observation_id=observation['observation_id'],
                                connection=connection,
                            )
                    try:
                        self.repository.record(
                            sid,
                            target,
                            cycle,
                            result,
                            on_persist=process_alert if self.alert_service is not None else None,
                        )
                    except Exception:
                        # Observation and alert writes share a transaction. If alert
                        # evaluation fails, neither is committed; monitoring can retry
                        # on its next cycle without storing an inconsistent partial event.
                        logger.exception("Unable to atomically persist monitoring observation and alert for %s",
                                         target['ip_address'])
                await asyncio.gather(*(one(t) for t in targets))
                self.repository.prune(self.config.monitoring_retention_days)
                await asyncio.sleep(session['interval_seconds'])
        except asyncio.CancelledError:
            pass
        except Exception:
            logger.exception("Monitoring session %s failed",sid)
            self.repository.set_status(sid,'failed',error='monitoring_scheduler_error')
            return
        self.repository.set_status(sid,'stopped')

    async def shutdown(self):
        tasks=list(self.tasks.values())
        for task in tasks:
            if not task.done(): task.cancel()
        if tasks: await asyncio.gather(*tasks,return_exceptions=True)
        self.tasks.clear()

    def delete(self,sid):
        session=self.repository.get_session(sid)
        if session is None: raise LookupError("session")
        if session['status']=='running': raise RuntimeError("session_running")
        self.repository.delete_session(sid)

