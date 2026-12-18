# Persistence Decision — Network Ping Scanner

**Status:** No database is implemented. The previous MongoDB collection proposal was not supported by requirements and has been retired. The new [Backend Implementation Blueprint](BACKEND_IMPLEMENTATION_BLUEPRINT.md) concludes that persistence is optional for the first scan vertical slice but needed for the full frontend's cross-restart history, availability, analytics, events, profiles, and report-history behavior. SQLite is the recommended local candidate if that full behavior is required; this remains a proposal, not a selection or implementation.

## Current source state

- A new Python scanner/API exists in source under `backend/`, but it uses only in-memory scan job storage; no durable backend store exists.
- The frontend stores selected prototype state in browser `localStorage`; this is not backend persistence or verified scan history.
- No MongoDB or SQLite dependency is evidenced in source. UI copy referring to SQLite is prototype text.
- No Docker volume or database service is implemented.

## Requirement analysis

One-shot scans can initially run as bounded in-memory jobs. A process restart would lose their state/results. Device inventory can be reconstructed from retained scan results only if those results persist. Availability, analytics, alert history, reports, and cross-session scan history require timestamped records and a defined retention policy. The current UI implies those capabilities but does not establish the required retention, restart, backup, or storage behavior.

Before selecting storage, decide which data must survive application restart, retention duration/size, export and deletion expectations, backup/restore, interrupted-job behavior, and deployment volume location. If durable history is required for the local single-user application, evaluate a local SQLite database/file and bounded retention. Do not introduce MongoDB absent a demonstrated requirement. If persistence is deferred, label history/analytics as session-only or keep them unavailable rather than inventing durable behavior.

## Candidate records if persistence is approved

Keep initial design minimal and access-pattern driven: user-defined network profiles; scan job metadata; per-target scan outcomes; timestamped probe samples for monitoring; and alert/report snapshots only if product requirements retain them. Store UTC timestamps and explicit outcome/error codes; cap samples and query ranges. Do not persist synthetic host identity, inferred MACs, or fabricated topology. Define deletion and retention before adding automatic purging.

## API planning dependency

The proposed API and data needs are in the [Backend Implementation Blueprint](BACKEND_IMPLEMENTATION_BLUEPRINT.md). Endpoints for scan history, availability, analytics, monitoring events, alerts, and saved reports are conditional on persistence/retention being approved. No schema or database API is implemented.
