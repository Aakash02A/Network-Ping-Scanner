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
