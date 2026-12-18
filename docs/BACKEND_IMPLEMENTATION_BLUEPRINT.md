# Backend Implementation Blueprint

**Status:** This document remains the architectural blueprint for future milestones. Its Milestone 1 subset (in-memory IPv4 target validation, async ICMP scan jobs, health/status/results/cancel API) is now implemented in `backend/app/`; see [backend README](../backend/README.md). Monitoring, persistence, broader page APIs, and frontend integration remain proposals. The original scanner source is permanently unavailable; the new engine does not assume old behavior. See [Frontend Page and Integration Audit](FRONTEND_API_MAPPING.md) for the per-page UI and networking operation inventory.

## Product and scope decisions

- The frontend is a prototype: 12 routes are present despite the stated 11-page milestone. The UI's mock records and simulated state are not evidence of working scans or monitoring.
- Expected supported operation is a local application for networks the user owns or has permission to inspect. No mandatory account/auth service is required by product direction.
- Initial engine scope should be bounded IPv4 ICMP echo for one host, explicit start/end range, or CIDR, subject to target expansion cap. Define IPv6, TCP checks, ARP/MAC discovery, and automated recurring scans as separate decisions; do not claim support without implementation and OS validation.
- Backend is the sole authority for target parsing, allowed bounds, scheduling, probe outcomes, timestamps, alert rules, and any retained records. The UI controls are hints only.

## Modular Python architecture (proposed)

Milestone 1 uses FastAPI at the HTTP boundary. Keep domain, scanner, orchestration, and repository modules independent from FastAPI so later changes do not couple probe logic to the web framework.

```text
HTTP API / serialization
  ├── health and settings routes
  ├── scan routes ── ScanService ── bounded JobManager
  │                                └── ProbeScheduler ── ICMP probe adapter
  ├── monitor routes ─ MonitorService ── bounded recurring scheduler
  ├── query routes ─── Device/Analytics/Alert/Report services
  └── network profile routes
          ↓
Domain models and validators (targets, limits, result, state transitions)
          ↓
Repository interfaces (optional persistence) ── SQLite implementation if approved
```

Suggested modules and responsibilities:

1. **`domain/targets`**: parse IPv4 address/range/CIDR using standard IP address utilities; canonicalize, enumerate count before probing, cap expansion, apply explicit network/broadcast inclusion policy, reject malformed/unsupported input.
2. **`domain/models`**: typed request/result/job/monitor/event/error contracts, UTC timestamps, enums, state-transition validation.
3. **`engine/probes`**: single-target probe adapter and platform abstraction. Return structured result; avoid shell interpolation. If using a subprocess, pass an argument vector, enforce OS-level deadline and terminate child on cancellation. If using raw sockets/library, document permissions and validate behavior per OS.
4. **`services/scans`**: create job, schedule bounded targets, aggregate progress, retain results, propagate cooperative cancellation, derive final status.
5. **`services/monitoring`**: one active session initially; fixed-delay/fixed-rate policy explicitly chosen; avoid overlapping ticks; cap targets; stop on request/shutdown; persist observations if history is enabled.
6. **`services/events`**: threshold/reachability transitions to alert/event records with deduplication, recovery logic, and acknowledged/resolved lifecycle. Never create “offline” truth from a timeout.
7. **`api`**: thin HTTP layer; schemas, validation errors, job/status/result endpoints, pagination, response serialization. Do not run a whole subnet scan in the request thread.
8. **`repositories`**: protocol/interface plus in-memory phase-1 option. Add SQLite only after retention and restart needs are confirmed. Keep probe engine independent of database/framework.
9. **`settings`**: validated bounded defaults. Bind service to loopback in a direct local deployment unless the chosen frontend/backend topology requires internal container access; do not expose a privileged scanner API on all interfaces by default.

## Probe and result semantics

Use explicit result fields, not a single ambiguous online flag:

```json
{
  "ip": "192.168.1.10",
  "outcome": "response",
  "latency_ms": 3.12,
  "checked_at": "2026-12-18T10:20:30.123Z",
  "hostname": null,
  "hostname_source": null,
  "error_code": null
}
```

`outcome` is `response`, `no_response`, or `error`. `no_response` means the configured probe received no reply before its deadline. `error` means the probe could not be performed or reported a local/engine failure; use a bounded code such as `permission_denied`, `probe_unavailable`, `cancelled`, or `platform_unsupported`. For non-response/error, latency is null. Hostname is optional and sourced from bounded PTR lookup only; distinguish reverse-DNS failure from probe result. Do not fabricate hostname, MAC, link, vendor or device identity. MAC is excluded from phase 1 unless a separately justified local L2 implementation records method/provenance.

