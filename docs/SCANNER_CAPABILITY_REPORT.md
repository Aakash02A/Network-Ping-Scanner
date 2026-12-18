# Scanner Source Status

**Status:** The original Python scanner source is permanently unavailable, per project decision (2026-12-18); the new Milestone 1 scanner was implemented from scratch under `backend/app/scanner/`. There is no CLI command in the new milestone. Its API, target formats, probe method, concurrency, timeout, outcomes and limitations are documented in [backend README](../backend/README.md). The new scanner has not been executed in this environment because no Python runtime is available.

The frontend's single-IP, IPv4 range, CIDR, timeout, concurrency, PTR, progress, pause, cancel, CSV/JSON, MAC, and topology UI remain product expectations. Milestone 1 implements single IPv4, inclusive IPv4 range, and CIDR ICMP scan jobs with status/results/cancel. PTR, pause, CSV/JSON export, MAC, topology and monitoring are not implemented. New-engine safety and extension requirements are documented in [Backend Implementation Blueprint](BACKEND_IMPLEMENTATION_BLUEPRINT.md).

No scanner source was modified or implemented during this documentation update.
