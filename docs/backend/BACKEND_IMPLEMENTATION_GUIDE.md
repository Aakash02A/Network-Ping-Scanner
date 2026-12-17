# Backend Implementation Guide

This is implementation guidance for the selected **Python + FastAPI + MongoDB** local backend. It complements the UI needs in `BACKEND_API_DOCUMENTATION.md`, the document design in `DATABASE_SCHEMA.md`, and the draft OpenAPI contract. The current frontend has no API integration; all documented calls are proposed.

## Backend structure

```text
backend/
  app/
    main.py                 # FastAPI app, lifespan/startup/shutdown
    api/
      router.py             # API router composition
      routes/               # health, scans, devices, networks, etc.
      dependencies.py       # shared validated dependencies
    core/
      config.py             # Pydantic settings, environment parsing
      errors.py             # stable error envelope/handlers
      security.py           # loopback/Host/Origin/CORS policy
      logging.py            # redacted structured logs
    models/                 # Pydantic request/response and document models
    db/
      client.py             # async Mongo client/lifespan
      indexes.py            # idempotent index creation
    repositories/           # bounded MongoDB queries and persistence
    services/               # use cases/orchestration
    scanner/
      targets.py            # ipaddress parsing and bounded enumeration
      runner.py             # bounded async scheduling/lifecycle
      drivers/              # platform-aware ping adapter and fake driver
  tests/                    # pytest + FastAPI TestClient/async client
  .env.example
  requirements.txt          # or selected Python project manifest
```

Keep routes thin; use services for validation beyond Pydantic shape constraints, state transitions and cross-collection workflows. Use repository methods for MongoDB access. Use the async MongoDB driver selected during implementation and manage one client through FastAPI lifespan. Do not block the event loop with synchronous database or subprocess work.

## Configuration and local startup

Use validated environment settings, for example:

```dotenv
APP_HOST=127.0.0.1
APP_PORT=8000
APP_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017
MONGODB_DATABASE=network_ping_scanner
ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
MAX_SCAN_TARGETS=256
MAX_CONCURRENCY=64
DEFAULT_TIMEOUT_MS=1000
```

These are illustrative values, not approved production limits. Store local secrets in an ignored backend `.env`; never put Mongo credentials in Vite variables or logs. For a development checkout after the backend files exist, the intended flow is: install/start a local MongoDB service; create a backend virtual environment; install the backend manifest; copy `backend/.env.example` to `backend/.env` and ensure the local file is gitignored; then run `python -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000`. These commands are planned and are not runnable in the current repository. Exact versions and MongoDB install method remain open. Startup should fail clearly or report unavailable health if MongoDB cannot connect; never silently switch to mock or in-memory domain data. Bind loopback only by default.

The backend should expose a health endpoint that separates API process status from MongoDB connectivity and scanner readiness. Avoid disclosing URI, credentials, filesystem paths or sensitive exception details.

## API conventions

- Prefix `/api`; use FastAPI/Pydantic and generated OpenAPI.
- JSON success: `{ "success": true, "data": ... }`; errors: `{ "success": false, "error": { "code": "...", "message": "...", "details": [] } }`.
- Validate path/query/body, content type, target size, pagination and date windows. Use stable error codes and appropriate HTTP status.
- Serialize stable IDs as strings and BSON dates as UTC ISO-8601 strings.
- Paginate lists and scan results. Do not return unbounded monitoring samples.
- Start scans with `202 Accepted` and a stable `scanId`; retrieve lifecycle/progress/results through polling. Re-evaluate pause/resume because the current UI/API contract may not require those controls to become a first-slice requirement.
- Do not introduce authentication endpoints/requirements; current UI is single-user and has no login flow. Protect local requests with loopback binding, exact origin/host checks and state-changing request protections.
- API mapping/OpenAPI are drafts until validated against each UI control and runtime/browser behavior.

## Scanner requirements

Use Python `ipaddress` for target normalization. Enforce target counts before enumeration; schedule bounded workers rather than one task per target. Use a fixed, trusted platform-aware probe implementation; never accept command paths/flags from requests. Apply per-probe timeout, cancellation, concurrency and simultaneous-scan bounds. Preserve the distinction between `RESPONDING`, `NO_RESPONSE`, `PROBE_ERROR`, and `INVALID_TARGET`. A no reply is not an offline claim. Persist structured outcomes independently from UI presentation.

## Monitoring and MongoDB

Continuous monitoring is a staged service, not a request handler loop. Bound selected targets, interval and work; define startup recovery, overlap behavior, stop/cancel behavior and error reporting. Persist samples separately from device summary documents. Define retention/indexes before enabling ongoing collection. Availability must distinguish missing windows from failed checks and disclose its measured interval. Generate alerts only on documented state transitions to avoid duplicate floods.

Use document boundaries and query patterns from `DATABASE_SCHEMA.md`; do not create unbounded arrays. Create indexes idempotently. Use transactions only if Mongo deployment supports them and a real atomicity requirement exists. Schema changes must preserve existing user data.

## Exports and test approach

Protect CSV exports against formula injection for values beginning with `=`, `+`, `-`, `@`, tab, or carriage return; use correct CSV quoting. Test service behavior with deterministic probe fakes and an isolated MongoDB test database or repository fakes. Use pytest and FastAPI test clients, not Jest/Supertest. See `API_TEST_CASES.md` for the adapted behavior matrix.

## Unresolved decisions

MongoDB local installation/container/remote mode, driver choice/version, supported Python/OS/browser versions, scan/monitor limits, retention and backup values, hosted Vercel-to-local access support, and first-release endpoint scope still require decisions. Do not infer them from old PostgreSQL examples or mock UI values.


