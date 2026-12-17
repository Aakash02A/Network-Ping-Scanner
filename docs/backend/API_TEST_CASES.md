# API Test Cases — FastAPI + MongoDB

**Status:** Proposed test requirements, not executed. Use pytest with FastAPI TestClient/async client and deterministic probe fakes. MongoDB persistence can use an isolated test database or repository fakes. No authentication endpoints are required by the current product UI.

## System and API conventions

- Health distinguishes API process, MongoDB connectivity, and scanner readiness; DB-down returns a stable unavailable error without leaking URI/secrets.
- Validate common success/error envelopes, HTTP statuses, UTC dates, payload limits, pagination bounds, Host/Origin rejection, and exact-origin behavior.
- Quick search is bounded, merges device/network matches, and rejects empty/oversized query according to the documented contract.

## Scanning and history

- Accept valid single IPv4, bounded CIDR and inclusive range; reject malformed, IPv6, reversed range, and over-limit targets before probe invocation.
- `POST /api/scans` returns `202`, stable ID and accurate target count.
- Probe fake verifies `RESPONDING`, `NO_RESPONSE`, `PROBE_ERROR`; validation yields `INVALID_TARGET` where represented.
- Enforce timeout, maximum concurrency, simultaneous scans, cancellation and bounded result delivery.
- Pause/resume behavior only if retained; reject invalid state transitions.
- Poll scan state and paginated results; verify numeric IPv4 sorting and filters.
- Restart during active scan follows documented interrupted-state policy.
- CSV/JSON exports use safe encoding and CSV formula-injection protection.
- History filters by status/type/date and returns summary/pagination consistent with returned data.

## Devices and networks

- Device list filters/search/sort/page correctly; detail returns 404 for missing address.
- A scan updates observed device state without inventing hostname/MAC or treating timeout as offline proof.
- Network profile create/update/delete validates CIDR and uniqueness. Deleting a profile does not delete scan history or observed devices.
- Topology only contains supported observed grouping and no fabricated relationships.

## Monitoring and derived metrics

- Monitor start validates target selection and interval, prevents overlapping runs, and stop/cancel is safe.
- Samples are stored separately and queried by bounded time windows; retention behavior is explicit.
- Missing time buckets are marked missing and excluded from failed-check denominator; failed probes count only where an actual check occurred.
- Alert transitions create/acknowledge/resolve valid states without duplicate transition storms.
- Availability and analytics derive from stored samples and clearly handle insufficient data.

## Reports and settings

- Report generation validates date range and target network; details are bounded; export content type/filename and CSV safety are verified.
- Settings validate scan/monitor defaults and persist without exposing credentials.
- Any reset operation must not delete real user observations; test explicit confirmation and preservation if such a feature is retained.

## Security and integration

- Reject untrusted Origin/Host and unsupported preflight; verify configured origins including PNA behavior for supported browsers.
- No broad credentials are present in frontend assets or API responses.
- Test request body size, rate/resource limits, and safe methods for state-changing endpoints.
- Integration tests verify the agreed OpenAPI contract and frontend request/response DTOs after implementation.

Exact numeric limits, supported OS/browser versions, MongoDB deployment mode and retention period remain unresolved and must be fixed before corresponding assertions become acceptance criteria.
