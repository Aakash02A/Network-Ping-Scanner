# Architecture Proposal

## Decision

Build a local-first modular application with a React + TypeScript frontend (Vite, planned Vercel static hosting), a Python + FastAPI backend running on the user's computer, and MongoDB persistence. Vercel serves static assets only. The backend performs scans locally. MongoDB deployment mode (local service/container vs explicitly configured remote instance) remains an operational decision; no cloud service is assumed.

## System

```mermaid
flowchart LR
  U[User browser] --> V[Vercel React frontend]
  V -->|browser-mediated localhost request; origin/PNA policy| B[Loopback FastAPI backend]
  B --> S[Bounded asyncio scanner]
  S --> N[Authorized reachable IPv4 targets]
  B <--> M[(MongoDB configured for local runtime)]
```

Vercel cannot reach the user's localhost or execute scans. The browser and backend must run on the same computer for local scanning, and browser policy may block the connection.

## Boundaries

- **Frontend:** Existing 12 NOC views and shared components; typed HTTP API client separated from presentation. Replace sample values only as backend capabilities are connected. All charts and reports must derive from observations.
- **FastAPI backend:** REST boundary, Pydantic request/response validation, health/configuration, orchestration, and thin route handlers. Business rules live in services.
- **Scanner:** IPv4 target parsing, limits, bounded async probe scheduling, OS-aware ICMP execution, timeouts and cancellation; independent of UI and MongoDB.
- **MongoDB data access:** Repository layer manages indexes and versioned document shapes. Query design follows list/detail and history access patterns; no unbounded documents/arrays. Retain and paginate time-series observations.
- **Vercel:** Frontend assets only. Do not put backend credentials in the bundle or deploy scanner/database there.

## Document model direction

Use collections for `networks`, `devices`, `scans`, `scan_results`, `probe_samples`, `alerts`, `monitor_sessions`, `monitoring_events`, `reports`, and `system_settings`. Keep scan summaries separate from per-target results and probe samples; the latter are high-volume and queried by device/time. Embed only bounded snapshot/configuration subdocuments. Use unique indexes for network CIDR and device IP, compound indexes for scan/time/status queries, UTC BSON dates, and TTL only after retention is explicitly chosen. Detailed fields/indexes are in `backend/DATABASE_SCHEMA.md`.

## API and data flow

Use REST under `/api`, JSON envelopes `{success, data}` and `{success:false, error:{code,message,details?}}`, Pydantic models, bounded pagination/filter parameters, stable IDs, and UTC ISO-8601 JSON timestamps. FastAPI-generated OpenAPI is authoritative once implementation begins; `backend/openapi.yaml` is a reviewable draft. Long scans return `202` plus scan ID; status/results are polled with bounded pages. Routes call services, then repositories; scanner never imports database code.

## Vercel to local backend security

A Vercel HTTPS page calling `http://127.0.0.1` is subject to mixed-content rules, CORS, Private Network Access preflights/permissions, and browser-version behavior. HTTPS-to-localhost is not universally guaranteed. Validate supported browsers before claiming this flow works. Bind only to loopback by default; use exact allowlisted origins; validate Host/Origin and preflights; apply safe methods, content types, payload/scan/rate limits, CSRF and DNS-rebinding/host-header defenses. CORS is not authorization. Do not ship broad bearer credentials in public frontend assets or expose the API to the LAN as a workaround. If the hosted origin cannot securely connect, evaluate a locally served frontend or another reviewed connection flow.

## Local configuration and startup

The backend will read validated environment configuration for bind host/port, allowed origins, MongoDB URI/database, scan limits, and retention settings. Keep secrets in an ignored local env file or OS secret store. Bind host defaults to `127.0.0.1`; never use `0.0.0.0` by default. MongoDB connection failure should produce a clear degraded health/error state and must not silently fall back to volatile mock data. Exact versions, installation method, and commands remain open until a backend manifest and supported-platform policy are selected.

## Intended backend layout

```text
backend/
  app/
    main.py                 # FastAPI app and lifespan
    api/                    # routers and dependencies
    core/                   # config, errors, security, logging
    models/                 # Pydantic wire/document models
    db/                     # Mongo client, indexes, repositories
    repositories/            # persistence queries
    services/               # scan orchestration, devices, reports, monitor
    scanner/                # target parsing and probe drivers
  tests/
  requirements.txt          # or selected Python project manifest
```

Keep this as the intended layout; do not claim these files exist.

## Scanning and monitoring

Scanner states distinguish `RESPONDING`, `NO_RESPONSE`, `PROBE_ERROR`, and `INVALID_TARGET`; lifecycle distinguishes queued/running/completed/partial/cancelled/failed. Enforce target, concurrency, timeout, simultaneous scan, and result limits. Monitoring is a staged backend service with bounded interval/work, persisted timestamped samples, explicit retention and restart behavior. Availability/alerts/analytics are derived from samples with missing data distinguished from failures.

## Out of scope by default

No cloud scanner, hosted backend/database, accounts, login, user management, agents, synchronization, multi-tenancy, or microservices. Authentication is not justified by the current single-user loopback product UI. Reassess access controls if the listener becomes remotely reachable or product requirements change.

\n