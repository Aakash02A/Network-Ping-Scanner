# Technical Decisions

**Status:** Architecture decisions for the initial product. Supported operating systems, browser compatibility, limits, and some implementation details remain open as listed below.

## Decision summary

| Area | Decision | Reason |
|---|---|---|
| Frontend | React + TypeScript | Component-based UI with typed API contracts for the dashboard and scan workflows. |
| Build | Vite | Frontend build and development server for a static client deployable to Vercel. |
| Styling | Tailwind CSS | Consistent responsive styling within the React application. |
| Backend | Python + FastAPI | Python supports scanner work; FastAPI provides typed REST APIs and validation. |
| Scan concurrency | Python asyncio | Coordinate bounded asynchronous probes, timeouts, progress, and cancellation. |
| Database | SQLite | Local persistent storage without requiring a separately installed database service or cloud connection. |
| Charts | Recharts | React chart components when sufficient real time-series data exists. |
| Frontend hosting | Vercel | Serves the built frontend; it does not run the local scanner or backend. |

## Frontend: React and TypeScript

React supports focused reusable views for dashboard, scanner, devices, history, and related pages. TypeScript helps keep request and response shapes aligned with the local API. The trade-off is a separate JavaScript toolchain and build output. Keep dependencies limited and do not build charts or pages around fabricated data.

Vite produces the static frontend bundle and provides a local development workflow. Its development server does not replace the Python backend.

Tailwind CSS provides utility-based responsive styling and supports a consistent interface. Shared design tokens/components should prevent scattered inconsistent styles.

## Backend: FastAPI and Python asyncio

FastAPI is selected for a local REST API with request validation and generated OpenAPI documentation. Pydantic models validate API payload structure, while service logic must additionally enforce target and resource policy.

Asyncio is selected to manage concurrent I/O-bound probe operations and scan lifecycle. Concurrency must be bounded; creating one task per arbitrarily large target list is not acceptable. System ping behavior is platform-dependent, so implementation may use asyncio subprocesses or a bounded adapter after testing supported operating systems. Asyncio does not itself make OS ping behavior portable.

## SQLite local persistence

SQLite is selected because the first product is local, needs durable history, and should not require users to install and manage a database server. It keeps data on the user's computer and works without a cloud account or network database.

Trade-offs include single-machine data ownership, file backup/migration responsibilities, SQLite write-concurrency limits, and the need to manage schema changes carefully. Define retention for ongoing monitoring data and use bounded queries. If future requirements demand shared concurrent storage or remote multi-user access, treat that as a new architecture decision rather than silently replacing SQLite.

## Vercel frontend hosting

Vercel serves the static React frontend and supports frontend deployment. It is not a suitable execution location for scanning a user's private LAN, does not host this local Python backend, and is not the database host. The user's browser must connect to a backend running on the same computer.

The key limitation is browser-to-localhost security: HTTPS/mixed-content behavior, CORS, Private Network Access, permission prompts, and supported browser versions can affect access. This must be tested and documented. Exact origin allowlists and loopback binding are required; CORS is not a substitute for access control. Local frontend serving may be considered if hosted-origin access proves inconsistent, but is not yet selected.

## Scanner behavior and data integrity

- Scan ICMP targets only with explicit authorization, strict input validation, configured target caps, bounded concurrency, and timeouts.
- Distinguish a response, no response, probe execution error, and invalid target. ICMP silence does not establish that a device is offline.
- Measure and store only values actually returned by the probe. Availability and trends require timestamped observations and a disclosed time window/sample basis.
- Avoid claiming device type, vendor, service availability, or topology relationships without reliable evidence.

## Deferred technical choices

- Supported first-release operating systems and their exact ping adapters/options.
- Maximum scan range, concurrency, rate, and monitoring interval defaults.
- REST polling versus WebSocket/SSE for progress; begin with the simplest mechanism that meets demonstrated needs.
- Exact SQLite migration library/schema mechanism and retention defaults.
- Browser compatibility matrix and local-backend access flow for Vercel-hosted pages.
- Whether local frontend serving should be provided as a fallback.
- Authentication/local access-control mechanism if the backend is ever exposed beyond loopback.

No deferred choice authorizes cloud scanning, cloud databases, agent infrastructure, or SaaS features.
