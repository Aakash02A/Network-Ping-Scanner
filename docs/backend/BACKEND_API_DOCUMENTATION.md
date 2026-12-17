# Backend API Contract — Network Ping Scanner

**Status:** Proposed REST contract mapped to the existing frontend; no API is implemented or integrated yet.  
**Runtime:** Python + FastAPI + Pydantic on the user's machine.  
**Database:** MongoDB. See `DATABASE_SCHEMA.md`.  
**Base path:** `/api`; local default is planned as `http://127.0.0.1:8000/api` to match the frontend's current setting. Exact ports/config remain subject to implementation.

## Contract conventions

- JSON requests/responses, UTF-8; exports use appropriate download content types.
- Success envelope: `{ "success": true, "data": ... }` (list endpoints may include `items`, `summary`, and `pagination` inside data).
- Error envelope: `{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "...", "details": [] } }`.
- Use HTTP semantics: `200` read/update/action, `201` resource created, `202` asynchronous scan accepted, `400` invalid input, `404` missing resource, `409` invalid state/conflict, `413` oversized payload/target where appropriate, `503` dependency unavailable.
- Pydantic models validate wire shape and service logic enforces target/resource policy. IDs are strings; timestamps serialize as UTC ISO-8601. Lists/results are bounded and paginated.
- FastAPI-generated OpenAPI is authoritative after implementation. `openapi.yaml` remains a reviewable draft.
- There is no login UI or current multi-user requirement. Do not implement auth routes/JWT/RBAC by default. Local origin/host security remains required and is not authentication.

## Endpoint inventory

This inventory preserves the existing UI needs. It is staged: each endpoint becomes supported only when its slice is implemented and connected. Verify mappings against the frontend source; this document does not imply current integration.

### System and dashboard

- `GET /api/health`: API, MongoDB, scanner readiness/status without exposing connection secrets.
- `GET /api/search?q=...&deviceLimit=...&networkLimit=...`: bounded quick search.
- `GET /api/dashboard/summary`: observed-data KPIs, active alerts, recent scans/devices.
- `GET /api/dashboard/trends?range=...&metric=...`: time-bucket series derived from recorded observations.

### Scans and history

- `POST /api/scans` -> `202` and `scanId`; body contains target, target type/mode, bounded timeout/concurrency and optional PTR lookup.
- `GET /api/scans`: paged/filterable history by query/status/type/date.
- `GET /api/scans/{scanId}`: lifecycle/progress and bounded/paged results; document cursor/page semantics.
- `POST /api/scans/{scanId}/pause`, `/resume`, `/cancel`: only if retained after validating which controls the UI truly requires.
- `GET /api/scans/{scanId}/export?format=csv|json`: bounded safe export.

Lifecycle status is separate from host outcomes. Host outcome vocabulary: `RESPONDING`, `NO_RESPONSE`, `PROBE_ERROR`, `INVALID_TARGET`. No-response does not mean offline. Final lifecycle/error fields must be normalized with frontend types before integration.

### Devices and networks

- `GET /api/devices`: paginated/filterable/sortable inventory; `GET /api/devices/{ip}` detail; optional `POST /api/devices/{ip}/ping` only if used instead of creating a single-IP scan.
- `GET /api/networks?q=...`, `POST /api/networks`, `PUT /api/networks/{id}`, `DELETE /api/networks/{id}` for managed subnet profiles.
- `GET /api/topology?subnet=...`: only evidence-supported network/host grouping; no fabricated links.

### Monitoring, derived data, alerts

- `GET /api/monitor/status`, `POST /api/monitor/start`, `POST /api/monitor/stop`, `GET /api/monitor/events?limit=...`.
- `GET /api/availability/summary` and `/devices` with bounded date/range filters.
- `GET /api/alerts`, `GET /api/alerts/{id}`, `PATCH /api/alerts/{id}/acknowledge`, `PATCH /api/alerts/{id}/resolve`.
- `GET /api/analytics?range=...&startDate=...&endDate=...`.

These endpoints depend on an implemented monitor scheduler, stored probe samples, documented retention, and derived metric semantics. Missing samples must be distinguishable from failed probes.

### Reports and settings

- `GET /api/reports`, `POST /api/reports`, `GET /api/reports/{id}`, `GET /api/reports/{id}/export?format=csv|json`.
- `GET /api/settings`, `PUT /api/settings` for non-secret scan/monitor defaults.

The current prototype's `POST /api/settings/reset` describes restoring seeded sample data. It must not erase real user observations; omit or redesign this control before implementation.

## Scan request and polling behavior

Starting a scan validates and normalizes targets before any probe runs. Enforce configured maximum host count, concurrency, timeout, simultaneous scan count, and request limits. Return `202` with a stable scan ID and target count. Polling reports monotonic progress counters and partial results with bounded pages. Cancellation persists an honest terminal state. On backend restart, report interrupted scans as interrupted/failed according to an explicit policy; do not leave false `Running` state.

## Security and operation

Bind to loopback by default. Configure exact allowed frontend origins; validate Host/Origin and supported CORS/PNA preflights; use safe methods/content types and protections against CSRF, DNS rebinding and host-header abuse. Do not embed shared secrets in Vercel assets. A Vercel HTTPS page may not be able to reach localhost uniformly; test the supported browser path. MongoDB URI is backend-only configuration and must never appear in API output or logs.

## UI coverage

The frontend comprises Dashboard, Network Scanner, Devices, Networks, Topology, Live Monitor, Availability, Alerts, Scan History, Analytics, Reports, and Settings plus a global shell. Per-action mapping and known sample-data sources are in `FRONTEND_API_MAPPING.md`. All current calls remain proposals until a typed frontend client is added.
