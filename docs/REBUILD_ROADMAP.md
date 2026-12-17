# Rebuild Roadmap

This roadmap describes planned work, not completed features. The selected architecture is React + TypeScript + Vite, Python + FastAPI, MongoDB, and a local backend with Vercel frontend hosting planned. No backend implementation is currently present.

## 1. Requirements and contract alignment

- Keep the 12 frontend page areas and validate documented actions against source.
- Confirm MongoDB local operating model, supported OS/browser matrix, API envelope/status vocabulary, and safety limits.
- Remove auth scope unless a product requirement justifies it.
- **Verification:** one authoritative initial API/data contract and documented open decisions.

## 2. Backend foundation

- Establish Python app/configuration, FastAPI lifespan, loopback startup, error handling, logging, and MongoDB connectivity/index initialization.
- Define exact allowed origins, Host/Origin checks, safe preflight behavior, and health reporting.
- **Verification:** startup/config/DB-down/error/security tests.

## 3. MongoDB persistence and safe scanner core

- Define versioned documents and indexes around scan/detail/time-series access patterns; establish bounded retention and backup policy.
- Implement IPv4/CIDR/range validation, target caps, bounded asyncio probes, timeout/cancellation and platform adapter.
- **Verification:** repository persistence/restart/pagination tests; parser/probe/concurrency/timeout/cancellation tests using deterministic probe fakes.

## 4. Scan lifecycle vertical slice

- Implement scan start, status/progress, bounded results, history and exports; persist scan summaries, results and observed devices.
- Start with bounded REST polling unless evidence requires a more complex event channel.
- **Verification:** lifecycle/error/restart/oversize tests and OpenAPI contract checks.

## 5. Frontend scanner integration

- Add typed API boundary and connect scanner UI states to real local backend; retain other pages until their backend slices exist.
- **Verification:** error/loading/empty/results states and supported browser localhost tests.

## 6. Inventory, networks and shared shell

- Add device/network CRUD/list/detail/search and connect corresponding UI views.
- **Verification:** filtering, pagination, persistence, and error handling.

## 7. Monitoring and derived views

- Define scheduler bounds, restart semantics, retention and alert rules before implementation.
- Add sample ingestion, monitoring status/events, availability, alerts, dashboard/analytics, reports and topology incrementally from observations.
- **Verification:** missing-data rules, no fabricated metrics/relationships, query bounds and retention.

## 8. Deployment and release hardening

- Configure Vercel for frontend assets only; verify production/preview origin policy and supported browser connection path.
- Document local Python/MongoDB setup, upgrades, backups, recovery, limits, and troubleshooting.
- **Verification:** clean setup, supported OS/browser checks, security and data recovery review.

## Release gate

Release only verified features. The first useful release prioritizes safe local scans, truthful statuses, persistent scan history, clear setup, and secure frontend-to-local connectivity. Do not add cloud backend, accounts, agents, or synchronization without a new architecture decision.
