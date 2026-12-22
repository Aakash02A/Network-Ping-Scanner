# Docker Guide

This guide combines the deployment, published-image, lifecycle, backup/restore, and ICMP runtime records. User start/update/stop instructions are in [USER-GUIDE.md](USER-GUIDE.md).


---

<!-- merged from DOCKER-GUIDE.md -->

# Docker Architecture and Runtime Verification

**Status:** Backend and frontend Docker images and the root Compose deployment are implemented. Source-built deployment and exact `v0.1.0` release-image runtime verification passed on Windows 11 with Docker Desktop using Linux containers on WSL2. Native Linux Docker Engine and macOS Docker Desktop have not been runtime-tested.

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

The running Compose backend was also verified to run as UID/GID 10001:10001, with `privileged=false` and no Docker `CapAdd`. The `/usr/bin/ping` file capability is `cap_net_raw=ep`. Actual scanner API ICMP results for loopback and one authorized IPv4 target are recorded in [DOCKER-GUIDE.md](DOCKER-GUIDE.md).

## Exact v0.1.0 release-image runtime verification

Verified **2026-12-22** with the exact published references `ghcr.io/aakash02a/network-ping-scanner-backend:0.1.0` and `ghcr.io/aakash02a/network-ping-scanner-frontend:0.1.0`, without building either service. The registry pull reported the backend digest `sha256:7ef2720694f867d6c8c63ef2337b39e3951577c0c9b93cc281e27bbf8db1063a` and frontend digest `sha256:225424be7abab43ba3ff2f24773b8da94dbad82f71c8096b98803ee89823fd02`; both are Linux/amd64 and carry revision `bbb654f13cc62d980fcbe99f8f00360d15d5ca1e`, version `0.1.0`. Backend image user is `10001:10001`; frontend image user is `101`.

An external temporary Compose file used project `nps-release-verify`, host ports `127.0.0.1:18000` and `127.0.0.1:13000`, and the newly created volume `nps-release-verify-data`. No existing project volume was mounted. Both containers started; the backend became healthy and returned HTTP 200 from `/api/health`. Frontend `/`, its built JavaScript, and CSS returned HTTP 200. The built JavaScript contains the browser API default `http://127.0.0.1:8000` and does not use Compose service DNS. For this isolated test, the existing browser Settings override directed the frontend to port 18000.

Headless Chrome 159 rendered the Dashboard and Networks page from the published frontend. Browser DevTools recorded HTTP 200 responses from the published backend for `/api/networks`, `/api/devices`, `/api/scans`, `/api/monitoring/status`, `/api/health`, `/api/alerts`, and monitoring observations. The Networks page displayed the isolated record `NPS v0.1.0 release runtime verification` (`198.51.100.0/24`), and the Dashboard displayed one configured network. No uncaught JavaScript exceptions or console errors were recorded.

The same network record survived a controlled restart of only the isolated backend container. Read-only SQLite checks before and after restart returned `PRAGMA integrity_check = ok`. The backend ran as UID/GID 10001:10001, the frontend as UID 101, both had `privileged=false` and `CapAdd=null`, and ports were bound to loopback. No scan or monitoring probe was started. The existing `network-ping-scanner` containers and `network-ping-scanner-data` volume were not used or restarted. Isolated resource cleanup results are recorded in the current roadmap verification entry.

## Security and operating boundaries

- Published frontend and backend ports are bound to `127.0.0.1`, not all host interfaces.
- Neither service is privileged; Compose adds no capabilities.
- The backend remains non-root. The packaged ping executable has its own `cap_net_raw=ep` file capability; this is distinct from Docker `CapAdd`.
- SQLite's named volume survives container restarts and replacement. It is not a backup. A temporary online snapshot and restore-copy check passed; see the limits below and the backup/restore guide.
- `/api/health` is an API-process health check, not a database integrity check or target-reachability test.
- The browser calls the backend directly, so the compiled API origin and CORS origins must match how the user opens the UI.
- The backend's active scan and monitoring task handles are process-local. Persisted records survive restart, but active monitoring does not automatically resume.
- The application has no mandatory authentication. Keep the published ports local unless a separate access-control design is added.
- The Compose file retains build definitions for development, and lifecycle scripts explicitly pull prebuilt images and use `--no-build`. The `v0.1.0` tag completed the GHCR workflow; backend/frontend versioned and `latest` manifests were anonymously accessible, and the exact versioned images passed isolated runtime verification above. See [Docker distribution and lifecycle scripts](DOCKER-GUIDE.md).

