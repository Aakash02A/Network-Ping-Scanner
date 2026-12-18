# Network Ping Scanner

Network Ping Scanner is an open-source, beginner-friendly local network monitoring and scanning application. It is intended to help users explore network discovery, host availability, monitoring, and related networking concepts. Scan only networks you own or have permission to inspect.

## Current implementation status

The frontend UI milestone is complete for 11 pages. The source currently contains 12 page components/routes; the page not counted among the 11 completed pages has not been identified in project notes. The UI uses seeded sample data and simulated interactions; it does not perform real scans or call a backend. Some prototype preferences and sample records are stored in browser `localStorage`. Backend, API integration, Docker deployment, and end-to-end functionality are not implemented or verified.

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
  B -. optional future local persistence .-> D[(Local data volume or file)]
  V[Vercel optional frontend demo] --> W[Visitor browser]
  W -. browser-supported features only .-> W
  W -. no unrestricted private-LAN scan path .-> N
```

Docker Compose will orchestrate only the frontend and Python scanner/backend containers unless implementation evidence requires another service. MongoDB is not required. SQLite or another local storage approach may be considered if persistent scan history is needed, but neither backend persistence nor durable scan history is implemented in this checkout.

## Requirements and limitations

- **Planned:** local network scanning and monitoring through the Python engine, with bounded work and truthful probe outcomes.
- **Implemented:** frontend page layouts and prototype interactions backed by sample/local UI state only.
- **Future consideration:** optional persistent local scan history/settings; optional Vercel frontend demo.
- No mandatory login, registration, accounts, or cloud database.
- ICMP silence does not prove a host is offline, and ping success does not establish service availability.
- Platform networking differs: Linux host networking can expose the host network namespace; raw sockets may require `NET_RAW`; ARP discovery may require extra privileges/configuration. Docker Desktop on Windows/macOS runs Linux containers inside a VM and does not provide unrestricted access to physical host interfaces; ARP/Layer 2 discovery can be limited. ICMP and TCP behavior must be validated separately on each OS. Equivalent scanning across platforms must not be promised before testing.

## Development and user setup

Development now proceeds locally: run the frontend using the existing React + Vite setup while implementing/testing the Python backend and APIs, then integrate and test the full application locally. The frontend alone can be run for development using the instructions in [frontend README](frontend/README.md), which requires Node.js. This is a developer workflow, not the planned end-user Docker workflow. No complete local backend or Docker run procedure exists yet. Do not use `docker compose up --build` as the end-user startup path.

## Documentation

- [Frontend/API mapping draft](docs/FRONTEND_API_MAPPING.md)
