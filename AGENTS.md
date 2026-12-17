# AGENTS.md — Network Ping Scanner

## Project overview

Network Ping Scanner is a local network discovery and monitoring application. The frontend is React + TypeScript + Vite and is planned for Vercel static hosting. A Python + FastAPI modular backend runs on the user's machine, performs bounded network probes, and persists data in MongoDB. Vercel serves only the frontend; it does not run scans or host the local backend/database.

The browser must securely reach a locally running backend for scans. See `docs/ARCHITECTURE_PROPOSAL.md` for browser-to-localhost constraints. MongoDB is selected; its local installation/managed mode is not yet decided and must not silently become a cloud dependency.

## Core workflow

For every development task: inspect existing project and user changes; understand requirements and affected components; analyze dependencies and risks; plan; implement only requested scope; test; fix failures; verify; update relevant documentation; report completed work, tests, limitations, and next step. Never claim unverified functionality works.

## Intended boundaries

```text
frontend/       React, TypeScript, Vite UI and typed API client
backend/        FastAPI app, routes, validation, services, scanner, orchestration
                app/api, app/core, app/models, app/repositories, app/services
                app/scanner, app/db (MongoDB lifecycle/indexes)
docs/           Architecture, product/API/data decisions, roadmap
scripts/        Development and automation scripts
```

These are intended boundaries; do not create missing paths unless a task requires them. Keep presentation/API communication separate from business logic. Scanner code must not depend on React or MongoDB implementation details.

## Architecture and technology

- Frontend: React + TypeScript, Vite, Tailwind CSS; charts only from observed data.
- Backend: Python, FastAPI, Pydantic, Uvicorn.
- Scanner: Python asyncio with bounded work, timeouts, cancellation, and tested platform-aware probing.
- Persistence: MongoDB, with explicit collections, document boundaries, indexes, bounded queries, retention and backup strategy.
- Hosting: Vercel for the frontend only; backend and MongoDB remain outside Vercel.
- Prefer a local modular monolith. Do not add cloud scanning, mandatory accounts, agents, synchronization, or microservices without explicit approval.

## Frontend rules

Use focused reusable components and typed API models. Separate API access from presentation. Provide loading, empty, error, and success states. Do not present mock data as real measurements. Render charts/topology only from observed data; do not fabricate metrics or relationships. Preserve existing frontend functionality unless a task explicitly changes it.

## Backend rules

Keep routes thin; put validation/business logic in services and persistence behind repositories where useful. Validate requests server-side with consistent error shapes and type hints. Avoid blocking the event loop. Bound targets, concurrency, timeouts, queues, request sizes, and simultaneous work. Never expose secrets in responses/logs or execute arbitrary shell commands from frontend input.

## Network scanning rules

Scan explicitly authorized targets only. Validate IPv4 literals, ranges, and CIDRs. Distinguish `RESPONDING`, `NO_RESPONSE`, `PROBE_ERROR`, and `INVALID_TARGET`; no ICMP response does not prove a device is offline, and ping success does not prove service availability. Handle platform differences and cancellation safely. Keep results independent from UI formatting and persistence.

## Local API security

Bind to loopback by default. Allow only explicitly configured frontend origins; validate Host and Origin, requests, and supported CORS/Private Network Access preflights. Do not assume HTTPS pages can access localhost in every browser. CORS is not authentication. Protect state-changing operations against CSRF and DNS rebinding/host-header abuse. Do not weaken checks or expose an unauthenticated local API to the LAN to make Vercel integration work. Do not add login/authentication without a product requirement; revisit local access controls if exposure expands beyond loopback.

## MongoDB rules

MongoDB is the selected persistence technology. Design documents around access patterns rather than translating relational tables mechanically. Avoid unbounded arrays, use indexes and bounded/paginated reads, UTC timestamps, versioned document shapes, and defined monitoring retention. Preserve user data during upgrades and never silently delete it. Keep connection URIs/credentials out of source; do not assume MongoDB Atlas or another cloud service.

## Testing and documentation

Features need appropriate automated tests: frontend states, backend validation/errors, scanner parsing/concurrency/timeouts/platform behavior, and MongoDB persistence as applicable. Run relevant tests after meaningful changes and document failures accurately. Keep README, this file, and relevant docs aligned; distinguish planned from implemented behavior.

## Scope and reporting

Implement only the requested milestone and preserve user changes. Avoid unnecessary technologies and premature abstraction. Ask for clarification only for critical decisions that cannot safely be inferred. Report files changed, decisions, dependencies, tests/results, limitations, remaining work, and recommended next step.

**Primary objective:** Build a reliable, secure local network discovery/monitoring application with a Vercel-hosted React frontend, local FastAPI scanner backend, and MongoDB persistence.
