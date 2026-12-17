# Frontend API Mapping — Network Ping Scanner

**Status:** Proposed mapping of existing UI actions to future endpoints. The frontend currently uses mock/local state and has no API client; none of the requests below are integrated. Validate each mapping against source before implementation. The project backend is Python + FastAPI with MongoDB; see BACKEND_API_DOCUMENTATION.md for conventions and staged endpoint scope. Sample datasets are not real measurements.

# Frontend-to-Backend API Mapping â€” Network Ping Scanner NOC

This document maps every page, component, form, button, filter, chart, and modal in `/src` to its corresponding backend REST endpoint (or notes where an interaction is strictly client-side UI state).

---

## 1. Global Application Shell (`src/components/Layout.tsx` & `src/context/NocContext.tsx`)

| Page / Component | UI Element | User Action | HTTP Method | API Endpoint | Notes / Query Params |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Global Shell (`Layout`) | App Boot / Hydration | Load initial alerts badge & settings | `GET` | `/api/settings` | Hydrates `NocSettings` |
| Global Shell (`Layout`) | Unread Alerts Bell Badge | Load / refresh unread count | `GET` | `/api/alerts` | Reads `data.summary.unreadCount` (`status !== 'Resolved'`) |
| Global Shell (`Layout`) | Engine Connection Pill | Load / click to verify collector health | `GET` | `/api/health` | Replaces `cycleBackendStatus` preview mock |
| Global Shell (`Layout`) | Global Quick Search Input | Type IP, hostname, or subnet (`>= 1` char) | `GET` | `/api/search` | `?q={query}&deviceLimit=4&networkLimit=3` |
| Global Shell (`Layout`) | Quick Search Result (Device) | Click device row | â€” | *Client Navigation* | Sets `selectedDeviceIp`, navigates to `devices` (`GET /api/devices/:ip`) |
| Global Shell (`Layout`) | Quick Search Result (Subnet) | Click subnet row | â€” | *Client Navigation* | Navigates to `networks` (`GET /api/networks`) |
| Global Shell (`Layout`) | Sidebar Toggle / Mobile Drawer / Theme Toggle | Click collapse, menu, or sun/moon | â€” | *Client UI Preference* | Persisted in `localStorage` (`sidebarCollapsed`, `theme`) |

---

## 2. Page-by-Page Mapping

### 2.1 Operations Overview (`src/pages/DashboardPage.tsx`)

| Page | UI Component | User Action | HTTP Method | API Endpoint |
| :--- | :--- | :--- | :--- | :--- |
| Dashboard | 5 KPI Cards, Active Alerts, Recent Scans, Hosts Table | Load page | `GET` | `/api/dashboard/summary` |
| Dashboard | Network Activity & Latency Trends Chart | Load / toggle `Latency (ms)` vs `Active Hosts` / toggle `2h`, `12h`, `24h` | `GET` | `/api/dashboard/trends?range={range}&metric={metric}` |
| Dashboard | Collector Engine Status Card (`Test State` button) | Click `Test State` | `GET` | `/api/health` |
| Dashboard | Active Alerts Card (`Acknowledge` button) | Click `Acknowledge` on an `Open` alert | `PATCH` | `/api/alerts/:id/acknowledge` |
| Dashboard | Quick Action Buttons (`Live Monitor`, `New Subnet Scan`, `Configure`, `View All`, etc.) | Click navigation buttons/rows | â€” | *Client Navigation* (routes to target page) |

### 2.2 ICMP Network Discovery Scanner (`src/pages/NetworkScannerPage.tsx`)

| Page | UI Component | User Action | HTTP Method | API Endpoint |
| :--- | :--- | :--- | :--- | :--- |
| Network Scanner | Scan Configuration Form (`Single IP` / `IP Range` / `CIDR Subnet`, Target, Timeout, Concurrency, PTR Lookup) | Click `Start Scan` | `POST` | `/api/scans` |
| Network Scanner | Progress Telemetry Panel & Live Discovery Results Table | Poll while `status` is `Running` or `Paused` | `GET` | `/api/scans/:scanId` |
| Network Scanner | `Pause Scan` Button | Click `Pause Scan` | `POST` | `/api/scans/:scanId/pause` |
| Network Scanner | `Resume Scan` Button | Click `Resume Scan` | `POST` | `/api/scans/:scanId/resume` |
| Network Scanner | `Cancel Scan` Button | Click `Cancel Scan` | `POST` | `/api/scans/:scanId/cancel` |
| Network Scanner | Results Search & IP Sort (`Asc` / `Desc`) | Type filter or click `IP Asc/Desc` | `GET` | `/api/scans/:scanId?q={q}&sort={ip_asc|ip_desc}` |
| Network Scanner | `Export CSV` Button | Click `Export CSV` | `GET` | `/api/scans/:scanId/export?format=csv` |
| Network Scanner | `Retry Connection` Error Button | Click `Retry Connection` | `GET` | `/api/health` |
| Network Scanner | `Clear Configuration` Button | Click `Clear Configuration` | â€” | *Client Form Reset* |

