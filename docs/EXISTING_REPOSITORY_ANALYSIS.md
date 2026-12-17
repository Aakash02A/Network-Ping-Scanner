# Existing Repository Analysis

**Purpose:** Record the repository state observed during documentation review. This is an inventory, not a statement that planned application functionality exists.

## Current checkout

- Top-level entries include `frontend/`, `backend/`, `database/`, `scripts/`, `docs/`, `README.md`, `.gitignore`, and `AGENTS.md`.
- The currently present documentation includes the project specification, architecture proposal, technical decisions, rebuild roadmap, and this analysis.
- `docs/UI_UX_SPECIFICATION.md` is not present. The NOC-style dashboard direction and required page list are now captured in `PROJECT_SPECIFICATION.md` until a dedicated UI/UX document is created.
- No application source or package manifests were found during this documentation review. Do not infer that the intended folders contain a working frontend or backend.
- The working tree already had user changes before this documentation task: `README.md` modified, `async_ping_scanner.py` and `networkscanner.py` deleted, and `AGENTS.md`, `.gitignore`, and `docs/` untracked. These pre-existing application-file changes were preserved; no source files were modified by this task.

## Prior scanner notes

Earlier repository notes described three Python prototypes. Their recorded behavior is retained here only as historical context; the scripts are absent from the current working tree and are not treated as dependencies.

- A command-line prototype reportedly accepted CIDR, explicit IPv4 ranges, and individual addresses, expanded targets into a list, and used a worker pool around the system `ping` utility. The useful ideas were `ipaddress` parsing, bounded workers, structured results, optional reverse DNS, and CSV/JSON output. Concerns included unbounded target/future materialization, loose limit validation, platform-specific output parsing, and treating failures as offline.
- An asyncio prototype reportedly created a ping task per target and repeatedly refreshed results. It illustrated asynchronous subprocess use but did not bound task creation, and had weak error/cancellation handling.
- A simple prototype reportedly scanned hard-coded targets sequentially using `os.system`, had platform-specific redirection, and started work on import. Those patterns should not be reused.

These are historical observations rather than verification against files currently present. Scanner implementation should be designed and tested anew against the current requirements.

## Current architecture direction

The approved documentation direction is a local Python/FastAPI backend that executes bounded ICMP scanning, local SQLite persistence, and a React + TypeScript frontend hosted on Vercel. The browser must reach a backend running on the same computer for scanning; browser security policies may limit that path. Vercel does not run scans, host the backend, or host the SQLite database.

Prior documents proposed MongoDB, hosted APIs, cloud scans, SaaS accounts, local cloud agents, and synchronization. Those proposals are superseded and must not be used as current requirements.

## Retained scanner requirements

- Validate IPv4 literal, CIDR, and explicit range targets and enforce target caps.
- Bound asyncio work, concurrency, timeouts, and result delivery.
- Handle platform-specific ping behavior and cancellation.
- Distinguish responding, no response, probe error, and invalid target.
- Treat reverse DNS as optional enrichment if introduced; it is not device identity.
- Do not infer that ICMP silence means a device is offline.
- Store only observed data; do not fabricate device attributes, metrics, or topology relationships.

## Scope and confidence

This documentation review did not restore deleted scripts, add application files, or test application behavior. The current product structure and technical decisions are documented as intended architecture. Supported operating systems, browser compatibility for the hosted-to-local connection, scan limits, and retention values remain open and should be resolved through implementation evidence.
