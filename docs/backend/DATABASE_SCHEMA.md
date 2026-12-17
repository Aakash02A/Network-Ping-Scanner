# MongoDB Data Model — Network Ping Scanner

**Status:** Proposed document architecture for the selected MongoDB backend. It is access-pattern driven and is not a table-for-collection translation. Final field validation and retention values remain implementation decisions.

## Principles

- Store UTC BSON dates; serialize as ISO-8601 UTC strings over JSON.
- Keep high-volume and independently paginated records separate. Do not embed every result/sample in one unbounded scan/device document.
- Embed only bounded values such as scan settings, a small report summary, or short event snapshots.
- Use stable ObjectId or UUID identifiers, explicit `schema_version`, unique/compound indexes, projection, cursor or bounded page reads.
- TTL indexes are optional and must only be added after retention is chosen and data deletion is disclosed.
- MongoDB deployment mode and backup/restore strategy are unresolved. Do not assume Atlas.

## Collections

### `networks`
Managed subnet profiles. Fields: `_id`, `name`, `network_address`, `cidr`, `ip_range`, `capacity`, `discovered_count`, `last_scan_at`, `stale`, `created_at`, `updated_at`, `schema_version`. Unique index on normalized `cidr`; text/search indexes as justified. A network profile is configuration, not proof that addresses were observed.

### `devices`
Latest known observed state per IPv4 address. Fields: `_id`, `ip`, `ip_numeric` (for numeric sorting), `hostname` and its observation time/source, `mac` and source where actually observed, `subnet`, optional `network_id`, latest `status`, `latency_ms`, `last_seen_at`, `last_checked_at`, `consecutive_timeouts`, bounded small history only if UI needs it, `created_at`, `updated_at`, `schema_version`. Unique index on `ip`; indexes on `network_id`, status, and numeric IP. Do not assert host identity from PTR or ICMP.

### `scans`
One scan lifecycle/summary document. Fields: `_id`, `target`, `target_type`, normalized bounds, lifecycle `status`, bounded config snapshot (`timeout_ms`, concurrency, PTR flag), `total_targets`, `scanned_count`, `responding_count`, `started_at`, `completed_at`, `duration_ms`, `error_summary`, timestamps and `schema_version`. Index `(started_at desc)`, `(status, started_at desc)`. Do not store the full target result set here.

### `scan_results`
One outcome per scan and target: `_id`, `scan_id`, `ip`, `outcome`, nullable `latency_ms`, nullable `hostname`, optional observed metadata, `checked_at`, bounded error code/message. Unique compound index `(scan_id, ip)`; indexes `(scan_id, ip_numeric)` and `(ip, checked_at desc)`. Paginate and cap reads.

### `probe_samples`
Time-series observations from scans/monitoring: `_id`, `device_id`/`ip`, optional `scan_id` or `monitor_session_id`, `checked_at`, `outcome`, nullable `latency_ms`, source and bounded error metadata. Index `(ip, checked_at desc)` and `(checked_at)`; consider MongoDB time-series collection only after deployment compatibility and retention are decided. Never keep an unbounded embedded sample array on devices.

### `monitor_sessions`
Current monitor configuration/lifecycle, normally one local active session: `_id`, `state`, selected target group/network/device selection, `interval_sec`, start/stop timestamps, next tick, last error, `schema_version`. Enforce a single-active-session rule in service logic. Persist and document restart semantics.

### `monitoring_events`
Bounded event history: `_id`, `ip`, `metric`, `severity`, `message`, event type, timestamp, optional related alert/sample IDs. Index `(timestamp desc)` and `(ip, timestamp desc)`. Apply explicit retention.

### `alerts`
Threshold/incidence records: `_id`, `code`, `severity`, description, `device_id`, `ip`, `trigger_rule`, `status`, `created_at`, `acknowledged_at`, `resolved_at`, note, `schema_version`. Index `(status, created_at desc)`, `(severity, created_at desc)`, `(ip, created_at desc)`.

### `reports`
Generated report snapshot: `_id`, name/type, optional `network_id`, requested date range, generated timestamp, summary metrics, bounded metadata and row count, status, `schema_version`. For large report rows, use separate `report_rows` documents keyed/indexed by `report_id`; otherwise only embed when strict row caps make size bounded. Index `(generated_at desc)` and `report_id` in row collection. Export values must be formula-injection safe.

### `system_settings`
Single configuration document keyed by stable `_id` such as `default`: scan defaults, monitor thresholds/defaults, PTR setting, schema version, update timestamp. Do not store backend URL credentials or secrets here.

## Relationships and consistency

References are identifiers (`scan_id`, `device_id`, `network_id`) rather than SQL foreign keys. Define service-level delete/update behavior. For example, deleting a network profile should not delete observed devices or scan history. Scan creation/status and summary updates should be idempotent where practical. Use Mongo transactions only when deployment topology supports them and there is a real multi-document atomicity need; otherwise document eventual/partial update semantics.

## Retention, backups and migration

Before continuous monitoring is enabled, choose sample/event retention, query windows, archival/export and backup/restore procedure. Apply TTL only to explicitly disposable history and explain that deletion is permanent. Use additive/versioned document migrations or startup migration tooling; preserve user data and never silently reset sample/real data. `POST /api/settings/reset` must not erase user observations; remove or redefine this prototype control before implementation.

## Key access patterns

- Device list: filter status/search/network; numeric IP sorting; bounded pagination.
- Scan history: filter by date/status/type; sort newest first.
- Scan detail/results: fetch one scan plus paged result documents.
- Time series: device/IP and timestamp range; bounded aggregation windows.
- Alerts/events/reports: newest-first paginated lists and detail lookup.
- Network profile lookup by CIDR and linked observed device counts.
