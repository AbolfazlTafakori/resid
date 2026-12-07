#!/usr/bin/env sh
# Resid PostgreSQL Production Backup Script (Linux / macOS)
# Retention Policy (Archive-Only):
#   - Keeps local dumps for 7 days in ./backups/.
#   - Sync ./backups/ off-site to encrypted object storage before local pruning.
#   - Never prune live PostgreSQL volumes automatically.

set -eu

COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
ENV_FILE="${ENV_FILE:-.env.prod}"
BACKUP_DIR="${BACKUP_DIR:-backups}"
RETENTION_DAYS="${RETENTION_DAYS:-7}"

POSTGRES_USER="${POSTGRES_USER:-resid}"
POSTGRES_DB="${POSTGRES_DB:-resid}"

if [ -f "$ENV_FILE" ]; then
  # shellcheck disable=SC2046
  export $(grep -E '^(POSTGRES_USER|POSTGRES_DB)=' "$ENV_FILE" | xargs) || true
fi

mkdir -p "$BACKUP_DIR"
STAMP=$(date +%Y%m%d_%H%M%S)
OUT_FILE="$BACKUP_DIR/resid_${POSTGRES_DB}_${STAMP}.sql.gz"

echo "[backup] Dumping PostgreSQL database '$POSTGRES_DB' -> $OUT_FILE"
if [ -f "$ENV_FILE" ]; then
  docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" exec -T postgres \
    sh -c 'pg_dump -U "'"$POSTGRES_USER"'" -d "'"$POSTGRES_DB"'" --no-owner --no-privileges | gzip -c' > "$OUT_FILE"
else
  docker compose -f "$COMPOSE_FILE" exec -T postgres \
    sh -c 'pg_dump -U "'"$POSTGRES_USER"'" -d "'"$POSTGRES_DB"'" --no-owner --no-privileges | gzip -c' > "$OUT_FILE"
fi

if [ ! -s "$OUT_FILE" ]; then
  rm -f "$OUT_FILE"
  echo "[backup] ERROR: Backup file is empty." >&2
  exit 1
fi

echo "[backup] Completed: $OUT_FILE ($(wc -c < "$OUT_FILE") bytes)"
find "$BACKUP_DIR" -name 'resid_*.sql.gz' -type f -mtime +"$RETENTION_DAYS" -print -delete
