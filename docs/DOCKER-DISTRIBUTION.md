# Docker Image Distribution and Lifecycle Scripts

## Status

The GHCR publishing workflow and local lifecycle scripts are implemented in source. No image is published by this change: the workflow publishes only after a stable `vMAJOR.MINOR.PATCH` tag is pushed, its backend/frontend verification jobs pass, and the tag commit is reachable from `main`. The publish job builds and loads both images locally, verifies both version/latest tag pairs, and only then logs in and pushes. A first tagged release and public-pull test are still pending.

## Image names and tags

The Compose services use:

- `ghcr.io/aakash02a/network-ping-scanner-backend`
- `ghcr.io/aakash02a/network-ping-scanner-frontend`

The workflow publishes the version without the leading `v` (for example, tag `v1.2.3` publishes image tag `1.2.3`) and updates `latest`. Set `NPS_IMAGE_TAG` before running a lifecycle script to use a pinned release. If unset, Compose uses `latest`.

GitHub Packages are private by default. Before unauthenticated end-user pulls can work, the repository owner must make both published packages public in the GHCR package settings. Until then, users need an authorized `docker login ghcr.io`. The scripts never contain or request credentials.

## Windows

Run `CHECK-DOCKER.bat` to verify the Docker CLI, Compose v2, and a reachable Engine. The other launchers are `START.bat`, `STOP.bat`, and `UPDATE.bat`. They use Windows PowerShell and do not install Docker.

PowerShell 5.1 equivalents are available as `scripts/check-docker.ps1`, `scripts/start.ps1`, `scripts/stop.ps1`, and `scripts/update.ps1`.

## Linux and macOS

Run `sh scripts/check-docker.sh`, then `sh scripts/start.sh`, `sh scripts/stop.sh`, or `sh scripts/update.sh` from any working directory. Docker Engine/Desktop and the Compose v2 plugin must already be installed and running.

## Lifecycle behavior

- **Check:** confirms that `docker`, `docker compose`, and the Engine are available. It does not install dependencies.
- **Start:** pulls the selected image tags and starts both services with `docker compose up --detach --no-build`.
- **Stop:** runs `docker compose stop`. Containers and the named `network-ping-scanner-data` volume are retained.
- **Update:** pulls the selected image tags and applies them with `docker compose up --detach --no-build`.

The scripts do not run `docker compose down`, remove images or volumes, prune Docker resources, or build application images. Start/update leave the SQLite volume in place. Back up SQLite data before operational maintenance using the procedure in [DOCKER-DATA-BACKUP-RESTORE.md](DOCKER-DATA-BACKUP-RESTORE.md).

To pin a release in PowerShell:

```powershell
$env:NPS_IMAGE_TAG = '1.2.3'
.\START.bat
```

To pin a release in a POSIX shell:

```sh
NPS_IMAGE_TAG=1.2.3 sh scripts/start.sh
```

If a package is private, authenticate with `docker login ghcr.io` before running start/update. Do not put a token in a script, Compose file, or shell history.

## Publishing a release

The `.github/workflows/publish-images.yml` workflow runs backend tests, all frontend Node tests, TypeScript lint, and the frontend build on pull requests and pushes to `main`. A pushed stable version tag runs those same checks and must point to a commit reachable from `main`. It then builds both `linux/amd64` images locally with publishing disabled, verifies that both images have the same version and `latest` tags, and only then authenticates with the workflow's `GITHUB_TOKEN` under job-scoped `packages: write` permission. The workflow publishes version tags for both images before moving either `latest` tag. It does not publish on ordinary branch pushes or pull requests.

GHCR does not provide an atomic transaction across the two packages. A registry or network failure after publication starts can still leave one or more tags published while others fail. The workflow gates all publication on both successful builds and stops on a failed push; inspect the run and registry state before retrying a failed publication.

The release workflow's build-failure gate was checked locally: backend-build failure and frontend-build failure each leave login and publication ineligible; both successful builds make the four image/tag pushes eligible. A temporary Git repository also verified that the ancestry check accepts a commit reachable from `main` and rejects a side-branch-only commit. These structural and fixture checks do not replace an actual GitHub Actions run.

Create and push a stable version tag only after the corresponding source revision has been reviewed and merged. Publishing to GHCR and validating public package visibility require an actual release run and are not claimed as verified until that occurs.

## Verification limits

Script command flow can be tested with a mocked Docker CLI without changing any running deployment. The lifecycle scripts should not be run against an existing Compose deployment merely as a smoke test: they pull and start or stop the project services. Docker image publishing also requires a real authorized GitHub tag event and is not simulated locally. `actionlint` was unavailable in the local environment; no GitHub-hosted workflow run has yet validated the YAML and action execution end to end.
