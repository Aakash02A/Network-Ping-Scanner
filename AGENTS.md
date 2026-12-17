# AGENTS.md — Network Ping Scanner

## Project overview

Network Ping Scanner is a local network discovery and monitoring application. Its React + TypeScript frontend is built with Vite and Tailwind CSS and hosted on Vercel. The Python + FastAPI backend runs on the user's computer, performs scanning with asyncio, and persists local application data in SQLite. Vercel serves only the frontend; it does not host the backend or perform scans.

The hosted frontend can provide scanning functionality only when the user's browser can securely reach a locally running backend. Browser-to-localhost constraints are described in `docs/ARCHITECTURE_PROPOSAL.md`.

## Core workflow

For every development task:

1. Inspect the existing project and user changes.
2. Understand requirements and affected components.
3. Analyze dependencies and risks.
4. Prepare an implementation plan.
5. Implement only the requested scope.
6. Test the implementation.
7. Fix identified failures.
8. Verify final behavior.
9. Update relevant documentation.
10. Report completed work, test results, and remaining issues.

Keep the workflow: **Inspect → Analyze → Plan → Implement → Test → Verify → Report.** Never claim unverified functionality works.

## Intended project boundaries

```text
frontend/       React, TypeScript, Vite, Tailwind CSS UI
backend/        FastAPI routes, validation, services, scanner, local orchestration
database/       SQLite schema and initialization support
docs/           Architecture, specification, decisions, and roadmap
scripts/        Development and automation scripts
deployment/     Local runtime and Vercel frontend deployment configuration
```

This is the intended layout; do not create missing directories unless the requested implementation requires them. Keep frontend presentation/API communication separate from backend business logic. Network scanning belongs in the Python backend and must not depend on React, SQLite implementation details, or Vercel.

## Architecture and technology

- Frontend: React + TypeScript, Vite, Tailwind CSS; Recharts for charts when real data exists.
- Backend: Python, FastAPI, Pydantic, Uvicorn.
- Scanner: Python asyncio with bounded work, timeouts, cancellation, and platform-aware probe execution.
- Persistence: SQLite for local scan history, discovered devices, monitoring records, and relevant settings.
- Hosting: Vercel for the frontend only. The backend and database remain local.
- Prefer a modular monolith. Do not add microservices, cloud backend infrastructure, cloud databases, agents, synchronization, mandatory account features, or other services without explicit approval.

## Frontend rules

- Use reusable, focused components and typed API request/response models.
- Separate API access from presentation.
- Provide loading, empty, error, and success states.
- Ensure responsive, accessible layouts and consistent interaction patterns.
- Avoid unnecessary dependencies and do not present mock data as real measurements.
- Render charts and topology only from observed data; do not fabricate metrics or relationships.

## Backend rules

- Keep route handlers thin; put validation and business logic in services.
- Keep persistence behind clear repository or data-access boundaries where useful.
- Validate all requests server-side and use consistent errors and type hints.
- Avoid blocking the event loop. Bound tasks, target counts, concurrency, queues, and timeouts.
- Never expose secrets in responses or logs. Never execute arbitrary shell commands from frontend input.

## Network scanning rules

- Scan explicitly authorized targets only.
- Validate single IPv4 addresses, IP ranges, and CIDR networks.
- Apply configurable target, concurrency, and timeout limits; do not materialize unnecessarily large target/task lists.
- Distinguish `RESPONDING`, `NO_RESPONSE`, `PROBE_ERROR`, and `INVALID_TARGET`. No ICMP response is not proof that a device is offline; a successful ping does not prove service availability.
- Handle operating-system differences and cancellation safely. Keep scanner results independent from UI formatting.

## Localhost security

- Bind the local backend to loopback by default; do not expose it to the LAN by default.
- Allow only explicitly configured frontend origins. Validate origin/host and requests, including CORS preflights, and account for browser mixed-content and Private Network Access restrictions.
- Do not assume HTTPS pages can access localhost in every browser. Do not weaken origin checks or expose an unauthenticated local API to make Vercel integration appear to work.
- Protect state-changing requests against cross-site request forgery and DNS rebinding/host-header abuse. Apply safe request methods, content-type and input validation, rate and scan limits, and appropriate local access controls.

## Database rules

- SQLite is the local persistence technology. Do not introduce MongoDB, PostgreSQL, or a cloud database without explicit approval.
- Use explicit schema and migrations as needed, UTC timestamps, bounded/paginated reads, and a defined retention strategy for monitoring measurements.
- Keep database credentials out of source; SQLite requires no cloud credentials.
- Preserve user data during upgrades and never silently delete it during uninstall or migration.

## Testing and documentation

Every implemented feature needs appropriate automated tests. Cover frontend behavior and states, backend validation and errors, scanner target parsing/concurrency/timeouts/platform behavior, and SQLite persistence as applicable. Run relevant tests after meaningful implementation changes and document failures accurately.

Keep `README.md`, this file, and relevant `docs/` files aligned with implemented behavior. Clearly label planned features and unresolved decisions; do not describe plans as completed functionality.

## Scope and reporting

- Implement only the requested milestone and preserve existing user changes.
- Avoid unnecessary technologies, dependencies, services, and premature abstraction.
- Ask for clarification only when a critical decision cannot safely be inferred.
- After a milestone report functionality, files changed, architecture decisions, dependencies, tests/results, limitations, remaining work, and a recommended next step.

**Primary objective:** Build a reliable, maintainable, secure local network discovery and monitoring application with a Vercel-hosted frontend, local FastAPI scanner backend, and SQLite persistence.
