"""Safe asynchronous system-ping adapter for IPv4 hosts."""

import asyncio
import re
import shutil
import sys
import time
from datetime import datetime, timezone

from app.models.scan import ProbeOutcome, ProbeResult


_RTT_RE = re.compile(r"time\s*[=<]\s*(\d+(?:\.\d+)?)\s*ms", re.IGNORECASE)
_RTT_EQ_RE = re.compile(r"time\s*=\s*(\d+(?:\.\d+)?)\s*ms", re.IGNORECASE)


class IcmpProbe:
    """Run one echo request without a shell and with an outer deadline."""

    def __init__(self, *, platform: str | None = None, ping_path: str | None = None) -> None:
        self.platform = platform or sys.platform
        self.ping_path = ping_path

    def _arguments(self, ip: str, timeout_ms: int) -> list[str]:
        executable = self.ping_path or shutil.which("ping")
        if not executable:
            raise FileNotFoundError("ping executable was not found")
        if self.platform == "win32":
            return [executable, "-n", "1", "-w", str(timeout_ms), ip]
        if self.platform == "darwin":
            return [executable, "-n", "-c", "1", "-W", str(timeout_ms), ip]
        if self.platform.startswith("linux"):
            # iputils ping -W uses seconds; external wait_for enforces the hard deadline.
            return [executable, "-n", "-c", "1", "-W", f"{timeout_ms / 1000:.3f}", ip]
        raise OSError("ICMP ping is unsupported on this operating system")

    async def probe(self, ip: str, timeout_ms: int) -> ProbeResult:
        checked_at = datetime.now(timezone.utc)
        started = time.monotonic()
        try:
            args = self._arguments(ip, timeout_ms)
            process = await asyncio.create_subprocess_exec(
                *args,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )
        except FileNotFoundError:
            return ProbeResult(ip, ProbeOutcome.ERROR, None, checked_at, "ping_not_found")
        except PermissionError:
            return ProbeResult(ip, ProbeOutcome.ERROR, None, checked_at, "permission_denied")
        except OSError:
            return ProbeResult(ip, ProbeOutcome.ERROR, None, checked_at, "probe_unavailable")
        except Exception:
            return ProbeResult(ip, ProbeOutcome.ERROR, None, checked_at, "probe_execution_error")

        try:
            stdout, stderr = await asyncio.wait_for(
                process.communicate(), timeout=(timeout_ms / 1000) + 0.5
            )
        except asyncio.TimeoutError:
            process.kill()
            await process.communicate()
            return ProbeResult(ip, ProbeOutcome.NO_RESPONSE, None, checked_at, "timeout")
        except asyncio.CancelledError:
            if process.returncode is None:
                process.kill()
                await process.communicate()
            raise
        except OSError:
            if process.returncode is None:
                process.kill()
                await process.communicate()
            return ProbeResult(ip, ProbeOutcome.ERROR, None, checked_at, "probe_execution_error")
        except Exception:
            if process.returncode is None:
                process.kill()
                await process.communicate()
            return ProbeResult(ip, ProbeOutcome.ERROR, None, checked_at, "probe_execution_error")

        output = (stdout + b"\n" + stderr).decode(errors="replace")
        if process.returncode == 0:
            rtt_match = _RTT_EQ_RE.search(output) or _RTT_RE.search(output)
            measured = (
                float(rtt_match.group(1))
                if rtt_match
                else round((time.monotonic() - started) * 1000, 2)
            )
            return ProbeResult(ip, ProbeOutcome.RESPONSE, measured, checked_at)

        lowered = output.lower()
        if any(token in lowered for token in ("permission denied", "operation not permitted", "access is denied")):
            return ProbeResult(ip, ProbeOutcome.ERROR, None, checked_at, "permission_denied")
        if any(token in lowered for token in ("could not find host", "bad address", "name or service not known")):
            return ProbeResult(ip, ProbeOutcome.ERROR, None, checked_at, "invalid_target")
        if process.returncode not in (0, 1):
            return ProbeResult(ip, ProbeOutcome.ERROR, None, checked_at, "ping_execution_error")
        return ProbeResult(ip, ProbeOutcome.NO_RESPONSE, None, checked_at, "no_reply")
