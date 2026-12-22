# Architecture

## Current system

The application has a React, TypeScript, and Vite frontend served by unprivileged Nginx, a Python FastAPI scanner/backend, and SQLite. Docker Compose runs exactly two application containers and a named persistent data volume; the volume is not a service. The browser calls FastAPI directly on loopback, without an Nginx API proxy.

```mermaid
flowchart LR
  B[Local browser] -->|127.0.0.1:3000| F[Frontend container: Nginx]
  B -->|127.0.0.1:8000 API + CORS| A[Scanner/backend container: FastAPI]
  A --> D[(SQLite in named volume)]
  A --> T[Authorized IPv4 targets]
```

The frontend production image builds with Node 24 and runs as UID 101 using `nginx/nginx-unprivileged:1-alpine3.24`. The backend uses `python:3.13-slim-bookworm`, Debian `iputils-ping`, and UID/GID 10001:10001. Compose binds both published ports to `127.0.0.1`. The backend's ping executable has file capability `cap_net_raw=ep`; Compose does not run privileged or add Docker capabilities. Configuration details and dated runtime evidence are in [DOCKER-GUIDE.md](DOCKER-GUIDE.md).

## Backend capabilities

The backend implements health, bounded IPv4 ICMP scans, SQLite scan history/results, device inventory, configured IPv4 networks and supported associations, monitoring sessions/targets/observations, availability calculations, and persisted local alerts. Scan task handles are process-local. Scan history is capped at 100 jobs. Monitoring observations have configurable age retention; interrupted sessions are marked failed and are not automatically resumed. Alerts remain after observation retention. See [DATABASE.md](DATABASE.md).

All 12 routed pages use existing APIs for their supported behavior. This does not imply every planned feature exists. Dashboard, Analytics, and Reports derive results from existing records; reports are not stored by an API. Topology shows configured logical associations only. Alerts use a fixed minimal rule and do not notify externally. Vercel is an optional frontend demonstration and cannot scan a visitor's private LAN without restriction.

## Data flow

The Scanner submits a validated target to the backend, which expands it within configured limits, schedules ICMP subprocess probes, and stores job/results. Successful scan observations can create/update devices and associations when they fall within configured network CIDRs. Monitoring runs in the backend against explicitly selected inventory devices and writes timestamped observations. Availability and summary pages calculate over retained observations; missing coverage and probe errors remain unknown.

## Platform boundaries

Runtime evidence exists for Windows 11 with Docker Desktop/Linux containers on WSL2, including source-built Compose and exact v0.1.0 GHCR images. Native Linux and macOS runtime behavior is unverified. Linux host networking can expose host namespace access; raw sockets may require `NET_RAW`; ARP may need extra privileges/configuration. Windows/macOS Docker Desktop runs a Linux VM and can limit physical interface and Layer 2 access. Validate ICMP and TCP separately per OS; equivalent behavior is not promised.
