# Docker ICMP Compatibility Runtime Verification

**Status:** Actual scanner API ICMP requests **passed** on Windows 11 + Docker Desktop + Linux containers on WSL2. This is not native Linux or macOS runtime evidence. No application source, Docker configuration, or schema was changed for this verification.

## Implementation and result classification

`backend/app/scanner/icmp.py` locates `ping` on `PATH` and launches it without a shell. A Linux Python process uses iputils arguments equivalent to `ping -n -c 1 -W <timeout-seconds> <IPv4>`; the scanner API rejects hostnames and accepts a single IPv4 target, range, or CIDR. Each request below used one single IPv4 address.

- Exit code zero becomes `response`; RTT is parsed from ping output, with elapsed process time as fallback.
- Exit code one or the outer timeout becomes `no_response`.
- Permission, executable, or other execution failures become `error` with an error code.
- A `no_response` result means no probe reply was received; it is not proof that the target is offline.

The API request schema is `POST /api/scans` with `target`, `timeout` in milliseconds, and `concurrency`. Creation returns HTTP 202 and a scan ID; `GET /api/scans/{scan_id}` reports completion, and `GET /api/scans/{scan_id}/results` returns each target's `outcome`, `response_time_ms`, and `error`.

## Runtime environment and container configuration

Verified on **2026-12-20**:

- Host: Windows 11.
- Runtime: Docker Desktop with Linux containers on WSL2; container logs identify the WSL2 Linux kernel.
- Docker Engine: 29.10.2; Compose: 5.8.1.
- Compose backend state: running and healthy.
- Runtime user: UID/GID `10001:10001`.
- `Privileged=false`; Docker `CapAdd=null`.
- `/usr/bin/ping` exists and reports file capability `cap_net_raw=ep`.
- Compose uses its default bridge network. No Docker capability was added for the tests.

The ping executable's file capability is distinct from Docker's `CapAdd`. The successful observations show that the current Compose configuration works on this host; they do not prove that the executable file capability can be removed or that every host/runtime behaves the same.

## Compose scanner API tests

Exactly one target was submitted per scan. Both used a 1000 ms timeout and concurrency 1. No subnet or other target was scanned.

### Test A — container loopback

Request:

```http
POST http://127.0.0.1:8000/api/scans
Content-Type: application/json

{"target":"127.0.0.1","timeout":1000,"concurrency":1}
```

Create response: HTTP **202 Accepted**.

```json
{"scan_id":"4c5288cbb3e14335903371673c1ec3a9","status":"queued","total_targets":1,"start_time":"2026-12-20T15:00:17.271880Z"}
```

Status request: `GET /api/scans/4c5288cbb3e14335903371673c1ec3a9`, HTTP **200**.

```json
{"scan_id":"4c5288cbb3e14335903371673c1ec3a9","target":"127.0.0.1","status":"completed","total_targets":1,"completed_targets":1,"responding_targets":1,"start_time":"2026-12-20T15:00:17.280593Z","completion_time":"2026-12-20T15:00:17.300286Z"}
```

Results request: `GET /api/scans/4c5288cbb3e14335903371673c1ec3a9/results`, HTTP **200**.

```json
{"scan_id":"4c5288cbb3e14335903371673c1ec3a9","status":"completed","results":[{"ip_address":"127.0.0.1","outcome":"response","response_time_ms":0.113,"timestamp":"2026-12-20T15:00:17.284436Z","error":null}]}
```

**Result: PASS.** The scanner reported `response`, with RTT **0.113 ms**, no error code, and no error message.

Backend log lines associated with this scan:

```text
backend-1 | INFO:     172.18.0.1:51100 - "POST /api/scans HTTP/1.1" 202 Accepted
backend-1 | INFO:     172.18.0.1:51108 - "GET /api/scans/4c5288cbb3e14335903371673c1ec3a9 HTTP/1.1" 200 OK
backend-1 | INFO:     172.18.0.1:51116 - "GET /api/scans/4c5288cbb3e14335903371673c1ec3a9/results HTTP/1.1" 200 OK
```

### Test B — authorized laptop IPv4

Request:

```http
POST http://127.0.0.1:8000/api/scans
Content-Type: application/json

{"target":"172.1.25.138","timeout":1000,"concurrency":1}
```

