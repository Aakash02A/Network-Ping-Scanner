# SQLite schema and persistence

**Status:** SQLite scan history, device inventory, networks, device-network associations, and monitoring observation history are implemented in backend source. This database does not infer device identity. `hostname`, `mac_address`, and `vendor` remain nullable and are not populated by ICMP.

## File and startup

`NETWORK_SCANNER_DATABASE_PATH` selects the SQLite file. If unset, the default is `backend/data/scanner.sqlite3`, resolved from the backend package location. The containing directory is created at FastAPI startup. Each connection enables foreign keys and uses a 10 second SQLite connection timeout; WAL journaling is enabled during scan schema initialization.

Startup initializes the existing `scans` and `scan_results` tables before the additive inventory tables. Initialization uses `CREATE TABLE/INDEX IF NOT EXISTS`, records inventory schema version 1, and checks/adds `devices.last_response_time_ms` and `devices.last_observed_at` if they are missing. It does not drop or rewrite scan history. A restart marks persisted queued/running/cancelling jobs failed with `interrupted_by_restart`; completed probe rows remain. Active asyncio task objects are memory-only.

Monitoring adds an independent `monitoring_schema` version marker (version 1) and creates its tables additively after device inventory initialization. Existing scan, device, and network rows are retained. A process restart changes persisted running monitoring sessions to failed with `last_error=interrupted_by_restart`; observations remain queryable and the session can be started again. Graceful backend shutdown stops active session tasks and records stopped state.

## Tables and relationships

### `scans` and `scan_results`

These existing tables retain the scan identifier, validated target, status/configuration/timestamps/error, and one result per IP per scan. `scan_results.scan_id` references `scans.scan_id` with cascade deletion; `(scan_id, ip)` is unique. Indexes cover creation time, status, target, and ordered per-scan results. The repository caps its in-process records at 100 and evicts the oldest terminal scan with its dependent results when full.

### `inventory_schema`

`version` is the migration marker primary key; `applied_at` is UTC ISO-8601. Current inventory schema marker is version 1. Inventory initialization is additive and idempotent; the two later device columns are conditionally added with `ALTER TABLE`.

### `devices`

| Column | Meaning |
|---|---|
| `device_id` | UUID-like opaque text primary key |
| `ip_address` | Observed IPv4; unique |
| `name`, `description` | User-editable nullable metadata |
| `hostname`, `mac_address`, `vendor` | Optional; currently not discovered/populated |
| `first_seen`, `last_seen` | Earliest/latest successful ICMP response timestamps |
| `last_successful_response`, `last_response_time_ms` | Most recent successful probe timestamp and measured RTT |
| `last_observed_at`, `observed_status` | Latest probe timestamp and outcome: `response`, `no_response`, or `probe_error` |
| `source_scan_id` | Most recent successful scan reference; set null if that scan is evicted |
| `created_at`, `updated_at` | Inventory row timestamps |

The IP index/unique constraint prevents duplicate devices. Status and first/last seen indexes support list filtering and sorting. A device is created only after an actual `response` outcome. No-response and probe-error outcomes update an existing device's latest observed status and append history; they do not delete it or assert it is offline.

### `device_observations`

Each observation includes `observation_id`, device/scan/result foreign keys, `outcome`, nullable `response_time_ms`, `observed_at`, and nullable `error_code`. Device/scan is unique, making scan processing idempotent. Device deletion cascades its inventory observations. Scan/result retention deletion cascades observations tied to that scan. Indexes cover device/time and scan.

### `networks`

`network_id` primary key; required `name`; canonical IPv4 `cidr` with a unique constraint; nullable `description`; `created_at` and `updated_at`. CIDR lookup is indexed. IPv4 CIDRs are validated and normalized with host bits cleared (`strict=False`). IPv6 and malformed CIDRs are rejected.

### `device_networks`

Joins device and network using a composite `(device_id, network_id)` primary key. It includes nullable `source_scan_id` and `associated_at`. Device/network deletes cascade to the association; scan eviction sets `source_scan_id` null while retaining a previously verified association. The association index starts with `network_id`.

Association is created only for an actual successful result when (1) its IP is inside the already validated scan target and (2) the IP is inside the configured network CIDR. Creating/updating a network rebuilds links from retained successful observations whose source scan target also contains that IP. Overlapping configured CIDRs may each contain a device; no unrelated profile is assigned.

### Monitoring tables

- `monitoring_sessions`: durable session name/configuration (`interval_seconds`, `timeout_ms`, `concurrency`), lifecycle timestamps/status, and restart/scheduler error code. Status is `running`, `stopped`, or `failed`; the asyncio task is process-local.
- `monitoring_targets`: explicitly selected inventory devices and their IP snapshot, enabled flag, and owning session. Session deletion cascades targets. Device deletion cascades targets.
- `monitoring_observations`: one real probe record per session/target/IP/cycle, with outcome (`response`, `no_response`, `error`), optional RTT and error code, and UTC observation time. The unique `(cycle_id,session_id,ip_address)` key prevents duplicate processing in a cycle. Session deletion removes its observations; target/device deletion sets historical target/device references null while preserving IP and observation.

Indexes support session/time, device/time, and outcome/time filters. Retention (`NPS_MONITORING_RETENTION_DAYS`, default 30, bounded 1–3650) deletes only old `monitoring_observations`; it never ages out scan history or inventory. A response means ICMP replied; `no_response` means only that no reply arrived in time; `error` means the probe could not be executed reliably. Probe errors are not downtime. Session interval is a delay after each cycle completes, so a new cycle never overlaps its previous cycle.

## Transaction and retention behavior

Scan metadata and each probe result are committed through SQLite transactions. Inventory processing for a terminal scan is one transaction and uses unique keys/upserts so repeated processing does not duplicate devices, associations, or observations. Device metadata changes, network profile mutations, and association rebuilding use transactions. Device deletion removes only inventory/observation/association rows; original scan rows/results are not deleted by that API. Network deletion removes its profile and association rows, not devices or scan history.

## Availability calculation

**Status: implemented in source** in `app/services/availability.py` and the monitoring API. Availability endpoints read retained monitoring observations; they do not persist derived values.

Each observation supports at most one configured session interval beginning at `observed_at`. The interval is shortened by the next observation for the same target in the same session and clipped to the requested range. `response` contributes uptime; `no_response` contributes confirmed non-response duration; `error` makes its supported portion unknown. Uncovered gaps and range portions before the first or after the last supported interval are unknown. With concurrent sessions, overlapping intervals are counted once using the most recently observed supported outcome. Availability percentage is uptime divided by uptime plus confirmed non-response; unknown time is excluded, and a range with no known time returns a null percentage. Coverage percentage is known duration divided by requested duration.

Presets are rolling 24 hours, 7 days, and 30 days ending at request time. Custom ranges require ISO-8601 start and end and are limited to 366 days. Historical buckets are clipped to the range: hourly for 24h, six-hourly for 7d, daily for 30d and custom ranges. A bucket's metrics use the same interval rules. Retention limits the evidence available, and no observation is inferred for absent rows or for periods before monitoring began.

The schema does not implement age-based retention, backup/restore, or an end-user data purge workflow. Container volume wiring is also not implemented; deployments must provide a writable persistent path.
