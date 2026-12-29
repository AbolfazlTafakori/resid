#!/usr/bin/env bash
# Upgrade only the checkout matcher in an existing installer-generated Caddyfile.
set -euo pipefail
cd "${RESID_INSTALL_DIR:-/opt/resid}"
args=(-f docker-compose.prod.yml)
if [[ -f docker-compose.override.yml ]]; then args+=(-f docker-compose.override.yml); fi
if [[ -f .env.prod ]]; then args+=(--env-file .env.prod); fi
proxy() { docker compose "${args[@]}" exec -T caddy caddy "$@"; }

backup=""
candidate=$(mktemp)
trap 'rm -f "$candidate"' EXIT
awk '
  $1 ~ /^@checkout_(paths|fallback)$/ && $2 == "path" {
    found++
    for (i=3; i<=NF; i++) seen[$i]=1
    if (!seen["/pay/*"]) sub("/p/[*]", "/p/* /pay/*")
    if (!seen["/api/pay-start/*"]) sub("/api/poll/[*]", "/api/poll/* /api/pay-start/*")
    if (!seen["/api/cancel/*"]) sub("/api/pay-start/[*]", "/api/pay-start/* /api/cancel/*")
    if (!index($0,"/pay/*") || !index($0,"/api/pay-start/*") || !index($0,"/api/cancel/*")) exit 1
  }
  { print }
  END { if (found != 1) exit 1 }
' Caddyfile > "$candidate" || { echo "Unrecognized checkout matcher. No changes made." >&2; exit 1; }

proxy validate --config - --adapter caddyfile < "$candidate"
if ! cmp -s Caddyfile "$candidate"; then
  backup=$(mktemp ./Caddyfile.backup.XXXXXXXX)
  cp -p Caddyfile "$backup"
  echo "Backup: $backup"
  # Preserve the inode of the Docker bind mount.
  cat "$candidate" > Caddyfile || { cat "$backup" > Caddyfile; exit 1; }
fi
if ! proxy reload --config - --adapter caddyfile < "$candidate"; then
  if [[ -n "${backup:-}" ]]; then cat "$backup" > Caddyfile; fi
  exit 1
fi
echo "Checkout routes loaded."
