#!/usr/bin/env bash
# Upgrade a running Resid/TazhadPAY installation without replacing user data.
# This script never removes volumes, regenerates secrets, runs the seed, or
# overwrites .env.prod. The API entrypoint applies forward-only migrations.
set -euo pipefail

INSTALL_DIR=${RESID_INSTALL_DIR:-/opt/resid}
COMPOSE_FILE=${COMPOSE_FILE:-docker-compose.prod.yml}
ENV_FILE=${ENV_FILE:-.env.prod}
BACKUP_ROOT=${UPGRADE_BACKUP_DIR:-backups}

cd "$INSTALL_DIR"

compose_files=(-f "$COMPOSE_FILE")
[[ -f docker-compose.override.yml ]] && compose_files+=(-f docker-compose.override.yml)

if [[ ! -f "$COMPOSE_FILE" || ! -f "$ENV_FILE" ]]; then
  echo "[upgrade] Missing $COMPOSE_FILE or $ENV_FILE in $INSTALL_DIR" >&2
  exit 1
fi

compose() {
  docker compose "${compose_files[@]}" --env-file "$ENV_FILE" "$@"
}

require_command() {
  command -v "$1" >/dev/null 2>&1 || {
    echo "[upgrade] Required command is missing: $1" >&2
    exit 1
  }
}

require_command docker
require_command tar
require_command date

if ! docker compose version >/dev/null 2>&1; then
  echo '[upgrade] Docker Compose plugin is required.' >&2
  exit 1
fi

dirty_source=$(git status --porcelain 2>/dev/null | awk '$2 !~ /^(\.env\.prod|Caddyfile|docker-compose\.override\.yml|install-result\.env)$/ { print }' || true)
if [[ -n "$dirty_source" ]]; then
  echo '[upgrade] Refusing to upgrade a checkout with uncommitted changes.' >&2
  echo '[upgrade] Commit or stash local changes first.' >&2
  exit 1
fi

stamp=$(date -u +%Y%m%d_%H%M%S)
backup_dir="$BACKUP_ROOT/upgrade_$stamp"
mkdir -p "$backup_dir"

echo "[upgrade] Saving deployment configuration to $backup_dir"
cp -p "$ENV_FILE" "$backup_dir/"
[[ -f Caddyfile ]] && cp -p Caddyfile "$backup_dir/"
[[ -f docker-compose.override.yml ]] && cp -p docker-compose.override.yml "$backup_dir/"
[[ -f install-result.env ]] && cp -p install-result.env "$backup_dir/"

echo '[upgrade] Validating Compose configuration'
compose config -q

echo '[upgrade] Creating a PostgreSQL backup'
BACKUP_DIR="$backup_dir" ENV_FILE="$ENV_FILE" COMPOSE_FILE="$COMPOSE_FILE" \
  ./scripts/backup.sh

echo '[upgrade] Building API, admin, checkout and proxy images'
compose build api admin checkout caddy

echo '[upgrade] Starting API and waiting for migrations and readiness'
compose up -d api
ready=false
for attempt in $(seq 1 36); do
  if compose exec -T api node -e \
    "fetch('http://127.0.0.1:3001/readyz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" \
    >/dev/null 2>&1; then
    ready=true
    break
  fi
  sleep 5
done
if [[ "$ready" != true ]]; then
  echo '[upgrade] API did not become ready. Frontend containers were not replaced.' >&2
  echo "[upgrade] Inspect logs with: docker compose -f $COMPOSE_FILE --env-file $ENV_FILE logs --tail=200 api" >&2
  exit 1
fi

echo '[upgrade] Replacing frontend and proxy containers'
compose up -d admin checkout caddy

if [[ -x ./scripts/fix-checkout-routes.sh ]]; then
  echo '[upgrade] Applying checkout routes while preserving the existing Caddyfile'
  ./scripts/fix-checkout-routes.sh
fi

echo '[upgrade] Verifying service state'
compose ps
compose exec -T api node -e \
  "fetch('http://127.0.0.1:3001/readyz').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"

echo "[upgrade] Complete. Backup: $backup_dir"
