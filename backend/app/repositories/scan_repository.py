"""In-memory scan job repository; all access occurs on the API event loop."""

from app.models.scan import ScanJob, ScanStatus


class ScanRepository:
    def __init__(self, *, max_jobs: int = 100) -> None:
        if max_jobs < 1:
            raise ValueError("max_jobs must be positive")
        self._jobs: dict[str, ScanJob] = {}
        self.max_jobs = max_jobs

    def add(self, job: ScanJob) -> None:
        terminal = {ScanStatus.COMPLETED, ScanStatus.PARTIAL, ScanStatus.FAILED, ScanStatus.CANCELLED}
        while len(self._jobs) >= self.max_jobs:
            oldest_terminal = next(
                (scan_id for scan_id, existing in self._jobs.items() if existing.status in terminal),
                None,
            )
            if oldest_terminal is None:
                raise RuntimeError("In-memory scan repository is full")
            self._jobs.pop(oldest_terminal)
        self._jobs[job.scan_id] = job

    def get(self, scan_id: str) -> ScanJob | None:
        return self._jobs.get(scan_id)

    def remove(self, scan_id: str) -> ScanJob | None:
        return self._jobs.pop(scan_id, None)

    def active_count(self) -> int:
        active = {ScanStatus.QUEUED, ScanStatus.RUNNING, ScanStatus.CANCELLING}
        return sum(job.status in active for job in self._jobs.values())

    def all(self) -> list[ScanJob]:
        return list(self._jobs.values())
