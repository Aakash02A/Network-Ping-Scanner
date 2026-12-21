# AGENTS.md — Network Ping Scanner

## Project overview

Network Ping Scanner is an open-source, beginner-friendly local network monitoring/scanning application. It aims to help users learn about network discovery and host availability. Scan only networks the user owns or has permission to inspect.

The current source has 12 routed frontend pages, and all use existing backend APIs for their supported behavior: Dashboard, Scanner, Devices, Networks, Logical Topology, Live Monitor, Availability, Alerts, Scan History, Analytics, Reports, and supported Settings behavior. Shared Global Search also uses the existing device and network search APIs. Topology shows configured network/device associations only. Alerts use persisted monitoring-derived events with a fixed minimal rule set; notifications are not implemented. Read `docs/PROJECT-ROADMAP.md` and `docs/FRONTEND_API_MAPPING.md` for milestone scope, test evidence, and pending checks; do not infer complete functionality from a page or endpoint existing.

The backend provides health, bounded IPv4 ICMP scan APIs, SQLite-backed scan history/results, device inventory, network profiles and associations, monitoring sessions/targets/observations, and availability calculations. Scan records are retained with a backend cap; monitoring observations follow configured retention. Active task handles are process-local. A running monitoring session interrupted by restart is marked failed and is not automatically resumed; saved observations remain. A local two-container Docker Compose deployment is implemented and has runtime evidence on Windows 11 with Docker Desktop/Linux containers on WSL2; native Linux and macOS runtime behavior are not verified. Keep these boundaries accurate in project documentation.

## Product and architecture guidance

- Describe each page according to its current source. The Scanner invokes real backend ICMP probes; Alerts are persisted local events under the documented limited rules, with no external notification delivery. Topology shows configured logical associations only and must not be presented as physical discovery.
- Continue local development with Vite and the Python backend. Integrate or improve modules incrementally; do not imply the complete application has been verified.
- The implemented local deployment uses Docker Compose with frontend and scanner/backend containers. Runtime verification is limited to Windows 11 with Docker Desktop/Linux containers on WSL2; native Linux and macOS remain untested. Docker check/start/stop/update scripts exist for PowerShell 5.1 and POSIX shells and must not install Docker. The GHCR publishing workflow exists, but first publication and public-pull verification remain pending. See `docs/DOCKER-DISTRIBUTION.md`.
- The normal end-user flow should use prebuilt images; do not tell end users to build images or use `docker compose up --build`.
- Use only the frontend and scanner/backend containers unless an implemented need justifies another service. No MongoDB dependency.
- Local persistent scan history is implemented in SQLite and bounded by backend retention (currently at most 100 scan jobs). Do not claim unlimited retention. Device/network/monitoring persistence and deletion semantics are documented in `docs/DATABASE_SCHEMA.md`.
- Vercel is an optional frontend demo only. A hosted browser cannot perform unrestricted scans of a visitor's private LAN and is not equivalent to local Docker execution.
- No multi-tenant auth or user-management architecture. Ordinary local app access has no mandatory authentication requirement.

## Scanner safety and platform behavior

Scan only networks the user owns or has permission to inspect. Bound targets, concurrency, timeouts, queues, and simultaneous work when scanner code is added. Report `NO_RESPONSE` as lack of a probe response, not proof of offline status. Do not invent topology or device identity.

Document platform limitations accurately. Linux host networking can provide host network namespace access; raw sockets may need `NET_RAW`; ARP may need additional privileges/configuration. Windows/macOS Docker Desktop uses a Linux VM, limiting access to physical interfaces and Layer 2/ARP. Validate ICMP and TCP separately per OS; do not promise identical capability without tests.

## Documentation rules

For each feature, label it implemented (verified in source), planned (agreed but absent), or future consideration. Do not invent endpoints, commands, environment variables, services, Docker files, or behavior. Keep API drafts marked as drafts and distinguish Vercel demonstration capability from local scanning. Modify documentation only when the task scope is documentation-only. Report checks and limitations accurately.