The SQLite online-backup and copy-restore checks passed using temporary snapshots; the live named volume was left unchanged. The documented operator workflow is in [backup and restore](#backup-and-restore). Its full in-place Compose restore sequence has not been executed. Existing isolated migration tests cover the pre-alert application schema and alert schema v1-to-v2, but no prior released database/image artifact was available for an end-to-end upgrade test. Backup/restore and migration evidence is therefore partial rather than release-complete.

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
- **P3-07 distribution and lifecycle scripts:** the `v0.1.0` tagged workflow succeeded, both versioned images and both `latest` tags are published, anonymous manifest access was verified, and the exact versioned images passed isolated runtime verification above. Native Linux and macOS runtime remain untested.
- Full in-place Compose restore and schema upgrade from an actual prior-release database remain unverified. The exact v0.1.0 runtime check above used a disposable database and does not constitute a production-volume restore test.


---

<!-- merged from DOCKER-GUIDE.md -->

# Docker Image Distribution and Lifecycle Scripts

## Status

The GHCR publishing workflow and local lifecycle scripts are implemented. The `v0.1.0` tag triggered successful GitHub Actions workflow run `50843887739`; the published backend and frontend `0.1.0` and `latest` manifests were anonymously accessible, and exact versioned-image runtime passed on Windows 11 with Docker Desktop/Linux containers on WSL2. The tag points to commit `bbb654f`; current `main` is at a later UI/theme commit. Native Linux and macOS image runtime are not verified. No GitHub Release page was verified; the evidence is the Git tag, workflow run, and GHCR packages.

## Image names and tags

The Compose services use:

- `ghcr.io/aakash02a/network-ping-scanner-backend`
- `ghcr.io/aakash02a/network-ping-scanner-frontend`

The workflow publishes the version without the leading `v` (for example, tag `v1.2.3` publishes image tag `1.2.3`) and updates `latest`. Set `NPS_IMAGE_TAG` before running a lifecycle script to use a pinned release. If unset, Compose uses `latest`.

The `v0.1.0` backend and frontend package manifests were accessible anonymously, and `docker pull` for both exact `0.1.0` tags succeeded with the expected digests recorded in [DOCKER-GUIDE.md](DOCKER-GUIDE.md). Registry visibility can change; if an end user's pull is denied, check package visibility in GHCR or authenticate with `docker login ghcr.io`. The scripts never contain or request credentials.

## Windows

Run `CHECK-DOCKER.bat` to verify the Docker CLI, Compose v2, and a reachable Engine. The other launchers are `START.bat`, `STOP.bat`, and `UPDATE.bat`. They use Windows PowerShell and do not install Docker.

PowerShell 5.1 equivalents are available as `scripts/check-docker.ps1`, `scripts/start.ps1`, `scripts/stop.ps1`, and `scripts/update.ps1`.

## Linux and macOS

Run `sh scripts/check-docker.sh`, then `sh scripts/start.sh`, `sh scripts/stop.sh`, or `sh scripts/update.sh` from any working directory. Docker Engine/Desktop and the Compose v2 plugin must already be installed and running.

## Lifecycle behavior

- **Check:** confirms that `docker`, `docker compose`, and the Engine are available. It does not install dependencies.
- **Start:** pulls the selected image tags and starts both services with `docker compose up --detach --no-build`.
- **Stop:** runs `docker compose stop`. Containers and the named `network-ping-scanner-data` volume are retained.
- **Update:** pulls the selected image tags and applies them with `docker compose up --detach --no-build`.

The scripts do not run `docker compose down`, remove images or volumes, prune Docker resources, or build application images. Start/update leave the SQLite volume in place. Back up SQLite data before operational maintenance using the procedure in [backup and restore](#backup-and-restore).

To pin a release in PowerShell:

```powershell
$env:NPS_IMAGE_TAG = '1.2.3'
.\START.bat
```

To pin a release in a POSIX shell:

```sh
NPS_IMAGE_TAG=1.2.3 sh scripts/start.sh
```

If a package is private, authenticate with `docker login ghcr.io` before running start/update. Do not put a token in a script, Compose file, or shell history.

## Publishing a release

The `.github/workflows/publish-images.yml` workflow runs backend tests, all frontend Node tests, TypeScript lint, and the frontend build on pull requests and pushes to `main`. A pushed stable version tag runs those same checks and must point to a commit reachable from `main`. It then builds both `linux/amd64` images locally with publishing disabled, verifies that both images have the same version and `latest` tags, and only then authenticates with the workflow's `GITHUB_TOKEN` under job-scoped `packages: write` permission. The workflow publishes version tags for both images before moving either `latest` tag. It does not publish on ordinary branch pushes or pull requests.

GHCR does not provide an atomic transaction across the two packages. A registry or network failure after publication starts can still leave one or more tags published while others fail. The workflow gates all publication on both successful builds and stops on a failed push; inspect the run and registry state before retrying a failed publication.

The release workflow's build-failure gate was checked locally: backend-build failure and frontend-build failure each leave login and publication ineligible; both successful builds make the four image/tag pushes eligible. A temporary Git repository also verified that the ancestry check accepts a commit reachable from `main` and rejects a side-branch-only commit. These structural and fixture checks do not replace an actual GitHub Actions run.

For a future release, create and push a stable version tag only after the corresponding source revision has been reviewed and merged. The existing v0.1.0 run and isolated exact-image deployment are evidence for that release; native Linux/macOS and broader end-user onboarding checks remain unverified.

## Verification limits

Script command flow can be tested with a mocked Docker CLI without changing any running deployment. The lifecycle scripts should not be run against an existing Compose deployment merely as a smoke test: they pull and start or stop the project services. The v0.1.0 tag run validated the workflow on GitHub; local structural and mocked gate checks are additional evidence. `actionlint` was unavailable locally. Exact v0.1.0 image runtime evidence is in [DOCKER-GUIDE.md](DOCKER-GUIDE.md); it does not establish native Linux or macOS behavior.


---

<!-- merged from DOCKER-GUIDE.md#backup-and-restore -->

## Backup and Restore

**Status:** Implemented as an offline backend command. Isolated SQLite tests and disposable Docker-volume backup/restore/restart verification passed on Windows 11 with Docker Desktop Linux containers. The production Compose volume was not used for restore testing.

## Data location and safety

Compose stores the active SQLite database at `/data/scanner.sqlite3` in the named volume `network-ping-scanner-data`. The backend runs as UID/GID `10001:10001`. SQLite uses WAL mode; copying `scanner.sqlite3` with a file-copy command while the service runs can omit committed WAL content. Use the backend command below, which uses Python's standard-library SQLite online backup API.

The backup command writes a consistent snapshot to a host directory selected by the operator. It validates SQLite integrity, foreign-key consistency, and the expected core application tables. It refuses to overwrite an existing destination. The database and its source records are not changed by backup.

Restore must be run with the Compose backend service stopped. The command checks for an active SQLite writer and checkpoints the database before restore; the operator stop is still required because an idle backend process could begin a new write after a lock check. Restore validates the input before changing anything, stages and validates a second copy, and creates a unique pre-restore snapshot inside `/data`. SQLite's backup API writes the staged snapshot to the active database. If restore or post-restore validation fails, the command attempts to restore the safety snapshot and reports its location. The named volume is never removed or recreated.

Keep exported backups outside the Docker volume and protect them as application data. Do not restore a database produced by a newer application version into an older backend. Startup migrations are additive, but there is no end-to-end compatibility claim for every historical schema version.

## Create a backup (PowerShell)

Run from the directory containing `compose.yaml`. Change `$backupDir` to a host directory you control. The command uses an additional bind mount for the selected destination while retaining the Compose data volume at `/data`.

```powershell
$backupDir = Join-Path $env:USERPROFILE 'Network-Ping-Scanner-Backups'
New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backupName = "scanner-$stamp.sqlite3"
$hostBackup = Join-Path $backupDir $backupName
if (Test-Path -LiteralPath $hostBackup) { throw "Backup already exists: $hostBackup" }

docker compose run --rm --no-deps -T `
  --volume "${backupDir}:/backups" `
  backend python -m app.database_admin backup "/backups/$backupName"
if ($LASTEXITCODE -ne 0) { throw 'Backup failed; see the command output above.' }
Get-Item -LiteralPath $hostBackup
```

The command must print `Backup created and validated`. A backup created by this command is a standalone SQLite database file. Retain more than one copy when the data matters. The destination filesystem must support hard links for atomic no-overwrite publication; if it does not, backup creation fails without replacing an existing path.

## Restore a backup (PowerShell)

Restore replaces database contents. Confirm the backup path and application version first. The backend is stopped before the one-off command runs. The frontend may remain running, but API calls will fail until the backend is started again.

```powershell
$backupDir = Join-Path $env:USERPROFILE 'Network-Ping-Scanner-Backups'
$backupName = 'scanner-YYYYMMDD-HHMMSS.sqlite3' # Replace with the exact backup filename.
$hostBackup = Join-Path $backupDir $backupName
if (-not (Test-Path -LiteralPath $hostBackup -PathType Leaf)) { throw "Backup not found: $hostBackup" }

docker compose stop backend
if ($LASTEXITCODE -ne 0) { throw 'Could not stop the backend; restore was not started.' }

docker compose run --rm --no-deps -T `
  --volume "${backupDir}:/backups:ro" `
  backend python -m app.database_admin restore "/backups/$backupName"
if ($LASTEXITCODE -ne 0) {
  throw 'Restore reported failure. Keep the backend stopped and inspect the reported safety-backup path before proceeding.'
}

docker compose start backend
if ($LASTEXITCODE -ne 0) { throw 'Restore completed, but the backend did not start. Keep the safety snapshot.' }
docker compose ps
Invoke-WebRequest http://127.0.0.1:8000/api/health
```

On success, the command prints the path of a unique file such as `/data/scanner.sqlite3.pre-restore-<UTC timestamp>-<id>.sqlite3`. This previous-database snapshot remains inside the existing named volume. Keep it until the restored database has been checked through the application. If an external copy is needed, copy that file from the stopped Compose backend container with `docker cp` before removing anything. Do not delete the named volume or the snapshot as part of routine restore.

If the restore command fails, it leaves a validated safety snapshot and attempts rollback. Follow the exact error message; do not start the service until you know whether rollback succeeded. The tool does not automatically remove safety snapshots.

## Implemented command

From the backend directory, the command can also be run directly with the configured database path:

```powershell
.\.venv\Scripts\python.exe -m app.database_admin backup C:\path\to\new-backup.sqlite3
.\.venv\Scripts\python.exe -m app.database_admin restore C:\path\to\existing-backup.sqlite3
```

The restore command does not stop a local backend process automatically. Stop the backend first. If the SQLite database is locked by an active writer, restore refuses to continue. A restore on the Docker deployment must use the Compose commands above so the one-off backend container mounts the same named volume.

## Verification evidence and limits

On 2026-12-21, the isolated `backend/tests/test_database_admin.py` suite passed **8 tests** on Python 3.13.14 / Windows 11. The tests use temporary SQLite databases and cover committed WAL content, backup integrity, destination no-overwrite behavior, command dispatch, restoration of identifiable records, retention of a pre-restore snapshot, rejection of invalid, corrupt, and unrelated SQLite inputs, refusal during an active writer, simulated post-write restore failure with rollback, and database reopen after restore. No production database, container, image, or volume was modified by these tests.

**Disposable Docker runtime verification (2026-12-21):** Windows 11, Docker Desktop 4.103.0, Docker Engine 29.10.2, Compose 5.8.1, context `desktop-linux`. A uniquely tagged backend image was built from `./backend`; a disposable container used UID/GID `10001:10001`, `--network none`, no published ports, `privileged=false`, and no added capabilities. It mounted only a new disposable volume at `/data`; the production Compose volume was not mounted.

The application API created the identifiable network `P3-06A pre-backup fixture 95753c9fb4` (`192.0.2.0/24`, ID `6ae03df6d5014bda93a664670873d47d`, HTTP 201). No scan or monitoring probe was started. The implemented command `python -m app.database_admin backup /data/nps-p3-06a-backup-95753c9fb4.sqlite3` created a 225,280-byte backup. It passed `PRAGMA integrity_check = ok` and had zero foreign-key violations. A second API-created network, `P3-06A post-backup fixture 95753c9fb4` (`198.51.100.0/24`, ID `18c7ad1419ec4db4bc6b7af869cb6479`), was added after the backup.

The disposable app container was stopped. A one-off container using the same test image and data volume ran the implemented restore command. It reported success and created `/data/scanner.sqlite3.pre-restore-20261221T141511Z-48b6eeb0.sqlite3`. After restore, the API returned HTTP 200 and only the pre-backup network. The pre-restore safety copy passed integrity check and retained both network records. After an explicit `docker restart` of the application container, health returned to healthy; the API still returned only the pre-backup record and the restored database integrity check remained `ok`.

The exact disposable test container, data volume, and uniquely tagged test image were removed after verification. The existing Compose backend and frontend remained running and healthy on `127.0.0.1:8000` and `127.0.0.1:3000`. The existing `network-ping-scanner-data` volume retained its original identity and creation time; no writes were made to it. Other containers, images, networks, and volumes were left untouched. The runtime exercise used the current backend image, `/data` environment path, and disposable Docker volume via explicit Docker commands; the documented Compose one-off command with a host bind-mounted backup directory was not separately exercised. Native Linux and macOS runtime tests and an upgrade from a prior released database artifact have not been performed.


---

<!-- merged from DOCKER-GUIDE.md -->

# Docker ICMP Compatibility Runtime Verification

**Status:** Actual scanner API ICMP requests **passed** on Windows 11 + Docker Desktop + Linux containers on WSL2. This is not native Linux or macOS runtime evidence. No application source, Docker configuration, or schema was changed for this verification.

## Implementation and result classification

`backend/app/scanner/icmp.py` locates `ping` on `PATH` and launches it without a shell. A Linux Python process uses iputils arguments equivalent to `ping -n -c 1 -W <timeout-seconds> <IPv4>`; the scanner API rejects hostnames and accepts a single IPv4 target, range, or CIDR. Each request below used one single IPv4 address.

- Exit code zero becomes `response`; RTT is parsed from ping output, with elapsed process time as fallback.
- Exit code one or the outer timeout becomes `no_response`.
- Permission, executable, or other execution failures become `error` with an error code.
- A `no_response` result means no probe reply was received; it is not proof that the target is offline.

The API request schema is `POST /api/scans` with `target`, `timeout` in milliseconds, and `concurrency`. Creation returns HTTP 202 and a scan ID; `GET /api/scans/{scan_id}` reports completion, and `GET /api/scans/{scan_id}/results` returns each target's `outcome`, `response_time_ms`, and `error`.

## Runtime environment and container configuration

Verified on **2026-12-20**:

- Host: Windows 11.
- Runtime: Docker Desktop with Linux containers on WSL2; container logs identify the WSL2 Linux kernel.
- Docker Engine: 29.10.2; Compose: 5.8.1.
- Compose backend state: running and healthy.
- Runtime user: UID/GID `10001:10001`.
- `Privileged=false`; Docker `CapAdd=null`.
- `/usr/bin/ping` exists and reports file capability `cap_net_raw=ep`.
- Compose uses its default bridge network. No Docker capability was added for the tests.

The ping executable's file capability is distinct from Docker's `CapAdd`. The successful observations show that the current Compose configuration works on this host; they do not prove that the executable file capability can be removed or that every host/runtime behaves the same.

## Compose scanner API tests

Exactly one target was submitted per scan. Both used a 1000 ms timeout and concurrency 1. No subnet or other target was scanned.

### Test A â€” container loopback

Request:

```http
POST http://127.0.0.1:8000/api/scans
Content-Type: application/json

{"target":"127.0.0.1","timeout":1000,"concurrency":1}
```

Create response: HTTP **202 Accepted**.

```json
{"scan_id":"4c5288cbb3e14335903371673c1ec3a9","status":"queued","total_targets":1,"start_time":"2026-12-20T15:00:17.271880Z"}
```

Status request: `GET /api/scans/4c5288cbb3e14335903371673c1ec3a9`, HTTP **200**.

```json
{"scan_id":"4c5288cbb3e14335903371673c1ec3a9","target":"127.0.0.1","status":"completed","total_targets":1,"completed_targets":1,"responding_targets":1,"start_time":"2026-12-20T15:00:17.280593Z","completion_time":"2026-12-20T15:00:17.300286Z"}
```

Results request: `GET /api/scans/4c5288cbb3e14335903371673c1ec3a9/results`, HTTP **200**.

```json
{"scan_id":"4c5288cbb3e14335903371673c1ec3a9","status":"completed","results":[{"ip_address":"127.0.0.1","outcome":"response","response_time_ms":0.113,"timestamp":"2026-12-20T15:00:17.284436Z","error":null}]}
```

**Result: PASS.** The scanner reported `response`, with RTT **0.113 ms**, no error code, and no error message.

Backend log lines associated with this scan:

```text
backend-1 | INFO:     172.18.0.1:51100 - "POST /api/scans HTTP/1.1" 202 Accepted
backend-1 | INFO:     172.18.0.1:51108 - "GET /api/scans/4c5288cbb3e14335903371673c1ec3a9 HTTP/1.1" 200 OK
backend-1 | INFO:     172.18.0.1:51116 - "GET /api/scans/4c5288cbb3e14335903371673c1ec3a9/results HTTP/1.1" 200 OK
```

### Test B â€” authorized laptop IPv4

Request:

```http
POST http://127.0.0.1:8000/api/scans
Content-Type: application/json

{"target":"172.1.25.138","timeout":1000,"concurrency":1}
```

Create response: HTTP **202 Accepted**.

```json
{"scan_id":"349fb586fdcc4596811b4f790409f6ea","status":"queued","total_targets":1,"start_time":"2026-12-20T15:00:17.640488Z"}
```

Status request: `GET /api/scans/349fb586fdcc4596811b4f790409f6ea`, HTTP **200**.

```json
{"scan_id":"349fb586fdcc4596811b4f790409f6ea","target":"172.1.25.138","status":"completed","total_targets":1,"completed_targets":1,"responding_targets":1,"start_time":"2026-12-20T15:00:17.646301Z","completion_time":"2026-12-20T15:00:17.659132Z"}
```

Results request: `GET /api/scans/349fb586fdcc4596811b4f790409f6ea/results`, HTTP **200**.

```json
{"scan_id":"349fb586fdcc4596811b4f790409f6ea","status":"completed","results":[{"ip_address":"172.1.25.138","outcome":"response","response_time_ms":1.2,"timestamp":"2026-12-20T15:00:17.650793Z","error":null}]}
```

**Result: PASS.** The scanner reported `response`, with RTT **1.2 ms**, no error code, and no error message.

Backend log lines associated with this scan:

```text
backend-1 | INFO:     172.18.0.1:51124 - "POST /api/scans HTTP/1.1" 202 Accepted
backend-1 | INFO:     172.18.0.1:51126 - "GET /api/scans/349fb586fdcc4596811b4f790409f6ea HTTP/1.1" 200 OK
backend-1 | INFO:     172.18.0.1:51142 - "GET /api/scans/349fb586fdcc4596811b4f790409f6ea/results HTTP/1.1" 200 OK
```

## Classification coverage

| Outcome | Live API verification | Automated/source evidence |
|---|---|---|
| `response` | **PASS** for both loopback and the authorized IPv4 above. | Existing tests cover successful probe parsing. |
| `no_response` | **NOT TESTED live.** No authorized controlled no-reply target was provided; no unrelated address was probed. | Implemented for iputils return code 1 and outer timeout. Existing tests use mocked subprocess results. |
| `error` | **NOT TESTED live.** Neither allowed target produced a probe error. | Implemented for missing executable, permission denial, invalid target output, and execution failures. Existing tests use mocked subprocess results. |

The scanner API accepts IPv4 literals, not hostnames. Hostname-resolution classification is therefore not an API test case.

## Platform scope

| Host/runtime | Status |
|---|---|
| Windows 11 + Docker Desktop + Linux containers/WSL2 | **TESTED AND PASSED** for the two exact scanner API targets above. |
| Native Linux + Docker Engine | **NOT TESTED.** |
| macOS + Docker Desktop/Linux VM | **NOT TESTED.** |

Docker Desktop runs Linux containers through its Linux VM/networking layer. A successful host-native Windows ping is not evidence for container-originated ICMP. These results establish behavior only for this Docker Desktop/WSL2 environment and the two tested destinations. Routing, firewall, VPN, endpoint-security, target response policy, and Docker Desktop version can affect other environments. macOS Local Network permissions and native Linux routing/firewall behavior remain to be verified.

## Regression tests

Executed after the runtime checks on 2026-12-20:

- From `backend/`: `.\.venv\Scripts\python.exe -m pytest -v` â€” **57 passed, 0 failed**, exit code 0. One existing Starlette/httpx deprecation warning was reported.
- From `frontend/`: `npm.cmd run test:availability` â€” **5 passed, 0 failed**, exit code 0.
- `npm.cmd run lint` â€” exit code 0.
- `npm.cmd run build` â€” exit code 0; Vite emitted its existing `__dirname` / future native config-loader warning.
- `git diff --check` â€” exit code 0.
- `docker compose config` â€” exit code 0; `docker compose ps` showed the backend healthy and frontend running.

The existing ICMP unit tests mock subprocess behavior; they do not substitute for the two live API observations above.

## References

- [Docker Desktop networking](https://docs.docker.com/desktop/features/networking/)
- [Docker runtime capabilities](https://docs.docker.com/engine/containers/run/)
- [Docker Desktop macOS Local Network permission](https://docs.docker.com/desktop/setup/install/mac-permission-requirements/)
- [Linux `ping(8)`](https://man7.org/linux/man-pages/man8/ping.8.html)
