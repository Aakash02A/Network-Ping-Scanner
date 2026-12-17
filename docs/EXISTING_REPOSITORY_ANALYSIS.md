# Existing Repository Analysis

**Purpose:** Current repository inventory, not a claim that planned behavior is implemented.

## Checkout status

- Root includes `frontend/`, `docs/`, `AGENTS.md`, `README.md`, and project metadata. Directories `backend/`, `database/`, `scripts/`, `agents/`, and `DESIGN/` were present but empty during readiness inspection; `deployment/` was absent.
- `frontend/` contains a React/TypeScript/Vite NOC UI with 12 page views, shared components, mock data, design HTML, and six draft backend specification artifacts.
- There is no backend application or frontend HTTP API client. The pages use mock/local state and simulated behavior. See `PROJECT_READINESS_REPORT.md` for details.
- Existing scanner prototypes were previously described in historical notes but are not present in this checkout; do not treat them as dependencies.

## Current architecture direction

The selected direction is React + TypeScript + Vite, Python + FastAPI, and MongoDB, with the backend running on the user's computer and Vercel planned for static frontend hosting only. MongoDB's local deployment mode and supported browser-to-local connection path remain unresolved. There is no cloud scanning/API requirement.

## Retained requirements

- Validate IPv4 literal, CIDR, and inclusive range targets and enforce target caps.
- Bound async work, concurrency, timeouts, queues, progress, and result delivery.
- Handle platform-specific ping behavior and cancellation.
- Distinguish responding, no response, probe error, and invalid target. ICMP silence is not proof of offline state.
- Optional reverse DNS is enrichment, not identity; do not invent MAC/vendor/device/topology data.
- Persist only observed data; use bounded reads and explicit retention for monitoring.

## Documentation status

The six backend specification documents were originally authored around Node/Express/PostgreSQL/Prisma and have now been aligned to FastAPI/MongoDB. The frontend requirements and route/action inventory remain useful, but endpoint behavior remains proposed until the frontend API client and backend exist. Login/authentication is not part of the current product UI and should not be built without a new requirement.

Supported operating systems, scan limits, MongoDB deployment/backup/retention, local API access strategy, and monitoring semantics remain decisions for implementation evidence and product review.

\n