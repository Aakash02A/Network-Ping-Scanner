# Docker SQLite Backup and Restore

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
