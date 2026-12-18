# Mock Data and Backend Integration Audit

**Audit date:** 2026-12-18  
**Scope:** Baseline source audit of the 12 routed frontend pages, shared code, FastAPI implementation, and local HTTP configuration. The Scan History and SQLite findings below are superseded by the Milestone 3 Phase 2 implementation update; other module findings remain the baseline audit.  
**Runtime caveat:** The local HTTP endpoints were reachable, but the browser automation bridge was unavailable, so rendered page content and browser-issued API calls could not be observed.

## Executive summary

The application has 12 routed pages in `frontend/src/App.tsx`. This baseline audit preceded durable scan history. Current status: Scanner remains **PARTIAL** for browser-rendered E2E verification (the scanner backend has been HTTP verified); Scan History is **PARTIAL** because it now calls the real SQLite-backed history/results API but has not been exercised in a browser session. Other module findings below remain unchanged.

The other pages are driven by fixture data, static chart series, client-side calculations, or local UI state. They have no page-level calls to FastAPI. Several controls do work locally (search, sorting, CRUD against browser state, acknowledge/resolve, report generation and exports), but those do not make their data backend-backed. The UI carries many sample labels and operational-looking metrics, and claims such as SQLite logs, continuous monitoring, alerts, and historical availability have no corresponding backend implementation.

FastAPI exposes health, bounded IPv4 ICMP scan operations, and a paginated history list backed by SQLite. Scan metadata/results persist; task handles remain in memory. The typed API client is used by `NetworkScannerPage.tsx` and `ScanHistoryPage.tsx`.

## Status key

- **REAL** — real backend integration and end-to-end behavior verified.
- **PARTIAL** — some real or locally functional behavior exists, but the module is incomplete or end-to-end behavior is not verified.
- **MOCK** — the displayed data is sample, hardcoded, generated, or derived from mock/local state; there is no module-level backend integration.
- **UI ONLY** — a page/interface exists without meaningful working behavior or data integration.
- **NOT IMPLEMENTED** — no routed page or working frontend/backend implementation was found.

These labels assess data provenance and integration. Client-side filtering or saving a demo record can work while the module remains MOCK or PARTIAL.

## Module-by-module audit

