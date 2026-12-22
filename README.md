# Network Ping Scanner

Network Ping Scanner is an open-source, beginner-friendly local network scanning and monitoring application. It helps users inspect configured networks and host availability. Scan only networks you own or have permission to inspect. The project is documented as MIT-licensed.

## Current implementation status

The repository contains 12 routed frontend pages. Dashboard, Scanner, Devices, Networks, Logical Topology, Live Monitor, Availability, Alerts, Scan History, Analytics, Reports, and supported Settings behavior use existing backend APIs for their implemented behavior. Shared Global Search also uses the device and network APIs. API integration does not mean every planned enterprise capability exists. See the [user guide](docs/USER-GUIDE.md) and [roadmap and verification record](docs/ROADMAP.md) for current scope and evidence.

The FastAPI backend performs bounded IPv4 ICMP scans and stores scan records/results, inventory, configured networks and supported associations, monitoring sessions/targets/observations, and alert events in SQLite. Scan history is capped at 100 jobs; monitoring observations follow configured retention. Monitoring tasks are process-local, so sessions interrupted by backend restart are marked failed and not resumed automatically; saved observations remain. Reports are generated from existing records but are not persisted by a report API. New unreachable alerts require three consecutive monitoring `no_response` observations for one target; errors and missing coverage do not imply an outage. Historical alert rows remain, and external notifications are not implemented. Hostnames, MAC addresses, vendors, device types, and physical topology are not inferred.

The local Docker Compose deployment runs a frontend container and scanner/backend container. The tag-triggered GHCR workflow successfully published the `0.1.0` and `latest` tags for both images. Anonymous manifest access and exact v0.1.0 image runtime were verified on Windows 11 with Docker Desktop/Linux containers on WSL2. Native Linux and macOS runtime remain untested; no GitHub Release page was verified.

## Agreed product direction

The intended end-user deployment is local Docker Compose using prebuilt GHCR images, so users do not need Python, Node.js, or image build tools. Docker must already be installed and running; project scripts do not install it.

Install and start Docker Desktop on Windows/macOS or Docker Engine with the Compose v2 plugin on Linux. Run `START.bat` on Windows or `sh scripts/start.sh` on Linux/macOS, then open <http://127.0.0.1:3000>. `STOP.bat` / `sh scripts/stop.sh` stop the services; `UPDATE.bat` / `sh scripts/update.sh` pull and apply the selected prebuilt image tag. `CHECK-DOCKER.bat` and `sh scripts/check-docker.sh` check that Docker and Compose are ready. PowerShell 5.1 implementations are in `scripts/*.ps1`. These scripts do not build images or remove volumes. See the [Docker guide](docs/DOCKER-GUIDE.md) for image names, tags, lifecycle behavior, and backup/restore. Normal users should not build images.

Vercel may host an optional frontend demonstration. A hosted browser cannot perform unrestricted scans of a visitor's private LAN and is not equivalent to local execution.

## Target architecture

```mermaid
flowchart LR
  U[User browser on local computer] --> F[Frontend container]
  F --> B[Python scanner/backend container]
  B --> N[Authorized reachable IPv4 targets]
  B --> D[(SQLite in persistent Docker volume)]
  V[Vercel optional frontend demo] --> W[Visitor browser]
  W -. browser-supported features only .-> W
  W -. no unrestricted private-LAN scan path .-> N
```

Docker Compose uses only the frontend and Python scanner/backend containers. SQLite is stored in the named `network-ping-scanner-data` volume at `/data/scanner.sqlite3`; MongoDB is not required. A persistent volume is not a backup. See the [database guide](docs/DATABASE.md) and [backup and restore guide](docs/DOCKER-GUIDE.md#backup-and-restore).

## Requirements and limitations

- **Implemented:** bounded IPv4 ICMP scanning; SQLite scan history, inventory, network profiles and supported associations; backend-managed monitoring and timestamped observations; availability calculations; supported API-backed page behavior and Global Search.
- **Implemented with limits:** Alerts are persisted local events under fixed rules scoped to monitoring targets. No external notification delivery is implemented.
- **Implemented with limits:** Topology shows logical groups from configured network/device associations. It is not physical discovery.
- **Implemented with limits:** Docker Compose deployment, non-root frontend/backend images, persistent SQLite volume, PowerShell 5.1 and POSIX lifecycle scripts, and a tag-triggered GHCR publishing workflow. Exact image runtime evidence is limited to Windows Docker Desktop/WSL2. Monitoring sessions interrupted by restart are not resumed automatically.
- **Future consideration:** additional discovery sources and historical inventory snapshots, if supported by a concrete product requirement.
- There is no mandatory login, registration, account system, or cloud database.
- ICMP silence does not prove a host is offline, and ping success does not establish service availability.
- Platform networking differs. Linux host networking can expose the host network namespace; raw sockets may require `NET_RAW`; ARP may need extra privileges/configuration. Docker Desktop on Windows/macOS uses a Linux VM and can limit physical-interface and Layer 2 access. Validate ICMP and TCP separately per OS; equivalent capability is not promised without tests.

## Local development

Development uses Vite for the frontend and FastAPI for the backend. See [Development](docs/DEVELOPMENT.md) for setup and checks. The shared API client defaults to `http://127.0.0.1:8000` via `VITE_API_BASE_URL`; the supported Settings preference can override the destination in browser local storage. For normal end-user deployment, use the [Docker guide](docs/DOCKER-GUIDE.md).

## Documentation

- [User guide](docs/USER-GUIDE.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Database schema and persistence behavior](docs/DATABASE.md)
- [Security and scanning boundaries](docs/SECURITY.md)
- [Docker deployment, distribution, and backup/restore](docs/DOCKER-GUIDE.md)
- [Development setup](docs/DEVELOPMENT.md)
- [Roadmap and verification evidence](docs/ROADMAP.md)
