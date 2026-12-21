$ErrorActionPreference = 'Stop'
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$ComposeFile = Join-Path $ProjectRoot 'compose.yaml'

& (Join-Path $PSScriptRoot 'check-docker.ps1')
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Push-Location $ProjectRoot
try {
    Write-Host 'Stopping Network Ping Scanner containers. Persistent volumes are preserved.'
    & docker compose --file $ComposeFile stop
    exit $LASTEXITCODE
}
finally {
    Pop-Location
}