| Module | Status | UI, data source, and exact source | Backend support, integration, and end-to-end assessment | Missing for genuine functionality |
|---|---|---|---|---|
| **1. Dashboard** | **MOCK** | `DashboardPage` shows KPI cards, trend chart, active alerts, recent scans, and key devices. `TREND_SERIES` is a literal time series; totals/availability/latency are calculated from context fixture networks/devices and `scanHistory` (`DashboardPage.tsx`, `TREND_SERIES`, `DashboardPage`, especially `totalDiscovered`, `noResponseCount`, `avgLatency`, `activeAlerts`, `recentScans`, `keyDevices`). | No dashboard API exists and the page does not call `scannerApi`. The backend has no fleet summary, alert, or historical query. The connection indicator can be manually cycled in `Layout`/`SettingsPage`; it is not dashboard telemetry. No displayed KPI/chart was verified as live. | Backend read models for scans and observations, explicit time-window aggregations/coverage, and health status sourced from the health endpoint. |
| **2. Network Scanner** | **PARTIAL** | `NetworkScannerPage` has target, timeout, concurrency, progress, results, error/loading states, cancellation, filtering, and CSV export (`NetworkScannerPage`, `handleStartScan`, polling effect, `handleCancel`). It maps backend results directly; it does not import mock records. API types/client are in `api/client.ts` (`API_BASE_URL`, `request`, `scannerApi`). | Source calls `GET /api/health`, `POST /api/scans`, `GET /api/scans/{scan_id}`, `GET /api/scans/{scan_id}/results`, and `POST /api/scans/{scan_id}/cancel`. Local FastAPI health and CORS were verified by HTTP; browser execution and scan results were not observed. Therefore the source integration is present, but running-app scan E2E is unverified. Scan results are not added to the app's history context. | Verify one authorized scan through the browser and compare response values with the UI; add integration tests; decide how results feed inventory/history. No durable scan history exists. |
| **3. Devices** | **MOCK** | `DevicesPage` shows device KPIs, searchable/sortable/paginated inventory, status, latency, response-history matrix, sparkline, and details. The records originate in `INITIAL_DEVICES` and `NocProvider`'s immutable `devices` state (`mockData.ts`, `INITIAL_DEVICES`; `NocContext.tsx`, `NocProvider`; `DevicesPage`). | No device-list/detail API exists. The backend only returns results for a particular scan. “Ping in Scanner” calls `launchScanForTarget`, which navigates and pre-fills a target; the user still must start the scan. No current scan results update the device list. | Define a device/observation read model from actual results, define hostname provenance, and wire explicit scan results into it. MAC, recurring history, and inventory persistence are not available from the current backend. |
| **4. Networks** | **PARTIAL** | `NetworksPage` shows four seeded subnet profiles, capacity/discovery counts, search, and add/edit/delete form. `handleSubmit` updates context; `NocContext` creates local IDs and persists networks/settings/alerts/reports/history to browser `localStorage` (`NetworksPage`, `handleSubmit`; `NocContext`, `addOrUpdateNetwork`, storage effect; `mockData.ts`, `INITIAL_NETWORKS`). | No network-profile API exists. CRUD is local browser state only. “Scan subnet” routes to Scanner with a target; it does not update discovered counts or profile state after scanning. | Backend profile storage/CRUD and validation, plus a defined reconciliation from actual scan results to discovered counts. |
| **5. Topology** | **MOCK** | `TopologyPage` groups fixture `devices` by selected fixture subnet, selects a focused node, scales a schematic, and displays details. The connector SVG is fixed branch geometry, not inferred links (`TopologyPage`, `subnetDevices`, connector-lines SVG, active node). | No topology, link, VLAN, or device graph API exists. The backend's ICMP probe cannot establish physical topology. Scan buttons only route to Scanner with the subnet/IP. The view is a sample subnet grouping, not discovered topology. | If desired, build only an observed-address/subnet grouping from real scans; physical links/VLAN discovery would require a separate, explicit capability and evidence source. |
| **6. Live Monitor** | **MOCK** | `LiveMonitorPage` starts in an “active” preview state. An effect runs every 3.5 seconds and changes RTT using `Math.random`; initial devices/events are fixture data. Controls change local state and interval text (`LiveMonitorPage`, `handleStateChange`, interval effect, `rttSeries`, `monitoredDevices`; `NocContext`, `INITIAL_MONITORING_EVENTS`). | No monitor-session, scheduler, samples, or events API exists. Start/stop/reconnect do not make requests; “active” is a client timer, not a probe. The API supports only an explicitly created one-off scan. No live monitor behavior is real. | Implement bounded scheduling, session lifecycle, cancellation, sample retention and event delivery before connecting this page. |
| **7. Availability** | **MOCK** | `AvailabilityPage` displays hardcoded `RANGE_METRICS`, `AVAILABILITY_BARS`, and `INITIAL_AVAILABILITY_ROWS`. Time-range buttons select fixed metric sets; custom Apply only displays a toast (`AvailabilityPage`; `RANGE_METRICS`, `AVAILABILITY_BARS`; `mockData.ts`, `INITIAL_AVAILABILITY_ROWS`). | No historical samples or availability API exists. Backend stores only in-memory per-scan results and offers no time-series aggregation. The page's “SQLite logs” wording is not supported by source. | Retain timestamped observations, define availability/coverage rules and query windows, then calculate KPIs and chart/table values from actual records. |
| **8. Alerts** | **MOCK** | `AlertsPage` uses `INITIAL_ALERTS`; counts derive from those records. Search and tabs filter locally; selected detail is local. Acknowledge/resolve update context and are saved in localStorage, but no probe event created them (`AlertsPage`, `filteredAlerts`, alert counts; `NocContext`, `acknowledgeAlert`, `resolveAlert`; `mockData.ts`, `INITIAL_ALERTS`). Date input is stored but not used in filtering. | No alerts, event-rule, acknowledgement, or resolution endpoint exists. Backend outcomes are per-target probe results only; it does not generate threshold events. Local status changes work only against fixture data. | Define event rules and recovery semantics over real probe history, then implement alert read/update storage and wire the page. |
| **9. Scan History** | **PARTIAL** | `ScanHistoryPage` obtains records from `scannerApi.listScans`, derives summary values from returned data, filters by status/type/date and exports actual selected results from `scannerApi.getResults`. It contains loading/error/retry/empty states; rerun prefills the real Scanner workflow. | `GET /api/scans` uses SQLite-backed newest-first listing with bounded pagination/search/status. Existing result route returns persisted per-target outcomes. Direct HTTP and restart persistence were verified; rendered browser E2E remains unverified. | Browser verification remains; beyond history, persisted results do not yet feed Devices, Analytics, Availability, or Reports. |
| **10. Analytics** | **MOCK** | `AnalyticsPage` charts and range metrics come from literal `RANGE_DATA`; network distribution uses local `networks`; device count is derived from fixture/local discovered counts; displayed scan total is hardcoded per range plus a count of context history additions. Custom date inputs do not filter the fixed `custom` dataset (`AnalyticsPage`, `RANGE_DATA`, `activeData`, `effectiveDeviceCount`, `effectiveTotalScans`, `distributionRows`). | No analytics or history aggregation endpoint exists. The backend has neither monitoring history nor durable records. “SQLite logs”/trend figures are not backend outputs. | Build time-bucketed aggregations from retained observations, define date filters and coverage, and replace all fixed series/metrics with returned aggregates. |
| **11. Reports** | **PARTIAL** | `ReportsPage` lists `INITIAL_REPORTS`. `handleGenerate` derives an in-browser report from fixture/local `devices` and `networks`, saves it in context/localStorage, then exports local CSV/JSON with browser download utilities (`ReportsPage`, `handleGenerate`, `handleExportCsv`, `handleExportJson`; `mockData.ts`, `INITIAL_REPORTS`; `utils/export.ts`). `dateRange` is not used in report generation. | No report generation, saved-report, or export API exists. Local report generation/download works on demo/local records only, not backend scan data. | Generate report snapshots from retained real scan/monitoring records; implement or clearly scope report history and date-range semantics. |
| **12. Agents** | **NOT IMPLEMENTED** | No `AgentsPage`, agent component, or Agents route was found. `App.tsx` routes the 12 pages listed above. The repository's `AGENTS.md` is development guidance, not an application Agents module. | No agent-related API or backend capability exists. | Clarify whether “Agents” means an intended future UI module; specify scope before implementation. |
| **13. Settings** | **PARTIAL** | `SettingsPage` edits backend URL, scan defaults, PTR, monitor interval, threshold, and theme; save/reset operate in `NocContext` and localStorage. Theme works locally. Timeout/concurrency settings seed Scanner controls on mount. Connection Preview calls `cycleBackendStatus`, which changes a UI enum (`SettingsPage`, `handleSave`, `handleResetConfirm`; `NocContext`, `cycleBackendStatus`, storage effect). | Backend has no settings endpoint. `client.ts` uses build-time `VITE_API_BASE_URL`, so changing the Settings page's `backendUrl` does not change the actual API client URL. PTR, interval, and degraded threshold have no implementation in current backend; monitor does not use these saved values for real scans. Status cycling is not health checking. | Separate supported client preferences from backend settings, make URL/config provenance clear, connect health to an actual check, and only expose controls backed by implemented behavior. |

