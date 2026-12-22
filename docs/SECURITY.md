# Security

Network Ping Scanner is licensed under the MIT License. It is a local-first tool; scan only networks you own or have permission to inspect. There is no mandatory authentication or multi-tenant user system.

## Exposure and access

The standard Compose deployment publishes the frontend at `127.0.0.1:3000` and API at `127.0.0.1:8000`. Keep these ports local unless you add a separately designed access-control layer. The browser calls the API directly, with configured CORS origins. The health endpoint indicates API process health only. Do not treat it as a database integrity check.

## Scanner safety

The scanner accepts bounded IPv4 targets and applies target, concurrency, timeout, queue, and simultaneous-work limits in the backend. It launches the OS ping executable without a shell. ICMP response means a reply arrived; `no_response` means none arrived before the deadline, not that the host is offline. Probe errors are separate and do not establish downtime. Do not infer host identity or physical links from ICMP.

Linux host networking may expose the host network namespace; raw sockets may need `NET_RAW`; ARP may need additional privileges/configuration. Docker Desktop on Windows/macOS uses a Linux VM that limits access to physical interfaces and Layer 2. Validate ICMP and TCP separately on each OS; current Docker runtime evidence is Windows 11 + Docker Desktop/WSL2 only.

## Data and operations

SQLite contains scan records/results, inventory, configured networks/associations, monitoring data, and alert history. Scan jobs are capped at 100; monitoring observations follow configured retention. A Docker volume is not a backup. Use the offline backup/restore procedure in [DOCKER-GUIDE.md](DOCKER-GUIDE.md#backup-and-restore). Stop the backend before restoring and protect exported backups as application data.

The backend stores no inferred MAC, vendor, hostname, device type, or physical topology. Alert history is local; email, push, and other external delivery are not implemented. Deleting a device or network follows the documented SQLite cascade/preservation semantics in [DATABASE.md](DATABASE.md).

## Known boundaries

The optional hosted Vercel frontend cannot perform unrestricted scans of a visitor's private LAN and is not equivalent to local Docker use. Native Linux and macOS deployment behavior remains unverified. No MongoDB, cloud database, mandatory login, or external alert service is part of the deployment.