### 2.3 Device Inventory (`src/pages/DevicesPage.tsx`)

| Page | UI Component | User Action | HTTP Method | API Endpoint |
| :--- | :--- | :--- | :--- | :--- |
| Devices | 4 Summary KPIs & Discovered Endpoints Table | Load page / switch status tab (`all`, `responding`, `degraded`, `no-response`) / search / sort IP / change page (`pageSize=8`) | `GET` | `/api/devices?status={status}&q={q}&sortDir={asc|desc}&page={page}&pageSize=8` |
| Devices | Device Row Selection | Click any row in Discovered Endpoints table | `GET` | `/api/devices/:ip` |
| Devices | Device Inspector (`Ping Host in Scanner` button) | Click `Ping Host in Scanner` | `POST` | `/api/scans` (or `/api/devices/:ip/ping` + navigate to `scanner`) |

### 2.4 Managed Subnets & VLANs (`src/pages/NetworksPage.tsx`)

| Page | UI Component | User Action | HTTP Method | API Endpoint |
| :--- | :--- | :--- | :--- | :--- |
| Networks | 4 Summary KPIs & Configured Subnets Table | Load page / type in search (`Filter subnet or CIDRâ€¦`) | `GET` | `/api/networks?q={q}` |
| Networks | `Add Subnet Profile` Form | Submit new subnet (`Add Subnet`) | `POST` | `/api/networks` |
| Networks | `Edit Subnet Profile` Form | Click pencil icon -> edit fields -> submit (`Save Changes`) | `PUT` | `/api/networks/:id` |
| Networks | `Delete Subnet Profile` Modal | Click trash icon -> confirm `Delete Subnet` | `DELETE` | `/api/networks/:id` |
| Networks | Inline `Scan` Button | Click `Scan` on a subnet row | `POST` | `/api/scans` (after navigating to `scanner` with `net.cidr`) |

### 2.5 Logical Subnet Topology (`src/pages/TopologyPage.tsx`)

| Page | UI Component | User Action | HTTP Method | API Endpoint |
| :--- | :--- | :--- | :--- | :--- |
| Topology | Subnet Selector Bar & Interactive Node Graph | Load page / click any subnet tab | `GET` | `/api/topology?subnet={cidr}` |
| Topology | Host Node Card | Click host node card in graph | `GET` | `/api/devices/:ip` |
| Topology | `Scan Subnet` / `Re-Probe Host` Buttons | Click `Scan Subnet` or `Re-Probe Host` | `POST` | `/api/scans` (or `/api/devices/:ip/ping` + navigate to `scanner`) |
| Topology | Zoom In / Out / Reset Controls | Click `-`, `+`, maximize icons | â€” | *Client Canvas Transform* |

### 2.6 Continuous Live Monitor (`src/pages/LiveMonitorPage.tsx`)

| Page | UI Component | User Action | HTTP Method | API Endpoint |
| :--- | :--- | :--- | :--- | :--- |
| Live Monitor | Controls Bar, 4 KPIs, Live RTT Waveform, Monitored Devices Table | Load page / poll every `intervalSec` while `active` | `GET` | `/api/monitor/status` |
| Live Monitor | Monitoring Event Stream | Load / poll live threshold & ping events | `GET` | `/api/monitor/events?limit=12` |
| Live Monitor | `Start Monitoring` Button | Click `Start Monitoring` (with selected Target Group & Ping Interval) | `POST` | `/api/monitor/start` |
| Live Monitor | `Stop Monitoring` Button | Click `Stop Monitoring` | `POST` | `/api/monitor/stop` |
| Live Monitor | `Reconnect` Error Banner Button | Click `Reconnect` | `GET` | `/api/health` (followed by `POST /api/monitor/start`) |
| Live Monitor | `Inspect` Row Action | Click `Inspect` on device row | â€” | *Client Navigation* (`devices` -> `GET /api/devices/:ip`) |