Scan job status: `queued`, `running`, `completed`, `partial`, `failed`, `cancelling`, `cancelled`. Define `partial` as some targets completed but the run was cancelled/interrupted or some probe errors occurred; refine exact rule before implementation. Track total/completed/responding/no_response/error counts and timestamps. Progress is completed targets / total, not a timer estimate.

## API proposal (not implemented)

All routes under `/api`. JSON timestamps are UTC ISO 8601. IDs are opaque strings. Error envelope: `{ "error": { "code": "invalid_target", "message": "Target must be a valid IPv4 CIDR.", "details": {} } }`. List operations are bounded and stable-sorted. Choose API versioning before release. HTTP status suggestions: 202 accepted job, 200 reads/actions, 201 created profile, 204 deleted/stopped, 400 malformed values, 404 unknown ID, 409 invalid state/conflicting active session, 413 expanded target/result bound exceeded, 422 semantically unsupported target, 429 rate/queue cap, 503 engine unavailable.

### Health and settings

`GET /api/health` returns `{ "status": "ok", "engine": { "ready": true, "capabilities": ["icmp_ipv4"] }, "version": "..." }`. It should not claim database health unless a database exists. Keep health responses local and minimal.

`GET /api/settings` returns:

```json
{
  "scan_defaults": { "timeout_ms": 1000, "concurrency": 32, "ptr_lookup": false },
  "monitor_defaults": { "interval_sec": 15, "degraded_threshold_ms": 35 }
}
```

`PUT /api/settings` accepts that schema with strict ranges. Backend URL, theme, and sidebar are frontend connection/preferences unless integration proves otherwise. Do not implement a reset endpoint for real data.

### Scans

`POST /api/scans` request:

```json
{
  "target": { "kind": "cidr", "value": "192.168.1.0/24" },
  "timeout_ms": 1000,
  "concurrency": 32,
  "ptr_lookup": false
}
```

`kind`: `ipv4`, `range`, or `cidr`; range value format is `start-end` (whitespace accepted only if explicitly normalized). Response `202`:

```json
{ "id": "scan_opaque", "status": "queued", "target_count": 254, "created_at": "..." }
```

- `GET /api/scans/{scan_id}`: job lifecycle, canonical target, total/completed/responding/no_response/error counts, timestamps, duration, and bounded error summary.
- `GET /api/scans/{scan_id}/results?limit=100&cursor=...&outcome=response`: `{ "items": [ProbeResult], "next_cursor": null }`; enforce page/size caps.
- `POST /api/scans/{scan_id}/cancel`: cooperative cancellation. Return current state; repeated cancellation is idempotent. Initial API omits pause/resume until scheduler semantics justify it.
- `GET /api/scans?start=&end=&status=&limit=&cursor=`: history only when retention is enabled.
- `GET /api/scans/{scan_id}/export?format=csv|json`: optional convenience; export only that scan's results, bounded. CSV neutralizes spreadsheet formula cells.

Do not support user-supplied shell arguments or executable paths. Request values become validated IP objects, never command fragments.

### Network profiles and observed devices

- `GET /api/networks?limit=&cursor=`, `POST /api/networks` request `{ "name": "Office", "cidr": "192.168.1.0/24" }`, `GET/PUT/DELETE /api/networks/{network_id}`. Validate uniqueness if desired; derive network address/capacity/range server side. A profile is user configuration, not discovery evidence. Delete only profile, not scan history.
- `GET /api/devices?q=&status=&network_id=&limit=&cursor=` and `GET /api/devices/{ip}` are a read model over actual retained observations. Fields include IP, last outcome, last checked, nullable latest RTT, optional PTR and its source. Device “status” should be last probe outcome; a timeout is not offline proof. Historical 12-probe matrix requires query over stored samples.
- `GET /api/search?q=&limit=` is optional; for the current small local app, client-side filtering over already-loaded bounded profiles/devices can avoid another endpoint.
- A device-specific ping is simply `POST /api/scans` with an `ipv4` target; no duplicate probe endpoint is needed.

### Monitoring and events

`POST /api/monitor-sessions` request:

```json
{
  "targets": { "kind": "network_profile", "id": "net_opaque" },
  "interval_sec": 15,
  "timeout_ms": 1000,
  "concurrency": 16,
  "degraded_threshold_ms": 35
}
```

Target selector may instead use an explicit CIDR or a bounded set of IPs; do not trust a client-supplied arbitrary host count. Response `202`: `{ "id": "monitor_opaque", "status": "running", "target_count": 12, "started_at": "..." }`.

- `GET /api/monitor-sessions/current` returns active state, configuration, last/next tick, latest counts and last error; return `{ "session": null }` when none.
- `DELETE /api/monitor-sessions/current` requests stop; define whether active probes drain or cancel. One session initially; reject a second with 409.
- `GET /api/monitor-events?start=&end=&limit=&cursor=` returns actual generated events only.
- Delivery: start with bounded polling unless measured event latency demands SSE. SSE should send IDs for resume, heartbeats, bounded queues and reconnect behavior. A WebSocket is unnecessary for read-only event delivery unless bidirectional control is needed.

