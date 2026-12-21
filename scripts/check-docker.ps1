$ErrorActionPreference = 'Stop'

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    throw 'Docker CLI was not found. Install and start Docker Desktop or Docker Engine, then retry.'
}

Write-Host 'Checking Docker Compose v2...'
& docker compose version
if ($LASTEXITCODE -ne 0) {
    throw 'Docker Compose v2 is unavailable. This script does not install Docker.'
}

Write-Host 'Checking Docker Engine...'
& docker info --format '{{.ServerVersion}}'
if ($LASTEXITCODE -ne 0) {
    throw 'Docker Engine is not reachable. Start Docker Desktop or Docker Engine, then retry.'
}

Write-Host 'Docker CLI, Compose, and Engine are ready.'