### 2.7 Availability & Uptime History (`src/pages/AvailabilityPage.tsx`)

| Page | UI Component | User Action | HTTP Method | API Endpoint |
| :--- | :--- | :--- | :--- | :--- |
| Availability | 4 KPIs, Availability & Check Outcomes Bar Chart, Latency Baseline Chart | Load page / click `24 Hours`, `7 Days`, `30 Days` / click `Apply Range` with `startDate` & `endDate` | `GET` | `/api/availability/summary?range={range}&startDate={start}&endDate={end}` |
| Availability | Device Availability Records Table | Load page / change timeframe | `GET` | `/api/availability/devices?range={range}&startDate={start}&endDate={end}` |

### 2.8 Alerts & Threshold Events (`src/pages/AlertsPage.tsx`)

| Page | UI Component | User Action | HTTP Method | API Endpoint |
| :--- | :--- | :--- | :--- | :--- |
| Alerts | 4 KPIs & Incident Queue Table | Load page / switch tab (`All`, `Critical`, `Warning`, `Info`, `Acknowledged`, `Resolved`) / search / change date | `GET` | `/api/alerts?tab={tab}&q={q}&date={date}` |
| Alerts | Alert Row Selection | Click alert row | `GET` | `/api/alerts/:id` |
| Alerts | `Ack` (Row) / `Acknowledge` (Inspector) | Click acknowledge button | `PATCH` | `/api/alerts/:id/acknowledge` |
| Alerts | `Resolve` (Row) / `Resolve` (Inspector) | Click resolve button | `PATCH` | `/api/alerts/:id/resolve` |

### 2.9 Scan History Archive (`src/pages/ScanHistoryPage.tsx`)

| Page | UI Component | User Action | HTTP Method | API Endpoint |
| :--- | :--- | :--- | :--- | :--- |
| Scan History | 4 KPIs & Archived Sweeps Table | Load page / search / change `statusFilter`, `typeFilter`, or `filterDate` | `GET` | `/api/scans?q={q}&status={status}&type={type}&date={date}` |
| Scan History | Scan Row Selection | Click scan row | `GET` | `/api/scans/:scanId` |
| Scan History | `CSV` Export Button | Click `CSV` in inspector | `GET` | `/api/scans/:scanId/export?format=csv` |
| Scan History | `JSON` Export Button | Click `JSON` in inspector | `GET` | `/api/scans/:scanId/export?format=json` |
| Scan History | `Re-Run Target in Scanner` Button | Click re-run button | `POST` | `/api/scans` (navigates to `scanner`) |
| Scan History | `Retry Query` Error Button | Click `Retry Query` | `GET` | `/api/scans` |

### 2.10 Network Analytics (`src/pages/AnalyticsPage.tsx`)

| Page | UI Component | User Action | HTTP Method | API Endpoint |
| :--- | :--- | :--- | :--- | :--- |
| Analytics | 4 KPIs & 4 Telemetry Charts (Latency, Pass/Fail, Discovery, Subnet Distribution) | Load page / select `24 Hours`, `7 Days`, `30 Days`, `Custom` / change `customStart` & `customEnd` | `GET` | `/api/analytics?range={range}&startDate={start}&endDate={end}` |
| Analytics | `View Subnets` Button | Click `View Subnets` | â€” | *Client Navigation* (routes to `networks`) |

### 2.11 Report Management (`src/pages/ReportsPage.tsx`)

| Page | UI Component | User Action | HTTP Method | API Endpoint |
| :--- | :--- | :--- | :--- | :--- |
| Reports | Report History Table | Load page | `GET` | `/api/reports` |
| Reports | `Generate New Report` Form (`Report Type`, `Target Network`, `Date Range`, `Summary + Rows`) | Submit `Generate` | `POST` | `/api/reports` |
| Reports | Report Row Selection | Click report row | `GET` | `/api/reports/:id` |
| Reports | Preview Panel `CSV` Button | Click `CSV` | `GET` | `/api/reports/:id/export?format=csv` |
| Reports | Preview Panel `JSON` Button | Click `JSON` | `GET` | `/api/reports/:id/export?format=json` |

### 2.12 System Settings (`src/pages/SettingsPage.tsx`)

