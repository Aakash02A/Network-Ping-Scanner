# Network Ping Scanner

Network Ping Scanner is an open-source, beginner-friendly local network monitoring and scanning application. It is intended to help users explore network discovery, host availability, monitoring, and related networking concepts. Scan only networks you own or have permission to inspect.

## Current implementation status

The frontend UI milestone is reported complete for 11 pages. Source contains 12 page components/routes; the page not counted in the milestone is not identified. Scanner, Scan History, Devices, and Networks use FastAPI APIs. SQLite stores scan records/results, observed device inventory/history, network profiles, and supported device-network associations. Other modules retain sample data and simulated interactions. Device identity fields such as hostname, MAC, vendor, and type are not inferred. Docker deployment and full application integration remain unimplemented.

## Agreed product direction

The product is primarily a local Docker Compose application with a frontend container and a Python scanner/backend container. GHCR will host prebuilt images so normal users do not need Python, Node.js, or to build images. Docker must already be installed and running. Docker is not installed by the project scripts.

The planned user flow is to download a release/package, install and start Docker Desktop on Windows/macOS or Docker Engine on Linux, run the platform startup script, open the local app in a browser, and use stop/update scripts as provided. `START.bat`, `STOP.bat`, and `UPDATE.bat` on Windows and equivalent `.sh` scripts on Linux/macOS are planned only; none currently exists. The startup scripts will check Docker availability, pull published images from GHCR, and start Compose without asking normal users to build images. Exact commands, ports, image names, and configuration are not yet implemented or specified.

Vercel may host an optional frontend demonstration. A hosted browser page cannot perform unrestricted scans of a visitor's private LAN. The Vercel demo is not equivalent to the local Docker application; scanning capabilities must be described separately.

## Target architecture

```mermaid
flowchart LR
  U[User browser on local computer] --> F[Frontend container]
  F --> B[Python scanner/backend container]
  B --> N[Authorized reachable network targets]
  B --> D[(Local SQLite scans and inventory)]
  V[Vercel optional frontend demo] --> W[Visitor browser]
  W -. browser-supported features only .-> W
  W -. no unrestricted private-LAN scan path .-> N
```

Docker Compose will orchestrate only the frontend and Python scanner/backend containers unless implementation evidence requires another service. MongoDB is not required. The backend uses a local SQLite file for scan metadata and probe outcomes. Container volume wiring and backup/retention policy are not implemented.

## Requirements and limitations

- **Implemented in source:** local bounded IPv4 ICMP scans; SQLite scan history and device/network inventory; backend-managed monitoring sessions and timestamped observations; availability summaries and historical buckets from persisted monitoring observations; Scanner, Scan History, Devices, Networks, and Live Monitor API integration.
- **Planned:** alerts, reports, remaining frontend API integrations, and local deployment. Monitoring sessions stop at backend process shutdown; running sessions interrupted by an unclean restart are marked failed and their observations remain persisted.
- **Implemented:** frontend page layouts and prototype interactions backed by sample/local UI state only.
- **Future consideration:** persistence for settings and other product modules; optional Vercel frontend demo.
- No mandatory login, registration, accounts, or cloud database.
- ICMP silence does not prove a host is offline, and ping success does not establish service availability.
- Platform networking differs: Linux host networking can expose the host network namespace; raw sockets may require `NET_RAW`; ARP discovery may require extra privileges/configuration. Docker Desktop on Windows/macOS runs Linux containers inside a VM and does not provide unrestricted access to physical host interfaces; ARP/Layer 2 discovery can be limited. ICMP and TCP behavior must be validated separately on each OS. Equivalent scanning across platforms must not be promised before testing.

## Development and user setup

Development proceeds locally. Frontend-only instructions are in [frontend README](frontend/README.md); backend setup, API usage, CORS configuration, and pytest commands are in [backend README](backend/README.md). Scanner API configuration uses `VITE_API_BASE_URL` (default `http://127.0.0.1:8000`). The backend instructions require Python 3.11+. This developer workflow is not the planned end-user Docker workflow. Docker run instructions do not exist yet. Do not use `docker compose up --build` as the end-user startup path.

## Documentation

- [Frontend page and integration audit](docs/FRONTEND_API_MAPPING.md)
- [Mock-data and integration baseline audit](docs/MOCK_DATA_AND_INTEGRATION_AUDIT.md)
- [Backend implementation blueprint](docs/BACKEND_IMPLEMENTATION_BLUEPRINT.md) (future milestone scope and architecture)
- [Scanner source status](docs/SCANNER_CAPABILITY_REPORT.md) (original source permanently unavailable; new engine status)
- [SQLite schema and persistence behavior](docs/DATABASE_SCHEMA.md)
- [Scanner and inventory runtime verification](docs/SCANNER_RUNTIME_VERIFICATION.md)
- [Backend setup and API](backend/README.md)
- [Monitoring runtime architecture and schema](docs/DATABASE_SCHEMA.md)
