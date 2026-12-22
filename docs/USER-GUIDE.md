# User Guide

Network Ping Scanner runs locally and offers 12 routed modules. The Scanner sends bounded IPv4 ICMP probes through the backend. Other pages display saved inventory and monitoring evidence as described below. The project is licensed under MIT. Scan only networks you own or are authorized to inspect.

## Install and start

Install Docker Desktop on Windows/macOS or Docker Engine plus Compose v2 on Linux, and start the engine. Run `CHECK-DOCKER.bat` then `START.bat` on Windows, or `sh scripts/check-docker.sh` then `sh scripts/start.sh` on Linux/macOS. PowerShell 5.1 equivalents are in `scripts/*.ps1`. The lifecycle scripts use prebuilt GHCR images and do not install Docker or build images. Open <http://127.0.0.1:3000>. API docs are at <http://127.0.0.1:8000/docs>.

## Application modules

| Module | Implemented behavior and limits |
|---|---|
| Dashboard | Current device/network totals, scan and monitoring status, availability and alert summaries from existing APIs and retained records. No historical inventory snapshots. |
| Scanner | Starts and cancels bounded IPv4 ICMP scans for one IPv4 address, range, or CIDR; shows backend status and results. A missing reply is not proof of offline status. |
| Devices | Searches, filters, sorts, pages, shows history, and edits user name/description. Hostname, MAC, vendor, and device type are not inferred. |
| Networks | Manages configured IPv4 CIDR profiles and shows associated devices from successful scans. Profiles do not initiate scans. |
| Logical Topology | Groups devices by configured network associations. It is not physical network discovery. |
| Live Monitor | Manages backend monitoring sessions and explicitly selected inventory targets, and displays saved observations. Sessions interrupted by restart fail and are not automatically resumed. |
| Availability | Calculates uptime, confirmed non-response, unknown time, and coverage from retained observations. Errors and gaps are unknown. |
| Alerts | Shows persisted local events, with acknowledge and resolve actions. New unreachable events require three consecutive `no_response` observations for a session target. No external notifications. |
| Scan History | Lists retained scans and results and supports filters and exports. At most 100 scan jobs are retained. |
| Analytics | Aggregates current inventory, configured networks, retained scans and monitoring observations. It has no historical inventory snapshots. |
| Reports | Builds and exports report snapshots from available API records; reports are not persisted by a report API. |
| Settings | Supports the implemented browser preferences, API URL override, and defaults used by new scan/monitor sessions. It does not provide backend alert threshold controls or PTR lookup. |
| Global Search | Searches backend device and network APIs. |

## Troubleshooting

Run the Docker check script first. In the repository directory, use `docker compose ps` and `docker compose logs --tail 100` to inspect services. Confirm the UI and API are reachable at the loopback URLs above. The browser calls the API directly, so its configured API URL must be reachable from that browser and match the deployment CORS settings. `/api/health` reports API process health, not database integrity or target reachability. ICMP behavior depends on host networking, firewall, VPN, and platform; Linux and Docker Desktop capabilities differ.

## Backup and restore

SQLite resides in the `network-ping-scanner-data` Docker volume at `/data/scanner.sqlite3`. A volume is persistence, not a backup. Use the offline SQLite backup command and Compose workflow in [the Docker guide](DOCKER-GUIDE.md#backup-and-restore). Backups use SQLite's online backup API. Stop the backend before restore; restore validates the backup and creates a pre-restore safety snapshot. Keep backups outside the volume and retain the safety snapshot until application data is checked.

## Update

Optionally set `NPS_IMAGE_TAG` to a version without the leading `v`; otherwise scripts use `latest`. Run `UPDATE.bat` or `sh scripts/update.sh`. The update pulls and applies prebuilt images with `--no-build` and keeps the named data volume. Back up important data first.

## Safe uninstallation

Stop the services with `STOP.bat` or `sh scripts/stop.sh`. These commands retain containers and data. To remove the application containers, use `docker compose down`; this leaves the named volume unless `--volumes` is explicitly supplied. Keep or back up `network-ping-scanner-data` if you may need the data. To erase application data, first confirm a backup or that it is no longer needed, then explicitly remove that named volume with Docker. Do not use `docker compose down --volumes` if you need to preserve data. Remove downloaded images separately if desired; image removal does not erase the SQLite volume.
