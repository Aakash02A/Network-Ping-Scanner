# Project Roadmap

## Phase 1 — Milestone 1: Scan History Reliability

**Status:** Implemented; frontend verification passed. Backend tests were not executable in this environment because no Python runtime is available, so full milestone verification remains incomplete.

The Scan History page now constrains its active selection to visible records, binds probe results to the selected scan ID, ignores superseded history requests, and clears stale history when the history API fails. Focused selection and failure-path tests, frontend lint, and frontend build passed. Backend API and SQLite contracts were inspected and left unchanged.

## Phase 1 — Milestone 2: Live Monitor Reliability

**Status:** Implemented but not fully verified. Frontend tests, lint, and build passed. Backend tests and manual runtime verification remain pending because this environment has no Python runtime.

**Confirmed defects addressed:** changing sessions could leave the prior session's observations and metrics visible until polling; failed API refreshes retained stale session and target data; session creation refreshed using the previously selected session ID; response counts were based on only the 50-row observation history page; and deleting a target during an in-flight probe could make SQLite reject the stale target reference and fail the session.

**Fixes:** session refreshes now ignore superseded responses, clear stale data on selection changes and request failures, select a newly created session using its returned ID, source per-target outcome metrics from the existing `/api/monitoring/status` endpoint, and pair latest RTT with that successful observation's timestamp. Observation persistence now ignores a completed probe if its target was deleted while the probe was in flight, avoiding a scheduler-wide failure. No schema or response contract changed.

**Files changed for this milestone:** `frontend/src/pages/LiveMonitorPage.tsx`, `frontend/src/api/client.ts`, `backend/app/repositories/monitoring_repository.py`, `backend/tests/test_monitoring.py`, and `frontend/tests/live-monitor.test.mjs`.

**Automated verification:** 11 focused frontend tests passed; TypeScript lint passed; Vite production build passed with the existing `__dirname` config warning; `git diff --check` passed. The new backend in-flight target removal regression test and complete backend suite were attempted but could not execute because `python` is not installed or available on PATH. No runtime database or actual ICMP session was exercised in this milestone environment.

**Manual verification:** pending. Use the Live Monitor steps from the milestone report to create two sessions, monitor multiple devices, switch sessions, verify successes and failures against `monitoring_observations`, stop and wait beyond the interval, restart the backend, and compare persisted observation rows before and after restart.

**Remaining limitations:** UI behavior and real probe persistence have not been browser/runtime verified here. Monitoring tasks remain process-local and active sessions are marked failed after an unclean backend restart; restart continuity is not implemented.

## Phase 1 — Milestone 3: Availability Verification and Reliability

**Status:** Implemented but not fully verified. Availability frontend tests, TypeScript lint, production build, and `git diff --check` passed. Backend availability and full-suite tests could not execute because no Python runtime is installed or available on PATH. Manual API/SQLite verification is pending.

**Audit findings:** The existing backend calculation correctly counts response support as uptime, no-response support as confirmed downtime, and errors or uncovered time as unknown. It caps an observation's support at the configured interval and the next observation in the same session, merges concurrent session support without double-counting, and returns a null percentage when there is no known duration. The Availability page omitted inventory devices with no observations; its chart grouped rolling history buckets by exact timestamp strings even though each device's API request used a separately calculated rolling window; custom date controls treated local date values as UTC; and unbounded concurrent per-device API requests plus unsynchronized loads could cause request bursts or stale range results.

**Fixes:** The page now retains every inventory device in the selected view, combines equivalent history buckets by position, converts custom local calendar boundaries into UTC instants, loads device data in batches of eight, and ignores superseded requests. Existing backend calculations, API contracts, and SQLite schema were not changed. Historical observations for inventory-deleted devices remain preserved with nullable device references, but the current device-specific availability API cannot query them after deletion.

**Files changed for this milestone:** `frontend/src/pages/AvailabilityPage.tsx`, `frontend/src/pages/availabilityData.mjs`, `frontend/src/pages/availabilityData.d.mts`, `frontend/tests/availability.test.mjs`, and `backend/tests/test_availability.py`.

**Automated verification:** 5 Availability tests passed, including bucket alignment, local-date conversion, bounded loading, and source/API wiring. The same 5 tests passed with `TZ=Asia/Calcutta`. TypeScript lint passed; Vite production build passed with the existing `__dirname` config warning; `git diff --check` passed. The added persisted-observation backend integration test and the complete backend suite were attempted but could not start because the Python executable is unavailable.

**Manual verification:** pending. Use a Python-enabled local backend and actual inventory/monitoring sessions to compare Availability API responses with SQLite rows; verify successful, no-response, error, sparse, empty, custom-range, and refresh-failure cases. No live API response, persisted record, or actual ICMP result was collected during this milestone environment.

**Remaining limitations:** Browser rendering and full backend behavior are not runtime-verified. Availability still fetches every observation in the selected time window to calculate counts and latency details, so very large inventories or dense histories may require a future bounded aggregation API. Deleted inventory devices' retained rows cannot be shown in the device-based Availability table.
