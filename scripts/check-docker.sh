#!/usr/bin/env sh
set -eu

if ! command -v docker >/dev/null 2>&1; then
  echo 'Docker CLI was not found. Install and start Docker Engine or Docker Desktop, then retry.' >&2
  exit 1
fi

echo 'Checking Docker Compose v2...'
docker compose version
echo 'Checking Docker Engine...'
docker info --format '{{.ServerVersion}}'
echo 'Docker CLI, Compose, and Engine are ready.'
