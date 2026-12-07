#!/bin/sh
set -eu

MAX_RETRIES=30
ATTEMPT=1

echo "[resid-api] Waiting for PostgreSQL and applying Drizzle migrations..."
until node /app/packages/db/dist/migrate.js; do
  if [ "$ATTEMPT" -ge "$MAX_RETRIES" ]; then
    echo "[resid-api] ERROR: Migration failed after $MAX_RETRIES attempts."
    exit 1
  fi
  echo "[resid-api] Postgres not ready yet (attempt $ATTEMPT/$MAX_RETRIES). Retrying in 2s..."
  ATTEMPT=$((ATTEMPT + 1))
  sleep 2
done

if [ "${RUN_SEED_ON_BOOT:-false}" = "true" ]; then
  echo "[resid-api] RUN_SEED_ON_BOOT=true detected — running idempotent seed..."
  node /app/packages/db/dist/seed.js
fi

echo "[resid-api] Starting NestJS API server..."
exec node /app/apps/api/dist/main.js
