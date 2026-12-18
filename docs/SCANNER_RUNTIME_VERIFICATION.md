# Scanner Runtime Verification — Milestone 3, Phase 1

**Date:** 2026-12-18  
**Scope:** Runtime verification of the existing FastAPI IPv4 ICMP scanner and source-level inspection of its React integration. No application source or API contracts were changed.  
**Result:** Backend/API/ICMP checks passed. Browser-level frontend verification is blocked because the browser automation host is unavailable.

## Verification summary

| Check | Status | Evidence |
|---|---|---|
| Python 3.13 environment | **PASS** | Existing interpreter was found at `C:\Users\aakas\AppData\Local\Python\pythoncore-3.13-64\python.exe`; `--version` returned Python 3.13.14. It was not on PATH. |
| FastAPI starts | **PASS** | Started Uvicorn from `backend/` on loopback port 8001 with the command below; startup completed. `GET /api/health` returned HTTP 200 and the expected healthy JSON. Server was stopped with Ctrl+C after the check. |
| Existing backend health at port 8000 | **PASS** | `GET http://127.0.0.1:8000/api/health` returned `{"status":"healthy","service":"network-ping-scanner-backend"}`. |
| Frontend local server and API URL | **PASS** | `GET http://localhost:3000/` returned HTTP 200. The Vite-served `src/api/client.ts` resolves `API_BASE_URL` to its default `http://127.0.0.1:8000`; only `.env.example` was present, with no `.env.local` override. |
| CORS for the frontend origin | **PASS** | Health response included `Access-Control-Allow-Origin: http://localhost:3000`. An OPTIONS preflight from that origin for POST/Content-Type returned HTTP 200 and allowed GET/POST/OPTIONS. |
| Single-host create/status/results and ICMP | **PASS** | Real request to `127.0.0.1` completed with `total_targets=1`, `completed_targets=1`, `responding_targets=1`; results contained `127.0.0.1`, `outcome=response`, `response_time_ms=1.0`, and `error=null`. Scan ID: `383f01cddbb94b52a0c041c1163dc92e`. |
| Local interface host scan | **PASS** | Scanned `172.1.25.81`, the IPv4 address assigned to the machine's Wi-Fi interface. It completed with one response and `response_time_ms=1.0`. This targeted the local machine's own assigned address; no other Wi-Fi/LAN hosts were scanned. Scan ID: `e15d6b2d03c44d0c8defe01ce9b40b96`. |
| Small CIDR expansion and outcomes | **PASS** | Real scan of `127.0.0.0/30` expanded to the two usable hosts. Status reported total/completed/responding `2/2/2`; results contained responses for `127.0.0.1` and `127.0.0.2`. Scan ID: `faf49d4c53bd40b88b8fcbb6c09cd0b7`. |
| Invalid target rejection | **PASS** | `POST /api/scans` with `{"target":"999.999.999.999"}` returned HTTP 422 with code `invalid_target` and message `Target is not a valid IP address`. |
| Progress/status counts | **PASS** | During the loopback cancellation scan, a live status read returned `running`, `completed_targets=3`, `responding_targets=3`, `total_targets=254`. Results at cancellation contained exactly three entries. |
| Cancellation | **PASS** | Started `127.0.0.0/24` with timeout 10000 ms and concurrency 1. The backend reported `running` after three probes; `POST /api/scans/{id}/cancel` returned terminal `cancelled`, `completed_targets=3`, and a completion timestamp. Results endpoint then returned status `cancelled` with three real probe results. Scan ID: `63406ddc76f94a31b55fbf2f65c01957`. |
| Backend automated tests | **PASS** | Python 3.13.14: `python -m pytest -q` from `backend/` — **22 passed in 1.19s**. |
| Frontend lint | **PASS** | `npm.cmd run lint` from `frontend/` — TypeScript completed without errors. |
| Frontend production build | **PASS** | `npm.cmd run build` from `frontend/` — Vite built successfully. Existing warning: `vite.config.ts` uses `__dirname`, which Vite's native config loader warns may be unsupported in a future default loader. |
| Scanner frontend health request in browser | **BLOCKED** | Source calls `scannerApi.health()` on Scanner page mount, but browser automation reported “The browser access host is unavailable.” The running page's actual browser network requests could not be observed. |
| Browser scan creation/progress/results/cancel display | **BLOCKED** | Backend scans were exercised directly over HTTP. The frontend source maps those endpoints, but no browser session was available to trigger the UI and compare rendered results with responses. |
| Browser API failure/error rendering | **BLOCKED** | Source has network/error handling and health warning states, but the UI could not be exercised to confirm visible messages. |
| Scanner mock fallback check | **PASS** | Source inspection: `NetworkScannerPage.tsx` imports `scannerApi` and backend result types; it does not import `mockData.ts` or `INITIAL_SCAN_RESULTS`. Empty/error states do not substitute sample scan rows. This is a source check, not a visual browser check. |
| Terminal polling cleanup and overlap guard | **PASS** | Source inspection: `NetworkScannerPage` returns early for terminal statuses, clears its timeout in effect cleanup, and uses `requestLock` to avoid overlapping status/results polls. Runtime polling could not be instrumented without browser access. |
| Frontend automated component tests | **NOT TESTED** | `frontend/package.json` has no test script or established test runner. No test framework/dependency was added. |

