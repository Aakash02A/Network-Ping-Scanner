"""Bounded asynchronous scan orchestration."""

import asyncio
import logging
from datetime import datetime, timezone
from uuid import uuid4

from app.core.config import Settings, settings
from app.models.scan import ProbeOutcome, ScanJob, ScanStatus
from app.repositories.scan_repository import ScanRepository
from app.repositories.inventory_repository import InventoryRepository
from app.scanner.icmp import IcmpProbe
from app.scanner.target_parser import parse_target

logger = logging.getLogger(__name__)


class ScanLimitError(RuntimeError):
    """Raised when the service's active scan bound is reached."""


class ScanService:
    def __init__(
        self,
        repository: ScanRepository | None = None,
        probe: IcmpProbe | None = None,
        config: Settings = settings,
        inventory_repository: InventoryRepository | None = None,
    ) -> None:
        self.repository = repository or ScanRepository()
        self.probe = probe or IcmpProbe()
        self.config = config
        self.inventory_repository = inventory_repository or InventoryRepository(self.repository.database_path)
        self._global_probe_semaphore = asyncio.Semaphore(config.max_concurrency)

    def create(self, target: str, timeout_ms: int, concurrency: int) -> ScanJob:
        parsed = parse_target(target, max_targets=self.config.max_targets)
        if self.repository.active_count() >= self.config.max_active_scans:
            raise ScanLimitError("Maximum number of active scans has been reached")
        now = datetime.now(timezone.utc)
        job = ScanJob(
            scan_id=uuid4().hex,
            target=parsed.canonical,
            status=ScanStatus.QUEUED,
            total_targets=len(parsed.addresses),
            timeout_ms=timeout_ms,
            concurrency=min(concurrency, self.config.max_concurrency),
            created_at=now,
        )
        self.repository.add(job)
        job.task = asyncio.create_task(self._run(job, parsed.addresses), name=f"scan-{job.scan_id}")
        return job

    async def _run(self, job: ScanJob, addresses: tuple[str, ...]) -> None:
        job.status = ScanStatus.RUNNING
        job.started_at = datetime.now(timezone.utc)
        self.repository.save(job)
        queue: asyncio.Queue[str] = asyncio.Queue()
        for address in addresses:
            queue.put_nowait(address)

        async def worker() -> None:
            while True:
                try:
                    address = queue.get_nowait()
                except asyncio.QueueEmpty:
                    return
                try:
                    async with self._global_probe_semaphore:
                        result = await self.probe.probe(address, job.timeout_ms)
                    job.results.append(result)
                    self.repository.record_result(job, result)
                finally:
                    queue.task_done()

        workers = [asyncio.create_task(worker()) for _ in range(min(job.concurrency, len(addresses)))]
        try:
            await asyncio.gather(*workers)
            job.status = (
                ScanStatus.PARTIAL
                if any(result.outcome == ProbeOutcome.ERROR for result in job.results)
                else ScanStatus.COMPLETED
            )
        except asyncio.CancelledError:
            for worker_task in workers:
                worker_task.cancel()
            await asyncio.gather(*workers, return_exceptions=True)
            job.status = ScanStatus.CANCELLED
        except Exception:
            for worker_task in workers:
                worker_task.cancel()
            await asyncio.gather(*workers, return_exceptions=True)
            job.status = ScanStatus.PARTIAL if job.results else ScanStatus.FAILED
            job.fatal_error = "scan_execution_error"
        finally:
            job.completed_at = datetime.now(timezone.utc)
            try:
                self.inventory_repository.process_scan(job)
            except Exception:
                logger.exception("Unable to integrate scan %s into device inventory", job.scan_id)
            self.repository.save(job)

    async def cancel(self, job: ScanJob) -> ScanJob:
        if job.status in {ScanStatus.QUEUED, ScanStatus.RUNNING}:
            job.status = ScanStatus.CANCELLING
            self.repository.save(job)
            task = job.task
            if isinstance(task, asyncio.Task) and not task.done():
                task.cancel()
                try:
                    await task
                except asyncio.CancelledError:
                    # A queued task may be cancelled before its coroutine gets its first turn.
                    pass
                if job.started_at is None:
                    # A task cancelled before its first event-loop turn cannot run _run's handler.
                    job.status = ScanStatus.CANCELLED
                    job.completed_at = datetime.now(timezone.utc)
                    self.repository.save(job)
        return job
