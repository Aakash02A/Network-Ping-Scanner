# Network Ping Scanner — Project Specification

**Status:** Product requirements for an application under development. Requirements in this document do not imply implementation is complete.

## 1. Purpose and users

Network Ping Scanner is a local network discovery and monitoring application for people who administer or have permission to assess a home, lab, or organizational network. A browser-based React interface is hosted on Vercel; a Python backend runs locally on the user's computer, where it can reach the network. Local data is stored in SQLite.

The application is not a hosted scanning service. Vercel does not execute scans and there is no cloud backend, cloud database, multi-tenant SaaS, cloud agent, or cloud synchronization in the initial architecture.

## 2. Goals and initial scope

- Discover hosts that reply to ICMP probes on authorized IPv4 targets.
- Accept one IPv4 address, a bounded inclusive IP range, or a CIDR subnet.
- Show honest status, progress, and latency observations.
- Retain local scan history and device observations in SQLite.
- Provide a professional NOC-style dashboard and useful views over actual collected data.
- Keep the first implementation realistic: build local scanning and persistence before expanding monitoring, analytics, and reporting.

Out of scope for initial architecture: user accounts, tenant management, cloud scan execution, cloud infrastructure for the scanner, agent registration/management, agent-to-cloud communication, cloud synchronization, distributed scanning, and microservices.

## 3. Technology decisions

| Area | Technology |
|---|---|
| Frontend | React + TypeScript |
| Build tool | Vite |
| Styling | Tailwind CSS |
| Backend | Python + FastAPI + Pydantic |
| Scan execution | Python asyncio |
| Local database | SQLite |
| Charts | Recharts |
| Frontend hosting | Vercel |

## 4. Component responsibilities

### Frontend

Provide the monitoring dashboard, scan configuration and controls, discovered device and network views, scan progress, latency and availability displays, alerts, history, analytics, reports, and settings as implemented. Communicate with the backend through typed HTTP APIs and, if needed, a documented local progress channel. Every displayed metric must derive from actual observations and clearly indicate insufficient or missing data.

### Backend

Run locally on the user's computer. Expose REST APIs through FastAPI, validate and authorize local operations, orchestrate scan and monitoring work, manage device and scan history, and access SQLite. Keep API routes thin and scanner/persistence boundaries clear.

### Scanner

Perform ICMP-based IPv4 discovery. Support an individual address, an explicit address range, and a CIDR subnet. Track response state and measured latency, use bounded concurrency and probe timeouts, reject invalid or excessive targets, and handle cancellation and execution errors safely. Scanner logic must not depend on React, Vercel, or SQLite.

### Database

Use SQLite as local persistent storage for discovered devices, scan history/results, monitoring measurements, and relevant application settings. Define schema evolution and retention behavior. No cloud database is required.

### Vercel

Host and serve the frontend only. Vercel does not run scans, host the local Python backend, or store the application's scan database.

## 5. Functional requirements

### Scanning

- Accept IPv4 literals, valid IPv4 CIDRs, and explicit inclusive IPv4 ranges.
- Validate targets and enforce configured maximum target count, timeout, worker concurrency, and simultaneous scan limits.
- Avoid unbounded target lists, task creation, queues, or result streams.
- Report `RESPONDING`, `NO_RESPONSE`, `PROBE_ERROR`, and `INVALID_TARGET` distinctly. A no-response outcome is not proof a host is offline.
- Capture latency only when supported by the probe result; do not invent values.
- Show scan lifecycle and progress honestly, including cancellation and failure.
- Never accept arbitrary shell commands or executable paths from the frontend.

### Devices, networks, and history

- Store discovered address and available observations without claiming unsupported device identity.
- Associate results with the scan and timestamp that produced them.
- Provide searchable/filterable device, network, and scan-history views when backed by stored data.
- Bound result reads and paginate larger collections.

### Monitoring and derived views

- Continuous monitoring, availability, alerts, analytics, reports, and topology are staged features.
- Store timestamped measurements and define retention before enabling continuous monitoring.
- Calculate availability only from an explicit measurement window and disclose inadequate samples.
- Show topology relationships only when collected data supports them; do not invent links or metrics.

### User interface

Maintain a professional NOC-style dashboard. Relevant pages are Dashboard, Network Scanner, Devices, Networks, Topology, Live Monitor, Availability, Alerts, Scan History, Analytics, Reports, and Settings. Agent management, cloud synchronization, tenant management, and account management screens are excluded. Pages and controls must not be presented as functional until connected to implemented behavior.

## 6. Browser-to-local backend requirements

When the UI is served from Vercel, browser code must connect to the user's local backend. This depends on browser behavior and policy: HTTPS-to-localhost is not automatically supported uniformly, and mixed-content handling, CORS, Private Network Access preflights, browser prompts, and local network permissions can vary.

The implementation must:

- Bind the backend to loopback by default; do not require public or LAN exposure.
- Configure exact allowed frontend origins rather than wildcard CORS.
- Validate `Origin` and `Host` as appropriate and reject untrusted origins/hosts.
- Handle CORS and Private Network Access preflight behavior explicitly where supported.
- Validate request methods, content types, payload sizes, scan targets, and rate/resource limits.
- Protect state-changing endpoints from cross-site request forgery and DNS rebinding/host-header abuse.
- Avoid broad reusable secrets in browser code and never treat CORS as authentication.
- Document browser support and provide a reviewed fallback if hosted-origin access is blocked. Local frontend hosting is a possible fallback, not yet a fixed implementation decision.

The user must start the local backend on the machine running the browser. The backend can reach only networks available to that machine.

## 7. Non-functional requirements

- **Security:** Explicitly authorized scanning, safe target validation, loopback-only service by default, origin checks, bounded operations, no arbitrary command execution.
- **Reliability:** Distinguish no reply from probe failure; handle timeouts, missing utilities, cancellation, and platform differences.
- **Performance:** Bound concurrency and memory; use pagination for persisted results.
- **Privacy:** Keep scan and device data in the local SQLite database by default; no implicit cloud transfer.
- **Maintainability:** Keep presentation, API/business logic, scan execution, and persistence responsibilities separated without introducing unnecessary services.
- **Usability:** Responsive interface with loading, empty, error, and success states.

## 8. Limitations and open questions

- ICMP discovery sees only responses from targets reachable under local routing, firewall, VLAN, Wi-Fi, and host policies. Silence is not proof of offline state; ping success does not establish service availability.
- System ping options, output, permissions, and latency formats vary by operating system. Supported operating systems and adapters must be established and tested.
- A Vercel-hosted HTTPS page may not be able to reach localhost consistently across browser versions. A secure and supported connection path must be validated before claiming hosted-frontend scanning works.
- Maximum target count, concurrency, monitoring frequency, retention defaults, and backup/export policy remain to be set through implementation and operational review.
- Whether Vercel preview deployments are allowed to connect to a developer's local backend should be decided alongside exact-origin policy.

## 9. Definition of done

The product is ready for release only when the frontend uses real local APIs, validated scans execute on supported systems, results and history persist in SQLite, error and no-response states remain distinct, browser-to-local access has documented and tested security behavior, displayed metrics derive from actual data, relevant tests pass, and setup/limitations are documented. Individual milestones may deliver a smaller subset and must identify it accurately.
