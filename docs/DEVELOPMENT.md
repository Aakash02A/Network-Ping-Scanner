# Development

Development uses Vite and FastAPI. The normal end-user deployment uses prebuilt images; this document is for local source development and implementation details. The project is MIT-licensed.


---

<!-- merged from frontend/README.md -->

# Frontend

The frontend is a React + TypeScript single-page application built with Vite. It contains 12 routed pages: Dashboard, Network Scanner, Devices, Networks, Logical Topology, Live Monitor, Availability, Alerts, Scan History, Analytics, Reports, and Settings. Shared Global Search is available from the application layout.

The pages use the existing FastAPI APIs for their supported behavior. Operational device, network, scan, monitoring, availability, alert, analytics, and report data comes from API responses; Settings combines supported browser preferences with backend-created monitoring session defaults. `frontend/src/data/mockData.ts` remains only for legacy/local UI context and is not an operational page fallback. API failures are shown as errors rather than replaced with sample records. See [the page/API mapping](../docs/USER-GUIDE.md) for scope and limitations.

## Local development

Requirements: a compatible Node.js/npm installation and a running backend. From this directory:

```powershell
npm install
npm run dev
```

Vite serves the page on port 3000. The shared client defaults to `http://127.0.0.1:8000`. To set a build-time/development default, copy `.env.example` to `.env.local`, set `VITE_API_BASE_URL`, and restart Vite. The Settings page can also persist a browser-side backend URL override. This value is public browser configuration; do not put secrets in it.

Start and configure the backend using [`backend/README.md`](../backend/README.md). The API's interactive documentation is at <http://127.0.0.1:8000/docs> while it is running.

## Tests and checks

Run all frontend Node tests from this directory:

```powershell
node --test tests/*.test.mjs
npm.cmd run lint
npm.cmd run build
```

The `test:availability` package script runs the Availability-focused test file only. Production Docker uses the multi-stage image and Nginx config in this directory; normal users should follow the root Docker quick start and use prebuilt GHCR images.

## Data and limitations

The frontend does not own monitoring or scan persistence; SQLite data is served by the backend. Reports are generated snapshots and are not saved by a report API. CSV exports prefix formula-like or leading-control user text before applying standard CSV quoting; JSON export behavior is unchanged. The application does not infer hostnames, MAC/vendor identity, device type, or physical topology. A hosted browser demo cannot perform unrestricted probes against a visitor's private LAN and is not equivalent to the local Docker deployment.


---

<!-- merged from backend/README.md -->

# Network Ping Scanner Backend

**Status:** The FastAPI backend implements bounded IPv4 ICMP scanning, SQLite scan history and device/network inventory, monitoring sessions and observations, availability calculations, and persisted alerts. Active asyncio task handles remain in memory; sessions interrupted by process restart are marked failed and are not automatically resumed. See the root README and roadmap for integration and verification boundaries.

## Requirements

- Python 3.11 or newer (uses `StrEnum` and modern type syntax).
- Local Windows probe behavior and Linux-container ICMP behavior on Windows Docker Desktop have runtime evidence. Native Linux and macOS environments have not been runtime-tested.
- The operating system's `ping` executable must be available on `PATH`.

## Install and start on Windows

From PowerShell in the repository root:

