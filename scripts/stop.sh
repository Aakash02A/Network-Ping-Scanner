#!/usr/bin/env sh
set -eu

SCRIPT_DIR=$(CDPATH= cd -P "$(dirname "$0")" && pwd)
PROJECT_ROOT=$(CDPATH= cd -P "$SCRIPT_DIR/.." && pwd)
COMPOSE_FILE="$PROJECT_ROOT/compose.yaml"

sh "$SCRIPT_DIR/check-docker.sh"
echo 'Stopping Network Ping Scanner containers. Persistent volumes are preserved.'
docker compose --file "$COMPOSE_FILE" stop