| Page | UI Component | User Action | HTTP Method | API Endpoint |
| :--- | :--- | :--- | :--- | :--- |
| Settings | Settings Form Load | Open page | `GET` | `/api/settings` |
| Settings | `Save Settings` Form Submit (`backendUrl`, `defaultTimeoutMs`, `defaultConcurrency`, `pingIntervalSec`, `degradedThresholdMs`, `ptrLookupDefault`) | Click `Save Settings` | `PUT` | `/api/settings` |
| Settings | `Cycle` Connection Preview Button | Click to verify live engine connection | `GET` | `/api/health` |
| Settings | `Reset Sample Data` Confirmation Modal | Click `Reset Sample Data` -> confirm `Restore Defaults` | `POST` | `/api/settings/reset` |
| Settings | `Console Appearance` Dark/Light Button | Click theme button | â€” | *Client UI Preference* (`localStorage`) |

---

## 3. Complete Frontend Mock Data Replacement Matrix

Every static/mock dataset currently residing in `src/data/mockData.ts`, `src/pages/*.tsx`, and `src/context/NocContext.tsx` should be replaced as follows when integrating the frontend with the backend:

| Frontend Location | Hardcoded Symbol / Static Data | Replacement Backend Endpoint |
| :--- | :--- | :--- |
| `src/data/mockData.ts` | `INITIAL_DEVICES` (12 static `DeviceRecord` items) | `GET /api/devices` & `GET /api/devices/:ip` |
| `src/data/mockData.ts` | `INITIAL_SCAN_RESULTS` (5 static `ScanHostResult` items) | `GET /api/scans/:scanId` (`data.results`) |
| `src/data/mockData.ts` | `INITIAL_NETWORKS` (4 static `SavedNetwork` items) | `GET /api/networks` |
| `src/data/mockData.ts` | `INITIAL_SCAN_HISTORY` (5 static `ScanRecord` items) | `GET /api/scans` |
| `src/data/mockData.ts` | `INITIAL_ALERTS` (5 static `AlertRecord` items) | `GET /api/alerts` |
| `src/data/mockData.ts` | `INITIAL_MONITORING_EVENTS` (3 static `MonitoringEvent` items) | `GET /api/monitor/events` |
| `src/data/mockData.ts` | `INITIAL_AVAILABILITY_ROWS` (3 static `AvailabilityDeviceRow` items) | `GET /api/availability/devices` |
| `src/data/mockData.ts` | `INITIAL_REPORTS` (3 static `ReportRecord` items) | `GET /api/reports` |
| `src/data/mockData.ts` | `DEFAULT_SETTINGS` (`NocSettings` defaults) | `GET /api/settings` |
| `src/pages/DashboardPage.tsx` | `TREND_SERIES` (`2h`, `12h`, `24h` static arrays), hardcoded `142` / `8` fallback counts, static `hardcoded database health Â· Healthy` string | `GET /api/dashboard/trends` & `GET /api/dashboard/summary` & `GET /api/health` |
| `src/pages/NetworkScannerPage.tsx` | Simulated `setInterval` progress timer (`+8%` / `450ms`), hardcoded `totalHosts = 254`, `displayResponding = 48` | `POST /api/scans` + polling `GET /api/scans/:scanId` |
| `src/pages/LiveMonitorPage.tsx` | Hardcoded `targetGroup` options, `rttSeries` `Math.random()` interval, hardcoded `12`/`10`/`2` device counts | `GET /api/monitor/status` & `POST /api/monitor/start` & `POST /api/monitor/stop` |
| `src/pages/AvailabilityPage.tsx` | `RANGE_METRICS` (`24h`, `7d`, `30d`, `custom`), `AVAILABILITY_BARS`, hardcoded SVG polyline points (`52,104 ...`) | `GET /api/availability/summary` & `GET /api/availability/devices` |
| `src/pages/AnalyticsPage.tsx` | `RANGE_DATA` (`24h`, `7d`, `30d`, `custom` static KPIs, latency points, response bars, discovery points) | `GET /api/analytics` |
| `src/pages/ScanHistoryPage.tsx` | Hardcoded base KPI offsets (`48 + extraScans`, `43 + extraScans`, `Failed Scans: 2`, `Unique Hosts: 142`) | `GET /api/scans` (`data.summary`) |
| `src/context/NocContext.tsx` | `localStorage` persistence (`STORAGE_KEY = 'network_ping_scanner_noc_v1'`) for `networks`, `scanHistory`, `alerts`, `reports`, `settings`, plus `cycleBackendStatus` mock cycler | Real API calls (`GET/POST/PUT/PATCH/DELETE`); keep `localStorage` only for `theme` & `sidebarCollapsed` (and optional `backendUrl`) |



