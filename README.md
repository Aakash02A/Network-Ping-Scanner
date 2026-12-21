# Network Ping Scanner

Network Ping Scanner is an open-source, beginner-friendly local network scanning and monitoring application. It helps users explore network discovery and host availability. Scan only networks you own or have permission to inspect.

## Current implementation status

The repository contains 12 routed frontend pages. All pages use existing backend APIs for their supported behavior: Dashboard, Network Scanner, Device Inventory, Managed Networks, Logical Subnet Topology, Live Monitor, Availability, Alerts, Scan History, Analytics, Reports, and supported Settings behavior. Shared Global Search also queries the existing device and network APIs. API integration does not mean every planned enterprise capability exists. See the [page integration audit](docs/FRONTEND_API_MAPPING.md) and [project roadmap](docs/PROJECT-ROADMAP.md) for milestone evidence and pending verification.

The FastAPI backend performs bounded IPv4 ICMP scans and persists scan records/results, inventory, configured network profiles and supported associations, monitoring sessions/targets/observations, availability inputs, and alert events in SQLite. Scan and monitoring history is bounded by retention; monitoring-observation retention does not remove alert records. Device hostnames, MAC addresses, vendors, device types, and physical topology are not inferred. Monitoring tasks are process-local; a running session interrupted by backend restart is marked failed, while its saved observations remain. Reports are generated from existing records but are not persisted by a report API. New alerts are generated only after three consecutive monitoring `no_response` observations; errors and missing coverage do not imply an outage. Historical alert rows are preserved, and no external notifications are implemented.

The local Docker Compose deployment and lifecycle scripts are implemented. The repository contains a GHCR publishing workflow, but no release images have been published yet; the first tagged release and public-pull verification remain pending.

## Agreed product direction

The intended end-user deployment is local Docker Compose with a frontend container and Python scanner/backend container. Published GHCR images are intended for normal users so they do not need Python, Node.js, or image build tools. Docker must already be installed and running; project scripts will not install Docker.

The user flow is to install and start Docker Desktop on Windows/macOS or Docker Engine on Linux, run `START.bat` on Windows or `sh scripts/start.sh` on Linux/macOS, and open the app at `http://127.0.0.1:3000`. `STOP.bat` / `sh scripts/stop.sh` stop the services; `UPDATE.bat` / `sh scripts/update.sh` pull and apply the selected prebuilt image tag. `CHECK-DOCKER.bat` and `sh scripts/check-docker.sh` check that Docker and Compose are ready. The PowerShell 5.1 implementations are in `scripts/*.ps1`. Scripts never build images, remove volumes, or install Docker. See [Docker distribution and lifecycle scripts](docs/DOCKER-DISTRIBUTION.md) for image names, tags, package visibility, and behavior. Normal users should not be instructed to build images.

Vercel may host an optional frontend demonstration. A hosted browser cannot perform unrestricted scans of a visitor's private LAN and is not equivalent to local execution.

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

Docker Compose orchestrates only the frontend and Python scanner/backend containers. The backend uses the persistent `network-ping-scanner-data` volume for SQLite at `/data/scanner.sqlite3`. MongoDB is not required. Backup and restore instructions are documented separately; a persistent volume is not itself a backup.

## Requirements and limitations

- **Implemented in source:** local bounded IPv4 ICMP scanning; SQLite scan history and device/network inventory; backend-managed monitoring sessions and timestamped observations; availability summaries and history from persisted observations; API-backed Scanner, Scan History, Devices, Networks, Live Monitor, Availability, Dashboard, Analytics, Reports, supported Settings behavior, and shared Global Search.
- **Implemented with limits:** Alerts use persisted monitoring-derived events, support filtering and acknowledgement/resolution, and appear in the Dashboard summary. Rules are fixed and scoped to a monitoring session target; external notifications are not implemented.
- **Implemented with limits:** Topology displays logical groups from configured network/device associations. It does not discover physical topology or infer devices and links.
- **Implemented with limits:** Docker Compose local deployment, non-root frontend/backend images, persistent SQLite volume, PowerShell 5.1 and POSIX lifecycle scripts, and a tag-triggered GHCR publishing workflow. First publication and public-pull verification remain pending. Monitoring sessions interrupted by process restart are marked failed rather than resumed. Alert rules have fixed thresholds and no external notification service.
- **Future consideration:** additional discovery sources and historical inventory snapshots, if supported by a concrete product requirement.
- No mandatory login, registration, accounts, or cloud database.
- ICMP silence does not prove a host is offline, and ping success does not establish service availability.
- Platform networking differs: Linux host networking can expose the host network namespace; raw sockets may require `NET_RAW`; ARP discovery may need extra privileges/configuration. Docker Desktop on Windows/macOS uses a Linux VM and can limit physical interface and Layer 2 access. Validate ICMP and TCP separately per OS; equivalent capability is not promised without tests.

## Local development

Development uses Vite for the frontend and FastAPI for the backend. Frontend instructions are in [frontend README](frontend/README.md); backend setup, API contracts, configuration, and tests are in [backend README](backend/README.md). The shared API client defaults to `http://127.0.0.1:8000` via `VITE_API_BASE_URL`; the supported Settings preference can override the destination in browser local storage. For the end-user Docker workflow, see [Docker distribution and lifecycle scripts](docs/DOCKER-DISTRIBUTION.md) and [Docker architecture](docs/DOCKER-ARCHITECTURE.md).

## Documentation

- [Frontend page and integration audit](docs/FRONTEND_API_MAPPING.md)
- [Mock-data and integration baseline audit](docs/MOCK_DATA_AND_INTEGRATION_AUDIT.md)
- [Project roadmap](docs/PROJECT-ROADMAP.md)
- [Backend implementation blueprint](docs/BACKEND_IMPLEMENTATION_BLUEPRINT.md) (future scope and architecture)
- [Scanner source status](docs/SCANNER_CAPABILITY_REPORT.md) (original source permanently unavailable; new engine status)
- [SQLite schema and persistence behavior](docs/DATABASE_SCHEMA.md)
- [Docker architecture and runtime verification](docs/DOCKER-ARCHITECTURE.md)
- [Docker image distribution and lifecycle scripts](docs/DOCKER-DISTRIBUTION.md)
- [SQLite backup and restore guide](docs/DOCKER-DATA-BACKUP-RESTORE.md)
- [Scanner and inventory runtime verification](docs/SCANNER_RUNTIME_VERIFICATION.md)
- [Backend setup and API](backend/README.md)