```powershell
cd backend
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

The API binds to loopback by default in these instructions. Open the interactive API docs at <http://127.0.0.1:8000/docs>. In another PowerShell window, change to `backend`, activate the same environment, then run `python -m pytest -q`.

## Backend-managed monitoring

Monitoring runs in the backend independently of browser connections and stops when the backend process exits. Targets must be existing inventory devices explicitly added to a session; arbitrary ranges are not monitored. The first cycle begins immediately; subsequent cycles wait the configured interval after completion, so cycles do not overlap. Stop cancels an in-flight cycle safely; completed observations remain persisted. A process restart marks prior running sessions failed with `interrupted_by_restart` and keeps their observations; users may restart the session. Graceful shutdown records stopped state. This is not monitoring continuity across backend restarts.

Configuration: `NPS_MONITORING_DEFAULT_INTERVAL_SECONDS` defaults to 30 seconds (valid 1ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Å“3600; API sessions accept 5ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Å“3600), and `NPS_MONITORING_RETENTION_DAYS` defaults to 30 (valid 1ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Å“3650). Sessions default to a 2000 ms probe timeout and concurrency 8. Session concurrency is capped by `NPS_MAX_CONCURRENCY`; the same configured global bound applies across monitoring sessions. Retention removes only monitoring observations, never scan history, devices, or networks.

Monitoring routes: `GET/POST /api/monitoring/sessions`; `GET /api/monitoring/sessions/{session_id}`; session `/start`, `/stop`, and safe `DELETE`; session `/targets` list/add and `/{target_id}` enable/disable/delete; `GET /api/monitoring/observations`, `/sessions/{session_id}/observations`, `/devices/{device_id}/observations`; and `GET /api/monitoring/status`. Observation APIs support pagination, time range, session, device, and outcome filters. `response`, `no_response`, and `error` are distinct. No-response is not proof of offline status, and errors are not downtime.

### Availability (implemented)

- `GET /api/monitoring/devices/{device_id}/availability?period=24h|7d|30d|custom`
- `GET /api/monitoring/devices/{device_id}/availability/history?period=24h|7d|30d|custom`

For `period=custom`, provide both `start_time` and `end_time` as ISO-8601 timestamps; ranges are limited to 366 days. Presets end at request time. The summary returns uptime seconds, confirmed non-response seconds, unknown seconds, availability percentage, and coverage percentage. Percentage is uptime divided by known (uptime + confirmed non-response) time; it is `null` when no time is known. History returns 1-hour buckets for 24h, 6-hour buckets for 7d, and 24-hour buckets for 30d/custom. Bucket edges are clipped to the requested range.

Method: each persisted observation supports at most the monitoring session's configured interval beginning at its timestamp, clipped at that target's next observation in the same session and at the requested range edges. Only `response` and `no_response` contribute known time. `error` overrides overlapping older support as unknown; uncovered gaps are unknown. Overlapping sessions never double-count time: the most recently observed supported outcome is used. No observation means unknown, not downtime. No historical rows or assumed monitoring periods are created. Retention can remove old observations, so calculations describe retained evidence only. See [availability methodology and SQLite details](../docs/DATABASE.md#availability-calculation).

### Alerts (implemented backend behavior)

New local alert incidents are generated only from persisted monitoring observations and are scoped to one monitoring session target:

- Three consecutive `no_response` observations create one Critical host-unreachable incident. Its wording reports missed ICMP replies; it does not prove the host is offline.
- A later `response` resolves the same incident, including an acknowledged incident, and records the recovery observation, time, and `recovered` reason. The original incident row remains in history.
- `error` and every other non-`no_response` observation break a pending failure streak. Missing observations, insufficient coverage, and stopped/interrupted sessions do not create incidents or imply recovery. Gaps beyond the configured interval plus timeout and scheduler tolerance break a pending streak.
- Acknowledgement and manual resolution persist. Manual resolution records the `operator` reason. A later separate three-failure streak can create a new incident after the prior incident is resolved.
- Observation insertion and alert evaluation use the same SQLite transaction. A failed alert write rolls back the observation insert; duplicate-cycle inserts are ignored. The triggering-observation key prevents a replay from generating a duplicate incident.

There are no new high-latency alerts, Settings threshold control, email, push, or external notifications. Existing high-latency/recovery rows from schema version 1 remain available as historical records and are not regenerated. Alert schema version 2 is initialized additively, migrates the prior `Open` value to `Active`, and preserves existing alert records and references. Alert history is not removed by monitoring-observation retention. See [alert tables and API behavior](../docs/DATABASE.md#alerts).

API:

- `GET /api/alerts` accepts `search`, `severity` (`Critical|Warning|Info`), `status` (`Active|Acknowledged|Resolved`; legacy `Open` filter is accepted as an alias), alert `type` (rule code), `session_id`, inclusive `start_time`/`end_time` ISO-8601 bounds, and `limit`/`offset` (1ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Å“100 and nonnegative). The response includes filtered `items`/`total` plus overall `counts`; `counts.open` remains as a compatibility alias for `counts.active`.
- `GET /api/alerts/{alert_id}` returns one persisted alert or HTTP 404.
- `GET /api/alerts/summary` returns overall retained event counts.
- `POST /api/alerts/{alert_id}/acknowledge` changes an actionable incident to acknowledged; resolved rows return HTTP 409.
- `POST /api/alerts/{alert_id}/resolve` records operator resolution.

Unknown alert IDs return HTTP 404 and malformed or reversed time ranges return HTTP 422. Deleting a device, monitoring target/session, or observation keeps the alert snapshot and nulls the relevant reference.

If script activation is restricted by local PowerShell policy, use the interpreter directly:

```powershell
cd backend
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

## Configuration

Optional environment overrides are read at process startup:

| Variable | Default | Bounds |
|---|---:|---:|
| `NPS_DEFAULT_TIMEOUT_MS` | `1000` | 100ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Å“10000 |
| `NPS_MAX_TIMEOUT_MS` | `10000` | 100ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Å“30000 |
| `NPS_DEFAULT_CONCURRENCY` | `32` | 1ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Å“128 and no greater than max |
| `NPS_MAX_CONCURRENCY` | `64` | 1ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Å“128 |
| `NPS_MAX_TARGETS` | `256` | 1ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Å“4096 |
| `NPS_MAX_ACTIVE_SCANS` | `2` | 1ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Å“16 |
| `NETWORK_SCANNER_DATABASE_PATH` | `backend/data/scanner.sqlite3` | SQLite file path; relative paths resolve from the backend process working directory |

Each request may choose timeout from 100 ms through the configured maximum and concurrency from 1 through the configured maximum. Values above the configured target cap are rejected before address expansion. The repository retains at most 100 jobs per process, evicting the oldest terminal job when full. SQLite stores records and probe results; active task handles are not persisted. On restart, queued/running/cancelling records are marked failed with `interrupted_by_restart`, retaining completed results.

## API

### Health

`GET /api/health`

```json
{
  "status": "healthy",
  "service": "network-ping-scanner-backend"
}
```

### Create a scan

`POST /api/scans` with JSON body:

```json
{
  "target": "192.168.1.0/24",
  "timeout": 1000,
  "concurrency": 32
}
```

`target` accepts a single IPv4 address, an inclusive `start-end` IPv4 range, or an IPv4 CIDR. CIDR expansion probes usable hosts (network/broadcast excluded for prefix lengths through /30; /31 and /32 use `ipaddress.hosts()` semantics). A successful request returns HTTP 202:

```json
{
  "scan_id": "opaque-id",
  "status": "queued",
  "total_targets": 254,
  "start_time": "2026-12-18T12:00:00Z"
}
```

Example from PowerShell:

```powershell
$body = @{ target = '192.168.1.10'; timeout = 1000; concurrency = 8 } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/scans -ContentType 'application/json' -Body $body
```

### Read status and results

- `GET /api/scans/{scan_id}` returns target, lifecycle status, total/completed/responding counts, start time and completion time.
- `GET /api/scans/{scan_id}/results` returns `ip_address`, `outcome`, nullable `response_time_ms`, UTC `timestamp`, and nullable error code for each completed target.
- `POST /api/scans/{scan_id}/cancel` cooperatively cancels queued/in-flight work.
- `GET /api/scans?search=<target>&status=<status>&limit=50&offset=0` lists history newest first. `limit` is bounded to 1ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Å“100; search matches the target and status accepts scanner lifecycle states.

### Devices and observations

```http
GET /api/devices?search=127.0.0.1&observed_status=response&sort_by=last_seen&sort_order=desc&limit=50&offset=0
GET /api/devices/{device_id}
GET /api/devices/{device_id}/history?limit=50&offset=0
PATCH /api/devices/{device_id}
Content-Type: application/json

{"name":"Gateway","description":"User supplied note"}
```

`GET /api/devices` returns `{items,total,counts,limit,offset}`. Search matches IP, user name, or optional hostname. `observed_status` accepts `response`, `no_response`, or `probe_error`; `sort_by` accepts `first_seen` or `last_seen`, with `asc`/`desc` order. Pagination limit is 1ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Å“100. A device is created only from a real `response` scan result. Subsequent responses update successful timestamps/RTT; no-response and error outcomes add observations and change the latest observed outcome without deleting the device or claiming it is offline. User-editable metadata is limited to `name` and `description`; hostname, MAC, and vendor remain null unless a future verified source populates them. `DELETE /api/devices/{device_id}` removes inventory metadata/observations/associations while preserving original scan history/results.

### Network profiles

```http
GET /api/networks?search=office
POST /api/networks
Content-Type: application/json

{"name":"Office LAN","cidr":"192.168.1.0/24","description":"Local profile"}

GET /api/networks/{network_id}
PATCH /api/networks/{network_id}
Content-Type: application/json

{"description":"Updated note"}

DELETE /api/networks/{network_id}
```

Network responses include `device_count` and up to 20 actual associated device previews. CIDRs must be valid IPv4 network/prefix values; host bits are normalized to the canonical network address. Duplicate canonical CIDRs return HTTP 409; invalid IPv4 CIDRs return HTTP 422. Profiles associate devices only when a successful scan observation's IP is contained by both its validated scan target and the configured CIDR. Creating/updating a profile reconciles associations from retained successful observations. Deleting a profile removes its join rows but preserves device and scan records.

Outcomes are `response`, `no_response`, and `error`. `no_response` means no ICMP echo reply arrived within the probe deadline; it does not prove the host is offline. Probe status is independent of any service/port availability.

Malformed/unsupported targets and bound violations return HTTP 422; unknown scan IDs return 404; active scan limit returns 429. Request validation failures use HTTP 422. No shell command or executable path is accepted from the API.

