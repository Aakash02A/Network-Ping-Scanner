# Docker Architecture and Runtime Verification

**Status:** Backend and frontend Docker images and the root Compose deployment are implemented. Runtime verification passed on Windows 11 with Docker Desktop using Linux containers on WSL2. Native Linux Docker Engine and macOS Docker Desktop have not been runtime-tested.

## Implemented architecture

The local browser loads the static Vite build from Nginx and calls FastAPI directly through the loopback-published API port. There is no frontend API reverse proxy.

```mermaid
flowchart LR
  B[Local browser]
  F[Frontend container\nNginx static Vite build]
  API[Backend container\nFastAPI + iputils ping]
  V[(network-ping-scanner-data\n/data/scanner.sqlite3)]
  LAN[Authorized IPv4 targets]

  B -->|HTTP 127.0.0.1:3000| F
  B -->|API HTTP + CORS\n127.0.0.1:8000/api| API
  API -->|SQLite and WAL files| V
  API -->|ICMP probes, subject to host and network policy| LAN
```

| Service | Image build | Container user | Container port | Published host port | Health |
|---|---|---:|---:|---:|---|
| `frontend` | Node 24 build stage; `nginx/nginx-unprivileged:1-alpine3.24` runtime | UID 101 | 8080 | `127.0.0.1:3000` | No Docker health check is declared; HTTP requests to Nginx and the built assets returned 200. |
| `backend` | `python:3.13-slim-bookworm`, requirements, Debian `iputils-ping` | UID/GID 10001:10001 | 8000 | `127.0.0.1:8000` | Python standard-library request to `/api/health`; Compose reported healthy. |

The backend uses `NETWORK_SCANNER_DATABASE_PATH=/data/scanner.sqlite3`. Compose mounts the named volume `network-ping-scanner-data` at `/data`; SQLite's database, WAL, and shared-memory files are kept together there. The configured CORS origins are `http://127.0.0.1:3000` and `http://localhost:3000`.

The frontend build argument is `VITE_API_BASE_URL=http://127.0.0.1:8000`. Vite embeds this value in the production JavaScript. The browser must not use Compose DNS such as `backend:8000`. Settings can still apply the existing browser-side API URL override.

The frontend Nginx configuration serves static assets, returns 404 for missing file-like assets, and falls back to `index.html` for application paths. It does not proxy API calls.

## Runtime verification

Verified on **2026-12-20** with Windows 11, Docker Desktop, Linux containers on WSL2, Docker Engine 29.10.2, and Compose 5.8.1.

Commands run:

```powershell
docker compose config
docker compose build
docker compose up -d
docker compose ps
docker compose logs --tail 100
```

The backend suite reported **57 passed, 0 failed**, with one existing Starlette/httpx deprecation warning. Frontend Availability tests reported **5 passed, 0 failed**; TypeScript lint and the production build passed. The build emitted the existing Vite `__dirname` / future native config-loader warning. `git diff --check`, `docker compose config`, and `docker compose ps` passed.

Configuration and build passed. Compose started the backend and frontend. The backend reported healthy, both services had restart count 0, and the only published ports were loopback-bound as listed above.

HTTP checks:

- `GET http://127.0.0.1:3000/` returned HTTP 200 with the Vite HTML entry point.
- The referenced JavaScript and CSS assets returned HTTP 200.
- `GET http://127.0.0.1:8000/api/health` returned HTTP 200 with `{"status":"healthy","service":"network-ping-scanner-backend"}`.
- Headless Chrome rendered the Dashboard. It displayed `Across 1 configured networks` from the backend response. DevTools observed successful HTTP 200 requests to the device, network, scans, monitoring status, health, alerts, and observations APIs. No JavaScript exceptions or console errors were recorded.
- The frontend log contained an expected `/favicon.ico` 404; the image does not provide a favicon. Nginx also logged an informational read-only configuration notice from its standard entrypoint.

SQLite verification used one clearly labeled record created via the existing Networks API:

- Name: `P3-04 Compose Runtime Verification`
- CIDR: `192.0.2.0/24`
- ID: `8f6311d28ab34cf585c8ec9bda63f3dc`

