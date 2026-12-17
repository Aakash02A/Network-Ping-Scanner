# Network Ping Scanner — Project Specification

**Status:** Requirements for a product under development; they do not imply implementation is complete.

## 1. Purpose and boundaries

Build a local network discovery and monitoring application for people authorized to assess home, lab, or organizational networks. The frontend is React + TypeScript + Vite and is planned for Vercel static hosting. Python + FastAPI runs locally on the user's machine and performs probes. MongoDB is the selected persistence technology; local vs remote MongoDB operation remains unresolved, and no hosted database is assumed. Vercel does not execute scans or host the backend/database.

No cloud scanning, hosted backend, synchronization, agents, multi-tenant SaaS, microservices, or mandatory account features are in scope absent a new decision.

## 2. Initial goals

- Discover hosts that respond to ICMP over authorized IPv4 targets.
- Accept one IPv4 address, bounded inclusive range, or CIDR.
- Show honest status, progress, latency observations, and errors.
- Persist scan history and observed devices in MongoDB.
- Preserve the existing 12 NOC page areas: Dashboard, Network Scanner, Devices, Networks, Topology, Live Monitor, Availability, Alerts, Scan History, Analytics, Reports, Settings.
- Build safe scanning and persistence before monitoring and derived analytics.

## 3. Technology

| Area | Selection |
|---|---|
| Frontend | React + TypeScript, Vite, Tailwind CSS |
| Backend | Python + FastAPI + Pydantic + Uvicorn |
| Scan execution | Python asyncio with bounded work |
| Persistence | MongoDB; deployment mode to be decided |
| Hosting | Vercel frontend only, planned |

## 4. Responsibilities

Frontend provides presentation and typed API access; it does not scan or own persistent domain truth. The backend validates/authorizes local operations, orchestrates scans/monitoring, and owns persistence through repositories. Scanner logic is independent of React and MongoDB. MongoDB collections/document boundaries follow access patterns and volume, not SQL table imitation. See the architecture proposal and `backend/DATABASE_SCHEMA.md`.

## 5. Functional requirements

### Scanning

Accept IPv4 literals, valid IPv4 CIDRs, and inclusive ranges. Validate server-side and enforce target, timeout, concurrency, simultaneous-scan, request, and result limits. Do not create unbounded task lists/queues. Distinguish `RESPONDING`, `NO_RESPONSE`, `PROBE_ERROR`, `INVALID_TARGET`; no response is not proof offline. Keep scan lifecycle separate from host outcome. Record latency only when measured. Handle cancellation and OS-specific probe errors; never accept shell commands or executable paths from the UI.

### Devices, networks, and scan history

Store only observed device attributes, scan summaries, and per-target outcomes with UTC timestamps. Support the frontend's discovery, device, network profile, filtering/search, scan history, pagination, and export needs as implemented. Avoid implying unsupported identity or topology.

### Monitoring and derived features

Continuous monitoring, availability, alerts, analytics, reports, and topology are staged. Define scheduler bounds, restart semantics, sample retention, missing-data treatment, and alert transition rules before claiming these functions. Derived displays must use recorded observations and disclose inadequate data.

## 6. API and UI contract

Use REST under `/api`, JSON request/response models, consistent success/error envelopes, bounded pagination and filters, stable IDs, and UTC ISO-8601 timestamps. FastAPI OpenAPI becomes the implementation source of truth. Keep the current endpoint map as a UI needs inventory and validate every interaction against source before implementation. Existing frontend controls must not be removed; unimplemented states should be clearly unavailable/loading/empty/error rather than fake live data.

## 7. Localhost security and hosting

The user runs the backend on the same machine as the browser. Bind loopback only by default. Allow exact configured development and production origins; validate Host/Origin and supported CORS/PNA preflights; protect state-changing calls from CSRF, DNS rebinding and host-header abuse. CORS is not authentication. Do not embed broad secrets in Vercel assets or expose unauthenticated API to LAN. HTTPS-to-localhost behavior is browser-specific; verify a supported path and provide a reviewed local frontend fallback if needed. Vercel previews should not be implicitly trusted.

## 8. Authentication

The current frontend has no login, registration, profile, or user-management UI, and the intended service is local single-user/loopback. Login/JWT/RBAC is not an initial requirement. Revisit authentication or another local access mechanism if deployment becomes remotely reachable or product requirements change; origin checks alone are not authentication.

## 9. Non-functional requirements and limitations

Security: explicit authorized targets, safe validation, loopback default, bounded work, no arbitrary commands. Reliability: distinguish probe failure from no response and handle missing utilities/cancellation. Privacy: local storage by default; no implicit transfer to cloud. Maintainability: separate UI, API, services, scanner and persistence.

ICMP results are limited by routing/firewalls/host policies. Ping success does not establish service availability. Supported OS/browser matrix, scan limits, MongoDB install/deployment, retention, backup, and recovery policies remain unresolved.

## 10. Definition of done

Release requires real API integration, validated scans on supported systems, durable MongoDB history, honest statuses, safe browser-to-local access, observed-data-only metrics, relevant tests, and documented setup/limitations. Milestones may deliver less and must state that accurately.

\n