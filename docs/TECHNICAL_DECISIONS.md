# Technical Decisions

**Status:** Initial architecture selections; unresolved operational choices are listed below.

## Decision summary

| Area | Decision | Rationale |
|---|---|---|
| Frontend | React + TypeScript | Existing typed UI |
| Build | Vite | Static frontend workflow |
| Backend | Python + FastAPI | Local service, request validation, generated OpenAPI |
| Async scan work | Python asyncio | Bounded I/O concurrency and cancellation |
| Persistence | MongoDB | Selected document database for local application data |
| Hosting | Vercel frontend only, planned | Static UI hosting; no local scan execution |

## Backend and scanning

FastAPI/Pydantic define the HTTP boundary and validation; thin routers call services. Asyncio manages bounded I/O. Probe execution must use a tested platform-aware adapter and must not accept arbitrary commands. Scanner outcomes distinguish response, no response, probe error, and invalid input. A no-response result is not an offline determination.

## MongoDB

MongoDB is selected. Model access patterns directly: separate scan metadata from per-host results and high-volume timestamped probe samples; embed only bounded configuration/snapshot data. Use unique and compound indexes, UTC BSON dates, bounded cursor/pagination, versioned document shapes, and explicit retention/backup procedures. Avoid unbounded arrays, giant scan documents, and unbounded monitoring history. MongoDB deployment mode is not settled: do not assume Atlas or another cloud dependency; decide installation/local service/container and recovery behavior before backend setup is finalized.

This replaces the previous SQLite decision. The trade-off is that MongoDB adds service installation/configuration and a URI/credential surface compared with an embedded database. The product must clearly handle database unavailable states and preserve user data through upgrades.

## Vercel and localhost

Vercel serves static frontend assets, not FastAPI or MongoDB. The browser must reach the local service. HTTPS/mixed-content behavior, CORS, Private Network Access, permission prompts, and browser versions can block or alter localhost requests. Validate supported browsers. Require loopback bind, exact origin allowlists, Host/Origin checks, safe preflights, CSRF/DNS-rebinding defenses, and resource limits. CORS is not auth. Use local frontend serving as a possible reviewed fallback if hosted access is not reliable.

## Authentication

No login/authentication feature is selected: the current UI has no login screens, and the product is a local single-user tool. This does not remove the need for local API security. Reassess if LAN/remote access, multi-user operation, or other new requirements arise; do not add JWT/session machinery speculatively.

## Deferred choices

- MongoDB operating mode, supported versions, backup/restore and data directory policy.
- Python version and dependency manifest/tooling.
- Supported OSes and exact ping driver/permissions.
- Target, concurrency, timeout, rate, and simultaneous-scan limits.
- Scan lifecycle durability/recovery and polling interval.
- Monitoring restart behavior, retention and alert semantics.
- Exact local-origin strategy and browser support for Vercel HTTPS to localhost.
- Whether a local frontend fallback is required.

No deferred choice implies cloud scanning, cloud database, agents, or SaaS.