## SQLite backup and restore

The backend provides an offline `app.database_admin` command that uses SQLite's online backup API, validates backup files, and preserves a pre-restore database snapshot. Restore requires stopping the backend first; it is not an HTTP endpoint. For Docker Compose commands, safety details, and failure handling, see [`docs/DOCKER-GUIDE.md#backup-and-restore`](../docs/DOCKER-GUIDE.md#backup-and-restore).

## Tests

From `backend/` run:

```powershell
python -m pytest -q
```

Tests mock the subprocess boundary and use temporary SQLite files, so the automated suite does not require network access or modify the configured user database. They cover scan target parsing and limits, API lifecycle and errors, SQLite initialization/restart, inventory CRUD, scan-to-inventory association and idempotency, search/filter/sort/pagination, and scanner response/no-response/error handling.

**P2-06 verification (2026-12-19):** The backend virtual-environment pytest command passed 57 tests. The suite emitted one existing Starlette deprecation warning about using httpx with starlette.testclient. Tests use isolated temporary SQLite files and mocked probe adapters. The rendered integration also verified persisted alert acknowledgement/recovery across frontend refresh and backend restarts; no real ICMP probe was run in that integration pass. See the project roadmap for frontend, browser, SQLite integrity, and Docker verification boundaries.

**Current regression check (2026-12-22):** `backend\.venv\Scripts\python.exe -m pytest -p no:cacheprovider -v` passed 65 tests with one existing Starlette/httpx deprecation warning. Test databases are isolated temporary files.

## Limitations

- Scanning is IPv4 ICMP only; no IPv6, TCP, ARP/MAC discovery, or PTR lookup are implemented. Monitoring does not resume automatically after process restart. Alerts use the limited local rules above and have no external notification or configurable threshold. The inventory does not invent hostnames, MAC/vendor identity, device types, or physical topology.
- At most 100 jobs are retained by the repository; the oldest terminal record and associated results are deleted when that cap is reached. Active jobs are not evicted.
- A subprocess `ping` is platform/locale dependent. Windows is the intended initial platform; Linux/macOS branches require independent validation. ICMP permissions and routing can differ by OS and environment.
- The service is intended for local trusted use. Do not expose it to an untrusted LAN or the public internet. Scan only networks you own or have permission to inspect.
- For direct local use, bind to `127.0.0.1`; deployment networking and container access will be addressed in a later milestone.

## Frontend Scanner integration

Start the backend using the local setup steps above. In another terminal, start the frontend:

```powershell
cd frontend
npm install
npm run dev
```

The Scanner page calls health, scan create, status, results, and cancel endpoints. Scan History calls scan history and results. Devices and Networks use their inventory/profile routes. Their API base URL is configured centrally with `VITE_API_BASE_URL`; copy `frontend/.env.example` to `frontend/.env.local` to override the default `http://127.0.0.1:8000`. Restart Vite after changing environment values. This is a public browser setting and must not contain secrets.

While queued or running, the Scanner page refreshes status and results every 1.5 seconds and stops polling at a terminal state. Progress is completed targets divided by total targets. No timer-based progress or sample results are shown. Cancellation is reported only after the API confirms the resulting state. `no_response` is shown as ÃƒÂ¢Ã¢â€šÂ¬Ã…â€œNo ICMP response,ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â not proof that a host is offline. PTR lookup and pause/resume are outside the current scanner API scope; other routed pages have their supported API integrations documented in the frontend mapping.

The app's CORS allowlist is configured with `NPS_CORS_ORIGINS`, a comma-separated list of exact origins with no wildcard. Defaults include this Vite project's `http://localhost:3000` origin and the conventional Vite `http://localhost:5173` origin, plus their `127.0.0.1` forms. CORS does not change the backend's loopback-only binding in the documented local command.

For database layout, restart behavior, and repository bounds, see [DATABASE.md](../docs/DATABASE.md). For Docker deployment and SQLite backup/restore, see [DOCKER-GUIDE.md](../docs/DOCKER-GUIDE.md) and [DOCKER-GUIDE.md#backup-and-restore](../docs/DOCKER-GUIDE.md#backup-and-restore). The Compose deployment publishes backend port 8000 on loopback and mounts the persistent `network-ping-scanner-data` volume at `/data`.


---

## Verification status

The dated roadmap retains milestone evidence, including backend and frontend regression results and exact v0.1.0 GHCR runtime verification. Runtime coverage is Windows 11 with Docker Desktop/Linux containers on WSL2; native Linux and macOS are not verified. Source integration does not mean the whole application has been verified. The original 2026-12-18 scanner report is omitted because its in-memory-only and pre-inventory conclusions were superseded by later persisted implementation and runtime records.
