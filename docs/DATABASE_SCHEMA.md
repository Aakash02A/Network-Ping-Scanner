# SQLite scan history schema

**Status:** Implemented in backend source. The database stores scan metadata and per-target probe outcomes only. It does not store inferred device identity, MAC addresses, topology, alerts, or monitoring samples.

## Location and lifecycle

The default database file is `backend/data/scanner.sqlite3`, resolved from the backend package location. Set `NETWORK_SCANNER_DATABASE_PATH` to choose another SQLite file. Absolute paths are recommended for service/container deployments; relative overrides resolve against the process working directory. The parent directory is created at backend startup. SQLite foreign-key enforcement and WAL journaling are enabled.

The database is initialized in FastAPI lifespan startup. Active asyncio task handles remain in memory. If the process restarts with a row in `queued`, `running`, or `cancelling`, startup changes it to `failed`, sets `fatal_error` to `interrupted_by_restart`, records completion time, and keeps all probe results written before interruption. This is an honest terminal record; the operation is not resumed.

## Tables

### `scans`

| Column | Meaning |
|---|---|
| `scan_id` | Opaque primary key returned by existing scan API |
| `target` | Canonical IPv4 address, range, or CIDR string |
| `status` | Existing scan lifecycle state |
| `total_targets` | Bounded target count |
| `timeout_ms`, `concurrency` | Effective scan configuration |
| `created_at`, `started_at`, `completed_at` | UTC ISO-8601 timestamps |
| `fatal_error` | Nullable internal terminal error code |

### `scan_results`

| Column | Meaning |
|---|---|
| `id` | Monotonic row identifier for result ordering |
| `scan_id` | Foreign key to `scans`, cascade deleted |
| `ip` | Probed IPv4 address; unique per scan |
| `outcome` | `response`, `no_response`, or `error` |
| `response_time_ms` | Nullable measured ICMP response time |
| `timestamp` | UTC probe completion timestamp |
| `error_code` | Nullable probe error code |

Indexes support newest-first scan listing, status/target filtering, and per-scan results retrieval.

## Repository bounds and API

The repository retains at most 100 scan records in the current process repository. When full, adding a scan evicts the oldest terminal record and its results; it does not evict active jobs. `GET /api/scans` returns newest-first summaries and supports bounded `limit` (1–100), `offset`, target substring `search`, and lifecycle `status` filters. Existing create, status, results, and cancellation contracts remain unchanged. The history page obtains detailed per-target outcomes through the existing results endpoint.

## Explicit limits

- This schema does not define general retention by age, backup, restore, or user deletion policy.
- Container volume configuration is not implemented; deployments must provide a writable mounted path before container use.
- The 100-record repository cap bounds retained history. A broader retention configuration is not implemented.
- SQLite persistence applies only to scanner history. Other frontend modules remain sample/local prototype data unless separately integrated.