## Commands and requests executed

The Python 3.13 interpreter was invoked by its discovered absolute path because `python`, `python3`, and `py` are not on PATH:

```powershell
& 'C:\Users\aakas\AppData\Local\Python\pythoncore-3.13-64\python.exe' --version
& 'C:\Users\aakas\AppData\Local\Python\pythoncore-3.13-64\python.exe' -m pytest -q
```

Backend start check from `backend/` (temporary local port 8001):

```powershell
& 'C:\Users\aakas\AppData\Local\Python\pythoncore-3.13-64\python.exe' -m uvicorn app.main:app --host 127.0.0.1 --port 8001
curl.exe -i http://127.0.0.1:8001/api/health
```

The temporary Uvicorn process was stopped with Ctrl+C after its health check. The already-running backend on port 8000 was used for direct scan lifecycle checks. Representative request bodies:

```json
{"target":"127.0.0.1","timeout":1000,"concurrency":1}
{"target":"127.0.0.0/30","timeout":1000,"concurrency":2}
{"target":"999.999.999.999"}
{"target":"127.0.0.0/24","timeout":10000,"concurrency":1}
```

Frontend quality commands from `frontend/`:

```powershell
npm.cmd run lint
npm.cmd run build
```

Read-only frontend checks included `curl.exe http://localhost:3000/` and retrieval of `http://localhost:3000/src/api/client.ts`; health and CORS were read from port 8000. No mock response was injected and no scan result was generated by hand.

## Frontend integration findings

Source inspection of `frontend/src/api/client.ts` confirms centralized `VITE_API_BASE_URL` configuration (default `http://127.0.0.1:8000`) and functions for health, create, status, results, and cancel. `NetworkScannerPage.tsx`:

- calls health on mount and provides a retry action;
- creates scans with the actual backend request shape (`target`, `timeout`, `concurrency`);
- polls status and results every 1.5 seconds while active;
- derives the progress percentage from backend `completed_targets / total_targets`;
- renders real result entries and maps outcomes to Responding, No ICMP response, and Probe error;
- issues cancellation to the backend and refreshes status/results after the response;
- clears polling timers on effect cleanup and guards poll calls with `requestLock`;
- handles HTTP error envelopes and connection errors in its API client/UI state.

The local HTTP/CORS tests establish that the configured frontend origin can reach the backend. They do **not** establish that the open page sent those requests. Because browser access was unavailable, the direct backend results above cannot be compared with visible rows or UI counters. There was no browser-based confirmation of health-on-mount, scan button behavior, polling timing, visible cancellation confirmation, or visible error states.

## Limitations and remaining issues

