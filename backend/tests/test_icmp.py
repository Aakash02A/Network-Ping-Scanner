import asyncio

import pytest

from app.models.scan import ProbeOutcome
from app.scanner.icmp import IcmpProbe


class FakeProcess:
    def __init__(self, returncode: int = 0, stdout: bytes = b"Reply time=2ms", stderr: bytes = b"") -> None:
        self.returncode = returncode
        self.stdout = stdout
        self.stderr = stderr
        self.killed = False

    async def communicate(self) -> tuple[bytes, bytes]:
        return self.stdout, self.stderr

    def kill(self) -> None:
        self.killed = True
        self.returncode = -9


def test_successful_response(monkeypatch: pytest.MonkeyPatch) -> None:
    process = FakeProcess()

    async def create(*args: str, **kwargs: object) -> FakeProcess:
        return process

    monkeypatch.setattr(asyncio, "create_subprocess_exec", create)
    result = asyncio.run(IcmpProbe(platform="win32", ping_path="ping.exe").probe("192.0.2.1", 1000))
    assert result.outcome == ProbeOutcome.RESPONSE
    assert result.response_time_ms == 2


def test_no_response(monkeypatch: pytest.MonkeyPatch) -> None:
    process = FakeProcess(returncode=1, stdout=b"Request timed out")

    async def create(*args: str, **kwargs: object) -> FakeProcess:
        return process

    monkeypatch.setattr(asyncio, "create_subprocess_exec", create)
    result = asyncio.run(IcmpProbe(platform="win32", ping_path="ping.exe").probe("192.0.2.2", 1000))
    assert result.outcome == ProbeOutcome.NO_RESPONSE


def test_missing_ping_executable(monkeypatch: pytest.MonkeyPatch) -> None:
    async def create(*args: str, **kwargs: object) -> FakeProcess:
        raise FileNotFoundError

    monkeypatch.setattr(asyncio, "create_subprocess_exec", create)
    result = asyncio.run(IcmpProbe(platform="win32", ping_path="missing.exe").probe("192.0.2.3", 1000))
    assert result.outcome == ProbeOutcome.ERROR
    assert result.error_code == "ping_not_found"


def test_permission_error(monkeypatch: pytest.MonkeyPatch) -> None:
    async def create(*args: str, **kwargs: object) -> FakeProcess:
        raise PermissionError

    monkeypatch.setattr(asyncio, "create_subprocess_exec", create)
    result = asyncio.run(IcmpProbe(platform="win32", ping_path="ping.exe").probe("192.0.2.4", 1000))
    assert result.outcome == ProbeOutcome.ERROR
    assert result.error_code == "permission_denied"


def test_subprocess_deadline(monkeypatch: pytest.MonkeyPatch) -> None:
    process = FakeProcess()

    async def slow_communicate() -> tuple[bytes, bytes]:
        if process.killed:
            return b"", b""
        await asyncio.sleep(10)
        return b"", b""

    process.communicate = slow_communicate  # type: ignore[method-assign]

    async def create(*args: str, **kwargs: object) -> FakeProcess:
        return process

    monkeypatch.setattr(asyncio, "create_subprocess_exec", create)
    result = asyncio.run(IcmpProbe(platform="win32", ping_path="ping.exe").probe("192.0.2.5", 100))
    assert result.outcome == ProbeOutcome.NO_RESPONSE
    assert process.killed


def test_unexpected_subprocess_error(monkeypatch: pytest.MonkeyPatch) -> None:
    async def create(*args: str, **kwargs: object) -> FakeProcess:
        raise OSError("process creation failed")

    monkeypatch.setattr(asyncio, "create_subprocess_exec", create)
    result = asyncio.run(IcmpProbe(platform="win32", ping_path="ping.exe").probe("192.0.2.6", 1000))
    assert result.outcome == ProbeOutcome.ERROR
    assert result.error_code == "probe_unavailable"


def test_ping_non_timeout_exit_is_error(monkeypatch: pytest.MonkeyPatch) -> None:
    process = FakeProcess(returncode=2, stderr=b"ping: failure")

    async def create(*args: str, **kwargs: object) -> FakeProcess:
        return process

    monkeypatch.setattr(asyncio, "create_subprocess_exec", create)
    result = asyncio.run(IcmpProbe(platform="win32", ping_path="ping.exe").probe("192.0.2.7", 1000))
    assert result.outcome == ProbeOutcome.ERROR
    assert result.error_code == "ping_execution_error"