Monitoring service must not overlap ticks. If a tick takes longer than interval, choose skip-next or fixed-delay after completion and report actual schedule. Bound target count, interval minimum, per-probe timeout, concurrency and total outstanding work. On shutdown, stop scheduler and mark interrupted session state accurately.

Alert events are a derived domain feature, not direct probe output. Define configurable rules such as N consecutive no-response outcomes and RTT threshold with recovery/hysteresis. Deduplicate one active alert per rule/device, record trigger evidence, and distinguish `open`, `acknowledged`, `resolved`; acknowledgement does not stop monitoring. Store UTC event time, threshold/config snapshot and related observation IDs. UI date filters should use server-side timestamp ranges after current filter bug is addressed.

### Derived pages and report operations

- `GET /api/dashboard/summary`; `GET /api/dashboard/trends?start=&end=&metric=&bucket=`.
- `GET /api/availability/summary?start=&end=&network_id=`; `GET /api/availability/devices?...`.
- `GET /api/analytics?start=&end=&bucket=&network_id=`.
- `GET /api/alerts?status=&severity=&q=&start=&end=&limit=&cursor=`, `GET /api/alerts/{alert_id}`, `PATCH /api/alerts/{alert_id}` request `{ "status": "acknowledged" }` or `{ "status": "resolved" }`.
- `POST /api/reports` request `{ "kind": "discovery|availability|inventory", "network_id": null, "start": "...", "end": "...", "include_details": true }`; response `{ "id", "status": "ready", "generated_at": "...", "summary": {}, "row_count": 0 }`.
- `GET /api/reports?limit=&cursor=`, `GET /api/reports/{report_id}`, `GET /api/reports/{report_id}/export?format=csv|json`.

Availability/analytics responses must include `sample_count`, `expected_count` or coverage, and collector gaps so sparse records are not presented as a contractual SLA. Define denominator and time-bucket timezone. Reports may be generated on demand; persist a report snapshot only if users need report history/reproducibility.

### Persistence decision: required for full page behavior, optional for first probe milestone

**Conclusion:** A database is not required to build the probe engine or initial scan endpoint. It is required (or an equivalent durable local store is required) if the existing scan-history, availability, analytics, alert/event history, device history, network-profile and report-history screens are expected to work across reloads and backend restarts. In-memory storage would make those pages session-only and lose data on restart; browser `localStorage` does not solve backend truth or multi-page aggregation reliably.

Recommended path: implement initial scanner/health locally with bounded in-memory job state, while deciding retention early. For the full audited UI, use a single local SQLite file once restart durability is accepted; no database server or MongoDB. Keep tables minimal and records bounded:

- `network_profiles`: name, normalized CIDR, created/updated timestamps.
- `scan_jobs`: target/config snapshot, lifecycle, counters/timestamps/error summary.
- `probe_results`: scan ID, IP, outcome, latency, check time, optional PTR/source, error code.
- `monitor_sessions` and `probe_samples`: bounded interval outcomes for availability/analytics.
- `alerts`: rule, triggering evidence, status and lifecycle timestamps.
- `reports`: optional immutable generated summary/snapshot metadata.
- settings can remain a small config file or a single SQLite row; theme/sidebar remain browser preferences.

Choose retention, maximum records/disk, deletion/export, backup/restore and interrupted-scan recovery before enabling continuous monitoring. Index by time, scan/session ID, and IP as access patterns require. Add bounded purge/retention only after policy is explicit. No MongoDB is justified. If the product declines persistence, mark history and time-window pages as limited to current process/session and don't imply durable history.

## Security and safety requirements

- Display/communicate authorized-use scope; accept only explicit user targets. Do not implement broad auto-discovery of arbitrary interfaces or public address ranges by default.
- Parse and canonicalize targets with IP libraries; cap expanded hosts before queuing; reject multicast, unspecified, loopback, link-local or other special scopes unless a deliberate product decision allows them. This is a policy to decide and document, not a universal networking prohibition.
- Enforce server-side maxima for target count, timeout, concurrency, monitor count/interval, job queue, request size, result page size, time-range width and export size. Apply a global semaphore plus per-job bound to prevent aggregate overload.
- Do not invoke shell via interpolated request input. If system ping is selected, use fixed executable/argument arrays, controlled environment, timeout and process termination. Validate output parsers by OS/locale or avoid parsing human output.
- Minimize privilege; avoid `NET_RAW` unless raw ICMP is selected and required. A subprocess ping may vary by OS and flags. Do not promise parity until Windows, macOS and Linux are tested separately.
- `NO_RESPONSE` is not “offline”; don't expose false certainty. Record probe method and errors separately from target response.
- Local-only app: bind to loopback by default where architecture permits. Protect against cross-site request forgery and DNS rebinding if browser-origin requests can trigger privileged local scans; validate `Host`/`Origin`, use same-origin frontend proxy where appropriate, restrict CORS, and avoid unauthenticated exposure to the LAN. Product has no mandatory auth, but local network exposure must be an explicit deployment decision.
- Bound DNS/PTR work and resolver time; do not let slow name resolution block probe workers.
- Escape text in UI; validate CSV against spreadsheet formula injection; avoid logging sensitive network inventory unnecessarily.