- **Browser verification remains BLOCKED** by the unavailable computer-use browser host. To close this gap, open the Scanner page in a working browser session, observe its Network panel or backend request logs, start the authorized loopback scan, and compare status/results/cancel values.
- No other local Wi-Fi device was scanned. The test used the local machine's own assigned Wi-Fi address, so there was no need to probe a neighbor/device or guess at network authorization.
- ICMP capability was verified for the tested loopback/interface addresses on this Windows environment only. This does not establish behavior on Linux/macOS or through Docker Desktop networking.
- Scan jobs/results remain in backend memory. There is no history endpoint or persistence, and the Scanner page does not archive scans into the frontend's Scan History module.
- The Vite build warning is unrelated to scanner behavior and did not fail the build.
- No scanner/API bug blocked the direct backend tests. No code fix was made or proposed as necessary for those checks. Browser E2E remains the outstanding verification item.

## Files changed for this verification task

- Added `docs/SCANNER_RUNTIME_VERIFICATION.md`.

No application source, UI, backend contract, mock data, or existing file was modified by this verification task.

## Milestone 3 Phase 2 — SQLite and Scan History verification

**Date:** 2026-12-18. This section records checks after adding SQLite-backed scan history. The Phase 1 observations above remain a historical record of the earlier source state; this phase adds persistence and history behavior.

| Check | Status | Evidence |
|---|---|---|
| Backend test suite with Python 3.13.14 | **PASS** | Required the existing interpreter outside the default sandbox. `python -m pytest -q` from `backend/`: **27 passed in 1.57s**. Tests use temporary SQLite files. |
| SQLite initialization/schema | **PASS** | Backend test coverage initializes a temporary database and exercises the `scans` and `scan_results` tables and foreign-key-backed result retrieval. |
| Scan metadata and probe result persistence | **PASS** | Live HTTP scan of `127.0.0.1` against the updated app on port 8001 returned a completed scan with 1/1 target and one real ICMP `response` result. The backend was stopped and restarted with the same temporary database; history and the exact result remained available. |
| History API search/status/pagination/progress | **PASS** | Automated tests verify target/ID search, completed-status filtering, `limit`, `offset`, and incremental completed-target counts while a scan is running. Live HTTP `GET /api/scans?search=127.0.0.1&limit=10` returned the persisted loopback scan. Unsupported `status=bogus` returned HTTP 422. |
| Existing scanner response contract | **PASS** | Live cancellation response retained the existing status fields. Automated test asserts the exact existing cancellation response field set. Existing create/status/results/cancel tests also pass. |
| Cancellation persistence | **PASS** | Live `POST /api/scans/{id}/cancel` for authorized loopback `127.0.0.0/24` returned `cancelled` and the history list included it. The request cancelled before the first probe completed (0/254); a controlled cancellation test also passes. |
| Restart interruption state | **PASS** | Automated temporary-DB test seeds an active scan plus a persisted result, initializes a new repository, and confirms status becomes `failed`, error is `interrupted_by_restart`, and the prior result is preserved. |
| Frontend API source integration | **PASS** | `ScanHistoryPage.tsx` calls `scannerApi.listScans` and `getResults`; status/search/date/type filters, count cards, detail panel, and CSV/JSON exports derive from API records/results. No sample fallback is present on this page. |
| Frontend browser rendering against updated backend | **BLOCKED** | Browser automation host remains unavailable. The Vite page was not driven in a visible browser, so rendered history rows/metrics, result selection, export clicks, and error/retry appearance were not directly observed. |
| Frontend lint | **PASS** | `npm.cmd run lint` from `frontend/` (`tsc --noEmit`) passed after page/API integration. |
| Frontend build | **PASS** | `npm.cmd run build` from `frontend/` passed. Existing warning remains: Vite's native config loader warns about `__dirname` in `vite.config.ts`; this change did not touch that file. |
| Diff whitespace check | **PASS** | `git diff --check` passed after implementation. |

### Commands used for this phase

```powershell
# From backend, using the existing Python 3.13.14 interpreter
& 'C:\Users\aakas\AppData\Local\Python\pythoncore-3.13-64\python.exe' -m pytest -q
$env:NETWORK_SCANNER_DATABASE_PATH = Join-Path $env:TEMP 'nps-phase2-verification.sqlite3'
& 'C:\Users\aakas\AppData\Local\Python\pythoncore-3.13-64\python.exe' -m uvicorn app.main:app --host 127.0.0.1 --port 8001

# Frontend
npm.cmd run lint
npm.cmd run build
git diff --check
```