## Exact mock/demo data sources

The shared seed data is in `frontend/src/data/mockData.ts`:

- `INITIAL_DEVICES` (line 13): device identity, MAC, status, latency, times, and synthetic response/latency histories.
- `INITIAL_SCAN_RESULTS` (line 186): five sample scanner results. **Current Scanner page does not import or display this array**; it is legacy/mock data available to other prototype code.
- `INITIAL_NETWORKS` (line 229): four saved network examples and made-up discovered/capacity/last-scan values.
- `INITIAL_SCAN_HISTORY` (line 276): five example scans and sample hosts.
- `INITIAL_ALERTS` (line 370): five example alert events, including a note claiming an SQLite connection was verified; that claim is fixture copy, not backend evidence.
- `INITIAL_MONITORING_EVENTS` (line 438): three sample events.
- `INITIAL_AVAILABILITY_ROWS` (line 465): three historical availability rows.
- `INITIAL_REPORTS` (line 495): three sample report snapshots.
- `DEFAULT_SETTINGS` (line 546): local preferences; `backendUrl` here is not the API client's source of truth.

Additional fixed datasets are embedded in `DashboardPage.tsx` (`TREND_SERIES`), `AnalyticsPage.tsx` (`RANGE_DATA`), and `AvailabilityPage.tsx` (`RANGE_METRICS`, `AVAILABILITY_BARS`). `LiveMonitorPage.tsx` additionally generates RTT values using `Math.random()` every 3.5 seconds.

`NocContext.tsx` (`NocProvider`, `loadStoredState`, and its persistence effect) still seeds devices, networks, legacy scan history, alerts, monitoring events, reports, and settings. Scan History no longer reads that legacy history; Dashboard/Analytics prototype views may still use it. The browser `localStorage` copy remains prototype state, not authoritative scan history. Devices and initial monitoring events are not stored there.