## Concurrency, cancellation, failure, and OS limits

- Pick a probe adapter after prototyping OS behavior. `asyncio` is appropriate for many subprocess/socket waits but not automatically a substitute for ICMP permissions. `ThreadPoolExecutor` can wrap blocking libraries, with bounded worker count. Avoid unbounded `gather`/task creation.
- Bound globally: maximum concurrent scan jobs, probes per job, targets per job, monitor targets, queue depth, DNS workers, result retention, per-target deadline. Initial conservative values need load testing and UI bounds alignment.
- Cancellation is cooperative: stop scheduling new targets, signal in-flight tasks/processes, await bounded cleanup, report completed versus skipped targets. Define cancellation state and idempotent repeated requests. Force-kill timed-out child processes. Pause is excluded until there is a real scheduler queue to pause.
- Distinguish per-host timeout/no-response, local permission/route failure, malformed request, engine crash and API unavailability. One failed target should not necessarily fail the whole sweep; define aggregation and partial status.
- A single-process in-memory job manager is simplest but loses jobs on process crash/restart and cannot safely scale to multiple API workers without shared coordination. Use one worker/process initially or add an explicit shared job/persistence mechanism before scaling.
- Linux host networking can expose host network namespace; raw sockets may need `NET_RAW`; ARP needs additional privileges/configuration. Windows/macOS Docker Desktop runs Linux containers in a VM and limits access to physical interfaces/Layer 2; ARP behavior can differ. Validate ICMP and any TCP checks independently per OS. Do not promise identical results or physical LAN reachability through container networking.
- Use monotonic clocks for elapsed durations/scheduling and UTC wall-clock timestamps for records. Handle wall-clock changes, DNS delays and clock resolution in metrics.

## Recommended implementation sequence

1. Agree supported probe types/OS matrix and safety limits: IPv4 only initially, maximum target expansion, timeout/concurrency/job caps, special-address policy, network/broadcast handling, PTR policy.
2. Build domain target parser and pure typed probe/result contracts; prototype probe adapter separately on Windows, macOS and Linux and document privilege/route failures.
3. Implement health and one-target API, then bounded async scan creation/status/results/cancel. Keep an in-memory job store for this first vertical slice.
4. Integrate Scanner page; replace timer/mock result state with real states and ensure no-response/error meanings are accurate.
5. Add saved network profiles and observed-device read model; then integrate Networks, Devices, Topology's subnet-only grouping, Dashboard.
6. Decide retention immediately before continuous monitoring. If full UI history is required, add SQLite and retention policy before monitor events/samples.
7. Implement one monitor session, event/alert rules, availability aggregation; integrate Live Monitor, Alerts, Availability.
8. Add analytics/dashboard aggregation, report generation/exports, Scan History; wire Settings and health; remove fake data labels and simulated controls incrementally.
9. Validate resource bounds, cancellation, restart behavior, data retention/export, local API exposure, and platform matrix. Docker/deployment is a later separate phase.

## Decisions still required before implementation

1. Which 11 pages were intended, given 12 routed components? Current audit includes all 12.
2. Initial probe mechanism: OS `ping` subprocess or raw-socket/library ICMP; supported Windows/macOS/Linux execution modes.
3. IPv4-only or IPv6; allowed address scopes; network/broadcast address handling; maximum target count.
4. Whether TCP connectivity checks are in scope; frontend currently promises ICMP only.
5. PTR lookup default, DNS timeout, and whether it runs in scan or is optional enrichment.
6. Target cap, per-probe timeout, concurrency, scan job/queue limit, monitor minimum interval/target cap.
7. Monitoring fixed-delay vs fixed-rate behavior and what happens on slow tick/restart.
8. Whether a single active monitor is acceptable; persistence/session recovery and shutdown semantics.
9. Availability formula/coverage, degraded thresholds, alert N-consecutive/recovery rules, deduplication and timezone.
10. Data retention/disk cap, backup/restore, deletion, export, and whether reports are snapshots.
11. Browser/backend origin and local exposure policy. A configurable URL is likely unnecessary if same-origin routing is chosen.
12. Whether MAC discovery is a product requirement; if yes, platform-specific L2 method and provenance must be designed separately.
