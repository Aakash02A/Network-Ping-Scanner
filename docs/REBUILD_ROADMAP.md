# Rebuild Roadmap

This roadmap describes planned work, not completed features. Each milestone should be scoped, implemented, tested, verified, and documented before proceeding. The architecture is a local Python scanner backend with SQLite and a React frontend hosted on Vercel; no cloud backend or SaaS milestones are included.

## 1. Project foundation and environment setup

- Confirm supported Python and Node.js versions and development commands.
- Establish the intended `frontend/`, `backend/`, `database/`, `docs/`, `scripts/`, and `deployment/` boundaries as needed.
- Add configuration handling and safe local defaults; record exact setup instructions.
- Define API, scan result, and error contracts.
- **Verification:** clean environment setup, service/frontend startup checks, config validation.

## 2. Frontend foundation

- Set up React + TypeScript with Vite and Tailwind CSS.
- Establish app shell, navigation, responsive layout, typed API client boundary, and common loading/empty/error states.
- Keep operational pages clearly marked unavailable until connected to real backend data.
- **Verification:** frontend build and component behavior checks.

## 3. Backend foundation

- Set up FastAPI, Pydantic request/response models, service boundaries, error handling, and health/status endpoints.
- Bind to loopback by default and establish exact-origin configuration and safe host/origin validation.
- Record the browser localhost access model and supported development origins.
- **Verification:** API validation/error tests and loopback/origin configuration checks.

## 4. SQLite database design

- Define schema and migrations for scans, per-target results/devices, monitoring measurements, and relevant settings.
- Add UTC timestamps, indexes, bounded/paginated reads, transactions, and a retention plan.
- Keep persistence independent from scanner execution.
- **Verification:** repository tests, migrations, restart persistence, pagination, retention behavior.

## 5. Network scanner implementation

- Implement IPv4 address, inclusive range, and CIDR validation/generation.
- Enforce maximum target count and bounded asyncio concurrency.
- Add platform-aware ICMP probing, per-probe timeout, cancellation, and result normalization.
- Keep `RESPONDING`, `NO_RESPONSE`, `PROBE_ERROR`, and `INVALID_TARGET` distinct.
- **Verification:** parser boundaries, mocked probe outcomes, timeout, cancellation, concurrency, supported OS behavior.

## 6. Scanner API development

- Add APIs for starting scans, checking lifecycle/progress, cancelling scans, and retrieving paginated results.
- Validate every request server-side and enforce simultaneous scan, target, rate, and payload limits.
- Choose polling or a bounded event channel based on actual UI needs.
- **Verification:** API lifecycle, invalid/oversized requests, cancellation, restart/status semantics, resource limits.

## 7. Frontend and backend integration

- Connect scan configuration, backend availability checks, progress, results, and errors to real APIs.
- Implement localhost connection behavior for supported browser(s), with exact CORS/origin and PNA handling.
- Document that the backend must run on the user's computer and assess an appropriate fallback if Vercel origin access is blocked.
- **Verification:** browser integration tests/manual checks across the supported browser matrix; confirm rejected origins cannot start scans.

## 8. Dashboard and monitoring features

- Build dashboard, devices, networks, scan history, availability, alerts, analytics, reports, and settings incrementally.
- Implement continuous monitoring only after scheduler bounds, SQLite retention, and measurement semantics are defined.
- Add topology only when actual evidence supports displayed relationships.
- **Verification:** all cards/charts derive from stored observations, sparse-data handling, empty/loading/error states, no fabricated metrics.

## 9. Testing and error handling

- Expand scanner, API, SQLite, frontend, and integration coverage for implemented behavior.
- Handle operating-system differences, permission denial, missing ping utility, database errors, partial scans, and browser connection failures.
- Verify safe limits and that no ICMP response is not reported as confirmed offline.
- **Verification:** relevant automated suites and supported-platform manual checks pass; document remaining gaps.

## 10. Vercel deployment

- Configure Vercel to build and serve the frontend only.
- Configure production and preview origin policies deliberately; do not deploy the Python backend or SQLite database there.
- Verify hosted HTTPS frontend-to-localhost behavior and communicate required local backend setup to users.
- **Verification:** production build/deployment smoke checks and supported-browser localhost connection/security checks.

## 11. Documentation and release preparation

- Complete setup, local backend startup, Vercel frontend deployment, browser limitations, security, data retention, backup, and troubleshooting documentation.
- Review versioning, migrations, scan limits, accessibility, privacy, and release notes.
- Confirm implemented features are not described as planned work or vice versa.
- **Verification:** follow documented clean setup and release checklist; all known limitations are stated.

## Release gate

Release only the capabilities that are implemented and verified. The initial useful release should prioritize secure local scanning, truthful results, SQLite history, and clear frontend/backend setup. Do not add cloud backend, SaaS, agent, or synchronization phases without a new explicit architecture decision.