`SampleDataBadge` in `frontend/src/components/StatusBadge.tsx` labels the Dashboard, Devices, Networks, Topology, Live Monitor, Availability, Alerts, Scan History, Analytics, Reports, and Settings pages as “Sample Preview Data.” The Scanner page is the sole page without that badge in current source.

## Shared frontend code and component audit

- `frontend/src/App.tsx` and `main.tsx` mount `NocProvider`, `Layout`, and the 12-page route switch; there is no Agents route.
- `frontend/src/context/NocContext.tsx` is the shared state layer. Its `useNoc` hook exposes fixture devices and browser-local networks/legacy history/alerts/reports/settings. `launchScanForTarget` only sets the target and navigates; it does not call the backend. `addScanRecord`, `acknowledgeAlert`, `resolveAlert`, `addReport`, and network CRUD update local state.
- `frontend/src/api/client.ts` is the only API module. `NetworkScannerPage` uses health/create/status/results/cancel. `ScanHistoryPage` uses the real history list and results endpoints. Other page components do not call the API module.
- `frontend/src/types/noc.ts` defines frontend sample/local record shapes. Those include hostname, MAC, histories, and report/availability fields not supplied by current backend contracts; they do not represent proof those values came from the backend.
- `frontend/src/components/Layout.tsx` derives global quick-search results from context `devices` and `networks`. The top-bar engine state control cycles a local status value. Neither action queries FastAPI.
- `frontend/src/components/StatusBadge.tsx` renders the sample badge and supplied status/severity text; badges do not probe or validate data. `MetricCard`, `ChartCard`, `DataTableContainer`, `Pagination`, `SearchInput`, `PageHeader`, `Tooltip`, `EmptyState`, `ErrorState`, `LoadingState`, `ConfirmationModal`, and `ToastContainer` are presentation or client interaction primitives; none fetches backend data.
- `frontend/src/utils/export.ts` creates browser downloads/CSV text from whatever rows a page supplies. It does not call a server export endpoint.
- Preview controls on Devices and Live Monitor select local UI states. Scanner and Scan History use API loading/error states instead of preview-state toggles.

## Confirmed FastAPI implementation

Only these routes are implemented in `backend/app/api/routes/` and mounted by `backend/app/main.py`:

| Endpoint | Implemented request/response contract | Source |
|---|---|---|
| `GET /api/health` | Returns `{status: "healthy", service: "network-ping-scanner-backend"}`. | `api/routes/health.py`, `HealthResponse` in `schemas/scan.py` |
| `POST /api/scans` | JSON `{target: string, timeout?: integer, concurrency?: integer}`. Target supports one IPv4, inclusive `start-end` IPv4 range, or IPv4 CIDR. Returns 202 `{scan_id, status, total_targets, start_time}`. Target expansion is capped (default 256). | `api/routes/scans.py`, `ScanCreateRequest`/`ScanCreatedResponse`, `scanner/target_parser.py`, `services/scan_service.py` |
| `GET /api/scans/{scan_id}` | Returns `{scan_id, target, status, total_targets, completed_targets, responding_targets, start_time, completion_time}`. Start/completion can be null. No separate no-response/error aggregate counts are returned. | `api/routes/scans.py`, `ScanStatusResponse` |
| `GET /api/scans/{scan_id}/results` | Returns `{scan_id, status, results}`; each result has `{ip_address, outcome, response_time_ms, timestamp, error}`. Outcomes are `response`, `no_response`, `error`; response time and error can be null. | `api/routes/scans.py`, `ScanResultsResponse`, `HostResultResponse` |
| `POST /api/scans/{scan_id}/cancel` | Requests cooperative cancellation and returns the current status response. | `api/routes/scans.py`, `ScanService.cancel` |
| `GET /api/scans` | Returns newest-first history with target/ID search, lifecycle status filter, and bounded pagination. | `api/routes/scans.py`, `ScanHistoryResponse`, `ScanRepository.list_history` |

Real scan capability is bounded IPv4 ICMP echo via the operating system `ping` executable, launched without a shell (`scanner/icmp.py`, `IcmpProbe`). Config defaults include timeout 1000 ms, maximum timeout 10000 ms, concurrency 32/default and 64/max, target expansion 256, and two active scans. The implementation accepts no IPv6, TCP/port probing, ARP/MAC discovery, PTR lookup, recurring monitoring, alerts, network profiles, device inventory, topology, availability analytics, reports, or settings API.