Live HTTP calls used only loopback targets and the temporary database. Backend tests verify persistence across repository initialization; the live stop/start check independently confirms a completed scan and its result survive process restart. No user network was scanned in this phase.

### Remaining verification limits

- Browser-driven Scan History verification is still blocked; this report distinguishes direct API verification and source inspection from visible frontend E2E.
- Persistent scan history is now implemented, but it does not populate Devices, Networks, Availability, Alerts, Analytics, or Reports. Those modules remain outside this phase.
- SQLite volume configuration, backup/restore, deletion, age-based retention, and deployment/container behavior are not implemented or verified.

## Milestone 4 — Device and Network inventory verification

**Date:** 2026-12-18. The checks below were performed after the inventory implementation and the CORS preflight fix for PATCH/DELETE.

| Check | Status | Evidence |
|---|---|---|
| Verbose backend suite | **PASS** | Python 3.13.14: `python -m pytest -v` — **34 passed in 2.64s**. Tests use temporary database files and include PATCH/DELETE CORS preflight checks. |
| Frontend lint/build | **PASS** | `npm.cmd run lint` passed. `npm.cmd run build` passed; existing Vite `__dirname` config-loader warning remains. |
| Schema compatibility | **PASS** | Automated test initializes inventory tables over an existing scan schema and verifies existing scan row/result data survives repeated initialization. |
| Health and existing scan API | **PASS** | Temporary updated backend returned healthy status. Real scan `127.0.0.1-127.0.0.3` completed with 3/3 responses; existing scan status/results routes returned completed status and three actual probe results. |
| Device list/detail/history and filter/page/sort | **PASS** | Live API returned 3 devices; status filter and first-seen sort worked, `limit=1, offset=1` returned the second page, and detail/history returned the selected device and its scan observation. |
| Device metadata update | **PASS** | `PATCH /api/devices/{id}` set a user-provided name/description. After backend restart, `GET /api/devices?search=Runtime` returned the metadata unchanged. |
| Network create/list/detail/update/delete | **PASS** | Created `127.0.0.0/8`, read it by ID, partially updated its description, created/deleted an isolated second profile, and confirmed only the retained profile remained. Automated tests verify invalid IPv6 CIDR rejection and duplicate canonical CIDR conflict. |
| Scan-to-inventory association | **PASS** | The three real loopback responders created three device rows and the configured `127.0.0.0/8` profile reported three associated devices. Device and network references remained after restart. |
| Restart persistence | **PASS** | Stopped and restarted the updated backend using the same temporary SQLite file. Scan history, three device records, the updated metadata, the network profile, and its three associations remained available. |
| Browser-rendered Devices/Networks verification | **BLOCKED** | The browser automation host was unavailable in this environment. Source/API/runtime checks do not establish that the open Vite page rendered or performed these actions. |
| User-configured database safety | **PASS** | Runtime verification used `%TEMP%\nps-milestone4-final.sqlite3`; automated tests use per-test `tmp_path` databases. The project default/user database was not targeted. |

### Runtime command

```powershell
$env:NETWORK_SCANNER_DATABASE_PATH = Join-Path $env:TEMP 'nps-milestone4-final.sqlite3'
& 'C:\Users\aakas\AppData\Local\Python\pythoncore-3.13-64\python.exe' -m uvicorn app.main:app --host 127.0.0.1 --port 8001
```

HTTP requests exercised health, profile creation, a real loopback scan, scan status/results, device list/detail/history, filters/pagination, device metadata PATCH, network detail/PATCH/DELETE, and post-restart persistence. No non-loopback target was scanned.

### Milestone 4 scope limits

- No reliable hostname, MAC address, vendor, device type, VLAN, or physical topology is inferred from ICMP.
- A no-response or probe error updates the latest observation for a known device but does not delete it or prove it is offline.
- The Networks UI previews at most 20 associated devices per profile; its device count is complete.
- Browser visual/interactivity checks remain blocked; they must be completed in an available browser before claiming browser E2E verification.
- Monitoring, alerts, availability, analytics, reports, authentication, and Docker volume configuration remain outside this milestone.