Create response: HTTP **202 Accepted**.

```json
{"scan_id":"349fb586fdcc4596811b4f790409f6ea","status":"queued","total_targets":1,"start_time":"2026-12-20T15:00:17.640488Z"}
```

Status request: `GET /api/scans/349fb586fdcc4596811b4f790409f6ea`, HTTP **200**.

```json
{"scan_id":"349fb586fdcc4596811b4f790409f6ea","target":"172.1.25.138","status":"completed","total_targets":1,"completed_targets":1,"responding_targets":1,"start_time":"2026-12-20T15:00:17.646301Z","completion_time":"2026-12-20T15:00:17.659132Z"}
```

Results request: `GET /api/scans/349fb586fdcc4596811b4f790409f6ea/results`, HTTP **200**.

```json
{"scan_id":"349fb586fdcc4596811b4f790409f6ea","status":"completed","results":[{"ip_address":"172.1.25.138","outcome":"response","response_time_ms":1.2,"timestamp":"2026-12-20T15:00:17.650793Z","error":null}]}
```

**Result: PASS.** The scanner reported `response`, with RTT **1.2 ms**, no error code, and no error message.

Backend log lines associated with this scan:

```text
backend-1 | INFO:     172.18.0.1:51124 - "POST /api/scans HTTP/1.1" 202 Accepted
backend-1 | INFO:     172.18.0.1:51126 - "GET /api/scans/349fb586fdcc4596811b4f790409f6ea HTTP/1.1" 200 OK
backend-1 | INFO:     172.18.0.1:51142 - "GET /api/scans/349fb586fdcc4596811b4f790409f6ea/results HTTP/1.1" 200 OK
```

## Classification coverage

| Outcome | Live API verification | Automated/source evidence |
|---|---|---|
| `response` | **PASS** for both loopback and the authorized IPv4 above. | Existing tests cover successful probe parsing. |
| `no_response` | **NOT TESTED live.** No authorized controlled no-reply target was provided; no unrelated address was probed. | Implemented for iputils return code 1 and outer timeout. Existing tests use mocked subprocess results. |
| `error` | **NOT TESTED live.** Neither allowed target produced a probe error. | Implemented for missing executable, permission denial, invalid target output, and execution failures. Existing tests use mocked subprocess results. |

The scanner API accepts IPv4 literals, not hostnames. Hostname-resolution classification is therefore not an API test case.

## Platform scope

| Host/runtime | Status |
|---|---|
| Windows 11 + Docker Desktop + Linux containers/WSL2 | **TESTED AND PASSED** for the two exact scanner API targets above. |
| Native Linux + Docker Engine | **NOT TESTED.** |
| macOS + Docker Desktop/Linux VM | **NOT TESTED.** |

Docker Desktop runs Linux containers through its Linux VM/networking layer. A successful host-native Windows ping is not evidence for container-originated ICMP. These results establish behavior only for this Docker Desktop/WSL2 environment and the two tested destinations. Routing, firewall, VPN, endpoint-security, target response policy, and Docker Desktop version can affect other environments. macOS Local Network permissions and native Linux routing/firewall behavior remain to be verified.

## Regression tests

Executed after the runtime checks on 2026-12-20:

- From `backend/`: `.\.venv\Scripts\python.exe -m pytest -v` — **57 passed, 0 failed**, exit code 0. One existing Starlette/httpx deprecation warning was reported.
- From `frontend/`: `npm.cmd run test:availability` — **5 passed, 0 failed**, exit code 0.
- `npm.cmd run lint` — exit code 0.
- `npm.cmd run build` — exit code 0; Vite emitted its existing `__dirname` / future native config-loader warning.
- `git diff --check` — exit code 0.
- `docker compose config` — exit code 0; `docker compose ps` showed the backend healthy and frontend running.

The existing ICMP unit tests mock subprocess behavior; they do not substitute for the two live API observations above.

## References

- [Docker Desktop networking](https://docs.docker.com/desktop/features/networking/)
- [Docker runtime capabilities](https://docs.docker.com/engine/containers/run/)
- [Docker Desktop macOS Local Network permission](https://docs.docker.com/desktop/setup/install/mac-permission-requirements/)
- [Linux `ping(8)`](https://man7.org/linux/man-pages/man8/ping.8.html)