`ScanRepository` persists scan metadata and probe outcomes in SQLite and retains at most 100 records, evicting the oldest terminal record when full. Active task handles remain in memory. Startup marks queued/running/cancelling records failed with `interrupted_by_restart`, preserving recorded results. The default file is `backend/data/scanner.sqlite3`; `NETWORK_SCANNER_DATABASE_PATH` overrides it. Other modules have no persistent backend records.

## Frontend API configuration and local runtime checks

`frontend/src/api/client.ts` defines the only frontend HTTP transport. `API_BASE_URL` is `import.meta.env.VITE_API_BASE_URL` or defaults to `http://127.0.0.1:8000`; the `scannerApi` methods map the five Scanner calls above. `frontend/.env.example` contains the same URL. No `frontend/.env.local` or other local override file was present during this audit. A GET of the running Vite-transformed module at `http://localhost:3000/src/api/client.ts` returned the default expression, and `GET http://localhost:3000/` returned HTTP 200.

Read-only local backend checks on 2026-12-18:

- `GET http://127.0.0.1:8000/api/health` returned HTTP 200 with `{"status":"healthy","service":"network-ping-scanner-backend"}`.
- A GET with `Origin: http://localhost:3000` returned `Access-Control-Allow-Origin: http://localhost:3000`.
- An OPTIONS preflight for a POST with `Content-Type` from that origin returned HTTP 200. Runtime access therefore permits the configured Vite origin.

The browser access service returned “The browser access host is unavailable.” As a result, the rendered page, its displayed live values, browser network requests, and a real scan lifecycle could not be observed. The source wiring and local HTTP/CORS readiness are verified; the actual frontend-to-backend running-page exchange is **not verified**. No scan was started as part of this audit.

## Features with no backend implementation

- Device inventory/read model and device-history endpoints.
- Device inventory/read model, hostname/PTR, MAC/ARP, physical topology, and VLAN discovery.
- Network profile CRUD.
- Monitor sessions, scheduled/repeated probes, session stop/status, and event streaming.
- Alert rules/events, acknowledgement, and resolution endpoints.
- Availability, uptime, analytics, and date-range aggregates.
- Report generation/storage/export.
- Backend-owned settings/defaults endpoint.
- Any Agents module/API.

The blueprint and API mapping documents describe proposals or product direction; they are not evidence that any of these features exist in `backend/app/`.

## Recommended implementation order and dependencies

1. **Complete browser verification of Scanner and Scan History.** Compare rendered status/results/details/exports to actual API responses. Backend tests, a live loopback scan, cancellation, and restart persistence pass; visible browser E2E remains unverified.
2. **Build device observations and network profiles.** Derive an honest device view from persisted scan outcomes and implement profile CRUD if desired. Scanner results do not establish hostname/MAC/topology identity.
3. **Build actual observations and profiles.** Add a device/read model from scan outcomes and profile CRUD if desired. Then connect Devices and Networks. Scanner results should not be interpreted as verified hostname/MAC/topology identity.
4. **Implement monitoring and events as a separate backend capability.** A bounded scheduler, session API, retained timestamped samples, cancellation, and explicit threshold/recovery rules are prerequisites for Live Monitor and Alerts.
5. **Build dependent read models.** Availability and Analytics require retained samples, range queries, coverage definitions, and aggregate calculations. Dashboard depends on these real inventory/history/alert aggregates. Reports depend on whichever real scan/monitor records they summarize.
6. **Connect reports and exports** to retained backend records. Scan History already uses actual persisted scans and probe outcomes.
7. **Keep topology evidence-bounded.** A real subnet grouping may depend on discovered IPs/profiles; physical links or VLAN identity require a separately designed discovery method and must not be inferred from ICMP.
8. **Align Settings with supported controls.** Keep frontend build-time API origin distinct from backend settings; implement a setting only when the backend consumes it. Clarify whether an Agents module is intended before adding one.

## Verification record and limitations

- Source audit covered all routes in `frontend/src/App.tsx`, every page under `frontend/src/pages/`, shared components under `frontend/src/components/`, `NocContext`, types, API client, utilities, mock data, and the FastAPI implementation under `backend/app/`.
- Local HTTP checks: Vite root HTTP 200; Vite-served API module showed the default backend URL; FastAPI health HTTP 200; CORS GET and preflight allowed `http://localhost:3000`.
- Browser visual inspection and frontend-issued requests: **not verified** because the browser automation host was unavailable.
- No scan was started; no automated tests were run as part of this audit. Frontend package scripts contain `lint` and `build`, but no test script. Existing backend pytest files mock probe boundaries; Python availability/runtime test execution was not established here.
- This is a source and local endpoint audit, not a claim of a fully integrated or production-validated application.
