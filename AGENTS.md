# AGENTS.md — Network Ping Scanner

## Project overview

Network Ping Scanner is an open-source, beginner-friendly local network monitoring/scanning application. It aims to help users learn about network discovery and host availability. The agreed deployment direction is Docker-first local execution using Docker Compose, with a React + Vite frontend container and Python scanner/backend container. GHCR prebuilt images are intended for normal users. No mandatory login, registration, accounts, or cloud database.

The frontend UI is reported complete for 11 pages; source contains 12 page components/routes, and the remaining page is not identified in project notes. Backend Milestone 1 has a FastAPI health and bounded IPv4 ICMP scan API with in-memory jobs/results. The Scanner page's Milestone 2 API integration is implemented in source; runtime verification is environment-dependent, and the other pages remain unintegrated. The full application is not verified. Docker deployment is not implemented. Keep this status accurate in project documentation.

## Product and architecture guidance

- Preserve the current frontend and document its mock/sample-data status. Do not describe its simulated scan UI as real scanning.
- The immediate phase is local: use Vite for frontend development, implement/test the Python backend and APIs locally, integrate remaining pages incrementally, and test the complete app locally.
- Docker is reserved for final deployment using Docker Desktop (Windows/macOS) or Docker Engine (Linux), then planned scripts to check Docker, pull GHCR images, and manage Compose. Scripts must not install Docker. `START.bat`, `STOP.bat`, `UPDATE.bat`, and equivalent `.sh` scripts are planned only until files exist.
- The normal user flow must use prebuilt images; do not tell end users to build images or use `docker compose up --build`.
- Use only the frontend and scanner/backend containers unless an implemented need justifies another service. No MongoDB dependency.
- Local persistent scan history is not implemented. SQLite or local storage may be considered if it becomes a requirement; do not claim persistence until verified in source.
- Vercel is an optional frontend demo only. A hosted browser cannot perform unrestricted scans of a visitor's private LAN and is not equivalent to local Docker execution.
- No multi-tenant auth or user-management architecture. Ordinary local app access has no mandatory authentication requirement.

## Scanner safety and platform behavior

Scan only networks the user owns or has permission to inspect. Bound targets, concurrency, timeouts, queues, and simultaneous work when scanner code is added. Report `NO_RESPONSE` as lack of a probe response, not proof of offline status. Do not invent topology or device identity.

Document platform limitations accurately. Linux host networking can provide host network namespace access; raw sockets may need `NET_RAW`; ARP may need additional privileges/configuration. Windows/macOS Docker Desktop uses a Linux VM, limiting access to physical interfaces and Layer 2/ARP. Validate ICMP and TCP separately per OS; do not promise identical capability without tests.

## Documentation rules

For each feature, label it implemented (verified in source), planned (agreed but absent), or future consideration. Do not invent endpoints, commands, environment variables, services, Docker files, or behavior. Keep API drafts marked as drafts and distinguish Vercel demonstration capability from local scanning. Modify documentation only when the task scope is documentation-only. Report checks and limitations accurately.
