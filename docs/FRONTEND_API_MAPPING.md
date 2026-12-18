# Frontend Page and Integration Audit

**Status:** Scanner and Scan History integrations are implemented in source using the typed API client. Other routes remain sample/mock driven. Audit covers all 12 page components routed in `frontend/src/App.tsx`; project notes' 11-page milestone does not reconcile with source.

## Current frontend state

The application is a React + Vite UI. `NocContext.tsx` seeds devices, networks, alerts, monitoring events, reports and settings from `mockData.ts`; some mock entities/settings persist in browser `localStorage`. The Scanner page uses a typed HTTP client and real backend results; it no longer displays sample scan results or simulated progress. Other interactions remain local/sample-driven, and live-monitor latency uses random values.

SQLite persists scan metadata and per-target outcomes; `ScanHistoryPage` reads `/api/scans` and `/api/scans/{scan_id}/results`. Backend health is checked by the Scanner page. Active task handles remain in memory; interrupted jobs are marked failed on restart. Real monitoring and inferred topology remain unimplemented. Alerts date filtering remains unimplemented; Scan History date filtering works on returned records.

## Page audit and actual networking work needed

“Networking work” here means probes against user-selected network targets. Most pages need backend data derived from prior probes, but must not themselves initiate new traffic on page load.

| Page | UI only / interactions | Actual probe or backend work needed | Data/API requirement |
|---|---|---|---|
| Dashboard (Operations Overview) | KPIs, trend controls/hover, navigation, preview backend status, alert acknowledge button | **No new probe on page load.** Read current/recent scan and monitor observations. Acknowledge is a local data operation, not network probing. | Summary and time-series queries; bounded recent scans/devices/alerts; health check. |
| Network Scanner (ICMP Discovery) | Target/timeout/concurrency inputs; progress/results/filter/sort; cancel; CSV export | **Implemented:** explicit bounded ICMP scan for IPv4, inclusive range, or CIDR; backend validates targets. Results show Responding, No ICMP response, or Probe error; no-response is not proof of offline status. | `GET /api/health`, `POST /api/scans`, `GET /api/scans/{scan_id}`, `GET /api/scans/{scan_id}/results`, and `POST /api/scans/{scan_id}/cancel`. Polls every 1.5 seconds while active and stops at terminal status. |
| Device Inventory | KPI/table, search/status filter/IP sort/page selection, mock 12-probe history and RTT sparkline, inspect/navigation | **No probe merely by viewing inventory.** Selected “ping in scanner” launches an explicit one-host scan. The 12-probe matrix/history requires actual retained probe samples. | Observed-device list/detail, optional sample history; reuse scan creation for explicit one-host action. |
| Managed Subnets & VLANs | Profile CRUD form/search/confirm; capacity display; row scan button | **No automatic probe on CRUD or page load.** Scan button explicitly starts a CIDR scan. Validate CIDR; profile save itself does not imply discovery. | Network profile CRUD; start scan using same scan API. Derived capacity/network address should be computed server side. |
| Logical Subnet Topology | Mock node graph, subnet select, focus node, zoom/reset, inspect, scan subnet/host buttons | **No topology protocol is implemented.** ICMP scan can identify responses only; it cannot discover physical links/VLANs. Scan buttons start explicit scan jobs. Render only a subnet grouping view from observed addresses; do not invent edges. | Read networks and latest observed devices grouped by subnet; reuse scan API for explicit probes. Zoom/focus are browser-only. |
| Continuous Live Monitor | Target-group/interval controls, random waveform, KPIs/table/event stream, preview states, start/stop/reconnect | **Repeated scheduled probes** for explicitly selected bounded targets while active. Each tick emits outcomes; threshold rules may derive events/alerts. Stopping cancels future ticks and drains/cancels active probes. Reconnect/inspect UI is not a probe unless user starts monitor. | Start/status/stop monitor session; recent samples/events; bounded delivery by polling or SSE. One active session initially. |
| Availability & Uptime History | Range buttons/custom dates/apply, KPI charts/hover and table | **No additional probe.** Aggregates only past monitor/scan observations; do not retroactively probe to fill data. | Summary/device aggregates with coverage and sample counts for selected time window. Requires retained timestamped results. |
| Alerts & Threshold Events | Severity/status tabs, search/date, select, acknowledge/resolve | **No new probe.** Alerts are derived from monitoring/scan outcomes and explicit threshold policy. Acknowledge/resolve update local alert lifecycle only. | List/detail and status mutation; event rule engine consumes probe outcomes. |
| Scan History Archive | Search/status/type/date, selection, rerun, CSV/JSON download | Reads persisted API history and probe results; search/status/pagination are backend queries and type/date filters apply to returned real records. Exports selected scan record/results. Rerun explicitly prefills the Scanner for a new scan. | `GET /api/scans` plus existing scan results API; rerun uses existing Scanner create workflow. |
| Network Analytics | Range/custom date controls, 4 charts, hover, navigate | **No new probe.** Aggregate retained scan/monitor samples and network profile data. | Bounded time-bucket analytics query; coverage and sample counts. |
| Report Management | Type/network/date/include-details form, generate, select, preview, browser export | **No probe unless report definition explicitly requests a new scan (not currently indicated).** Generate a snapshot/export from already recorded data. | Generate/list/detail/export report; can be on-demand, with saved report metadata only if report history is desired. |
| System Settings | Backend URL, timeout/concurrency/PTR/interval/threshold inputs; save, fake health cycle, theme and reset | **No network probe from saving settings.** “Connection preview” should become a real API health/readiness read, not a scan. Theme is local UI preference. | Read/update validated backend-owned settings and health. Do not provide a destructive sample reset against actual data. |

## Cross-cutting frontend-only elements

Route navigation, responsive sidebar/drawer, theme, zoom, chart hover, selection, sorting, filtering over loaded bounded rows, modal/toast/loading/empty/error presentation, and browser download mechanics are frontend responsibilities. Shared `Layout` global search currently filters mock devices/networks; it may remain client-side for loaded rows or use a bounded search endpoint. Shared UI components (`DataTable`, `Pagination`, `MetricCard`, `ChartCard`, `PageHeader`, `SearchInput`, state components, badges) do not imply backend endpoints.

## Mismatches and integration gaps

- Source has 12 routes, not 11; no page is identified as excluded from the reported milestone.
- Scanner page is connected to the new API; other pages remain mock/UI-only. The original scanner source is permanently unavailable; the new engine must not assume its interface or capabilities.
- UI expects MAC, hostnames, per-host response history, topology, availability, alerts and saved reports. ICMP alone cannot supply MAC or physical topology; PTR can supply a name only when lookup succeeds and should be marked as a reverse lookup. Historical UI requires actual retained samples.
- A timeout is `no_response`, not proof a host is offline. “Degraded”, availability and SLA require explicit rules, coverage, and time-window semantics.
- Frontend input limits are not server security limits; enforce target/concurrency/timeout/rate/queue bounds server-side.
- Browser localStorage currently stores prototype data. It is not a durable or authoritative device/scan store.
- Date filter controls exist on alerts/history but current filtering ignores them; align behavior when integrating.
- Backend URL is editable, but no deployment origin/proxy decision exists. A local-only app should avoid unnecessary cross-origin exposure/configuration.