The API returned HTTP 201 on creation and HTTP 200 on retrieval. `PRAGMA integrity_check` returned `ok` before and after a controlled backend restart. The same row remained in the API and SQLite after the restart. The persistent volume and record were retained.

The running Compose backend was also verified to run as UID/GID 10001:10001, with `privileged=false` and no Docker `CapAdd`. The `/usr/bin/ping` file capability is `cap_net_raw=ep`. Actual scanner API ICMP results for loopback and one authorized IPv4 target are recorded in [DOCKER-ICMP-COMPATIBILITY.md](DOCKER-ICMP-COMPATIBILITY.md).

## Security and operating boundaries

- Published frontend and backend ports are bound to `127.0.0.1`, not all host interfaces.
- Neither service is privileged; Compose adds no capabilities.
- The backend remains non-root. The packaged ping executable has its own `cap_net_raw=ep` file capability; this is distinct from Docker `CapAdd`.
- SQLite's named volume survives container restarts and replacement. It is not a backup. A temporary online snapshot and restore-copy check passed; see the limits below and the backup/restore guide.
- `/api/health` is an API-process health check, not a database integrity check or target-reachability test.
- The browser calls the backend directly, so the compiled API origin and CORS origins must match how the user opens the UI.
- The backend's active scan and monitoring task handles are process-local. Persisted records survive restart, but active monitoring does not automatically resume.
- The application has no mandatory authentication. Keep the published ports local unless a separate access-control design is added.
- The Compose file retains build definitions for development, and lifecycle scripts explicitly pull prebuilt images and use `--no-build`. The tag-triggered GHCR workflow and lifecycle scripts are implemented in source, but no release image publication or anonymous public pull has been verified. See [Docker distribution and lifecycle scripts](DOCKER-DISTRIBUTION.md).

The SQLite online-backup and copy-restore checks passed using temporary snapshots; the live named volume was left unchanged. The documented operator workflow is in [DOCKER-DATA-BACKUP-RESTORE.md](DOCKER-DATA-BACKUP-RESTORE.md). Its full in-place Compose restore sequence has not been executed. Existing isolated migration tests cover the pre-alert application schema and alert schema v1-to-v2, but no prior released database/image artifact was available for an end-to-end upgrade test. Backup/restore and migration evidence is therefore partial rather than release-complete.

## Platform verification status

| Platform | Status |
|---|---|
| Windows 11 + Docker Desktop + Linux containers/WSL2 | **Tested and passed** for API health, actual scanner API ICMP responses to the two targets in the companion document, frontend-to-backend Dashboard requests, and SQLite persistence after backend restart. |
| Native Linux + Docker Engine | **Not tested.** |
| macOS + Docker Desktop | **Not tested.** Docker Desktop uses a Linux VM; macOS Local Network permission and host firewall/VPN behavior still require testing. |

Docker Desktop's Linux VM networking means these Windows results do not establish behavior on native Linux or macOS. Host-native Windows ping is not evidence of container scanner behavior.

## P3 status

- **P3-01 architecture assessment:** completed.
- **P3-02 backend image and runtime:** implemented and verified; see the ICMP companion document for runtime probe evidence.
- **P3-03 frontend image and runtime:** implemented and verified for static assets, SPA fallback, missing assets, and embedded API URL.
- **P3-04 Compose runtime:** implemented and verified for startup, health, frontend-to-backend requests, loopback publication, SQLite integrity, and persistence after restart.
- **P3-05 ICMP compatibility:** actual scanner API response verified on Windows Docker Desktop/WSL2 only. Native Linux and macOS remain untested.
- **P3-06 persistence, migration, backup/restore:** SQLite online snapshot and restore to temporary copies passed; existing isolated migration tests passed. In-place Compose restore and upgrade from an actual prior release database remain unverified.
- **P3-07 distribution and lifecycle scripts:** workflow and PowerShell/POSIX scripts are implemented; first tagged GHCR publication, package visibility setup, and end-user pull/start verification remain pending.
- Full in-place Compose restore, schema upgrade from an actual prior-release database, and P3-07 release publication/onboarding checks remain pending.
