# Architecture Proposal

## Decision

Build a local-first modular application with a React + TypeScript frontend hosted on Vercel and a Python + FastAPI backend running on the user's computer. The backend owns scan execution and local SQLite persistence. Vercel serves static frontend assets only. Do not introduce cloud scanning infrastructure, a cloud database, agents, synchronization, accounts, multi-tenancy, or microservices into the initial architecture.

## System diagram

```mermaid
flowchart LR
    U[User browser]
    V[Vercel-hosted React frontend\nTypeScript / Vite / Tailwind]
    B[Local FastAPI backend\nloopback by default]
    S[Asyncio scanner\nbounded ICMP probes]
    D[(Local SQLite database)]
    N[Authorized reachable IPv4 targets]
    U --> V
    V -->|Browser request to localhost\nCORS / origin / PNA constraints| B
    B --> S
    S --> N
    B <--> D
```

The browser does not scan networks directly. For scanning to work through the hosted frontend, the user must have the backend running on the same computer as the browser session, and the browser must permit the request. Vercel cannot reach the user's localhost and does not host or proxy the local service.

## Component boundaries

### Frontend

React and TypeScript provide the dashboard, scan forms, progress/results, device/network views, monitoring and history views as these are implemented. Vite builds static assets; Tailwind CSS styles the interface; Recharts may render charts based only on real stored observations. API client code is separate from view components and uses typed request/response models. Provide loading, empty, error, and success states. Never use mock data as live measurements.

### Local backend

FastAPI exposes REST endpoints, validates requests, orchestrates scanning and monitoring, manages history/device records, and mediates access to SQLite. Routes remain thin; service modules hold business logic. The API binds to loopback by default. The backend must not rely on Vercel or a cloud service to perform its core functions.

### Scanner

The scanner is a Python module/package within the backend boundary. It validates single IPv4 addresses, ranges, and CIDRs; enforces target and concurrency caps; applies probe timeouts; handles cancellation and platform-specific ICMP execution; and yields structured results. Use bounded asyncio scheduling rather than creating a task for every target. The scanner does not import React, database implementations, or deployment/hosting code.

Per-host states must distinguish `RESPONDING`, `NO_RESPONSE`, `PROBE_ERROR`, and `INVALID_TARGET`. A missing ICMP response is not a determination that a device is offline. Keep scan lifecycle (running, completed, cancelled, failed) distinct from host response state.

### SQLite data layer

SQLite is the local persistent store. It holds explicit records for scans, scan results, discovered devices, monitoring measurements, and relevant settings. Keep schema/migrations and data access in the database/backend boundary. Use transactions where appropriate, UTC timestamps, bounded queries/pagination, and a defined retention policy before continuous monitoring can generate ongoing measurements. No network database service is needed.

### Vercel deployment

Deploy the built frontend to Vercel. Configure its API base behavior without embedding privileged secrets. Do not deploy FastAPI, scan jobs, or SQLite to Vercel. Preview deployments and exact allowed origins must be controlled so arbitrary sites cannot use the local API.

## Browser-to-localhost communication and security

The Vercel page and local backend are different origins. The browser-to-loopback call is a browser-mediated connection and can be affected by HTTPS mixed-content policy, CORS, Private Network Access preflights, local-network permissions/prompts, and browser/version differences. HTTPS-to-localhost is not guaranteed to work automatically in every browser. Validate this path in supported browsers before representing the hosted UI as fully operational.

Backend requirements:

- Bind only to loopback by default; no LAN listener or port forwarding by default.
- Allow exact, explicitly configured frontend origins; no wildcard CORS with credentials.
- Validate `Origin` and `Host` and handle supported preflight/PNA requests deliberately.
- Treat CORS as a browser policy, not as authentication or authorization.
- Validate methods, content types, payload sizes, target syntax, target counts, concurrency, timeouts, and request rates.
- Protect state-changing endpoints against cross-site request forgery and DNS rebinding/host-header attacks. Do not rely only on `Origin`, since some non-browser clients can forge it.
- Use a local access mechanism appropriate to the threat model; do not put broad backend credentials in public frontend assets.
- Never accept shell commands, command flags, or executable paths from the frontend.
- If a supported browser cannot safely connect from the Vercel origin, evaluate a local frontend served by the backend or another reviewed connection design. Do not weaken safeguards or expose the API to the LAN as an unreviewed workaround.

## Request and scan flow

1. User opens the frontend and starts the local backend.
2. Frontend checks backend availability and reports setup, permission, or origin errors clearly.
3. User submits a target and bounded scan settings.
4. Backend repeats all validation, applies safety limits, and starts a tracked scan.
5. Scanner emits bounded progress/results; backend persists records and publishes progress through REST polling or a carefully bounded local event channel.
6. Frontend renders observed results and can reload durable scan state from SQLite-backed APIs.

## Intended repository layout

```text
Network-Ping-Scanner/
├── frontend/       # React application
│   ├── src/
│   └── package.json
├── backend/        # Python service
│   ├── app/
│   └── requirements.txt
├── database/       # SQLite schema/initialization support
├── docs/
├── scripts/
├── deployment/     # Local runtime and Vercel frontend configuration
├── README.md
└── AGENTS.md
```

This is the intended layout, not a statement that all listed paths already exist. Do not create missing paths as part of a documentation-only change.
