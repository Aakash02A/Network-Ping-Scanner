$ErrorActionPreference = 'Stop'
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$ComposeFile = Join-Path $ProjectRoot 'compose.yaml'

& (Join-Path $PSScriptRoot 'check-docker.ps1')
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Push-Location $ProjectRoot
try {
    Write-Host 'Pulling the configured GHCR images...'
    & docker compose --file $ComposeFile pull
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Write-Host 'Starting Network Ping Scanner without building images...'
    & docker compose --file $ComposeFile up --detach --no-build
    exit $LASTEXITCODE
}
finally {
    Pop-Location
}
