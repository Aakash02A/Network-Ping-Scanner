# Network Ping Scanner

Network Ping Scanner is a local network discovery and monitoring application. The React + TypeScript frontend is built with Vite and planned for Vercel. A Python + FastAPI backend runs on the user's computer, performs authorized network scans, and stores application data in MongoDB. Vercel serves the frontend only; it does not run scans or host the backend/database.

The frontend currently contains sample data and simulated interactions. Backend/API integration is not implemented yet; planned features below are not claims of completion.

## Planned capabilities

- Scan authorized IPv4 addresses, inclusive ranges, and CIDR networks using ICMP.
- Show truthful scan progress, response status, latency, and errors.
- Retain discovered devices, scan history, monitoring observations, alerts, and relevant settings.
- Provide dashboard, device, network, history, availability, alert, analytics, report, and topology views as real data becomes available.

## Technology decisions

| Component | Technology |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| Backend API | Python, FastAPI, Pydantic, Uvicorn |
| Scanning | Python asyncio with bounded concurrency |
| Persistence | MongoDB (deployment mode unresolved) |
| Frontend hosting | Vercel, planned |

## Architecture

```text
Browser -> Vercel static React frontend
             | browser request to local loopback (security/browser policy applies)
             v
          Local FastAPI backend -> asyncio ICMP scanner -> authorized reachable targets
                    |
                    +-> MongoDB configured for the local runtime
```

The browser does not scan. The backend and database are not deployed to Vercel. See [architecture proposal](docs/ARCHITECTURE_PROPOSAL.md) for localhost security and MongoDB operating assumptions.

## Repository status

`frontend/` contains the React implementation. Draft API, data-model, implementation, and test specifications are grouped in `docs/backend/`; backend code is not yet present. See [readiness report](PROJECT_READINESS_REPORT.md) for the inspected status. The intended backend structure is documented in the [implementation guide](docs/backend/BACKEND_IMPLEMENTATION_GUIDE.md).

## Local development

Backend files and exact runtime versions are not yet present. The planned local flow is: start MongoDB on the user machine; create a Python virtual environment; install the future `backend/requirements.txt`; copy `backend/.env.example` to `backend/.env` and ensure the local file is gitignored; run `python -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000`. These commands are a target, not currently runnable. Keep the MongoDB URI out of source and frontend variables. Bind to `127.0.0.1` and configure exact origins (Vite development origin is `http://localhost:3000`; production/preview origins require explicit review). Browser access from HTTPS to localhost is not guaranteed in all browsers.

## Responsible use and limitations

- Scan only networks and devices you own or are authorized to assess.
- Backend scanning is limited to targets reachable from the machine running it.
- ICMP silence means no response to that probe, not proof of offline state. Ping success does not prove services are available.
- Ping behavior and permissions vary by operating system.
- Do not fabricate measurements or topology relationships.
- No cloud database, cloud scanning backend, accounts, agents, or synchronization are currently selected.

## Documentation

- [Project specification](docs/PROJECT_SPECIFICATION.md)
- [Architecture proposal](docs/ARCHITECTURE_PROPOSAL.md)
- [Technical decisions](docs/TECHNICAL_DECISIONS.md)
- [Rebuild roadmap](docs/REBUILD_ROADMAP.md)
- [Existing repository analysis](docs/EXISTING_REPOSITORY_ANALYSIS.md)
- [Frontend/backend API mapping](docs/backend/FRONTEND_API_MAPPING.md)
- [MongoDB data model](docs/backend/DATABASE_SCHEMA.md)
- [Backend API contract](docs/backend/BACKEND_API_DOCUMENTATION.md)
- [Backend implementation guide](docs/backend/BACKEND_IMPLEMENTATION_GUIDE.md)
- [API test plan](docs/backend/API_TEST_CASES.md)
- [OpenAPI draft](docs/backend/openapi.yaml)
- [Readiness report](PROJECT_READINESS_REPORT.md)


\n


\n