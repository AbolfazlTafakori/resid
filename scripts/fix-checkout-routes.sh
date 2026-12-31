#!/usr/bin/env bash
# Add the public site, demo and checkout routes to an installer-generated Caddyfile.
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
  $1 == "(resid_checkout_routes)" || $1 == "(resid_routes)" || $1 == "(resid_single_host_routes)" {
    section=$1
    brand=0
  }
  $1 == "@site_brand" {
    if ($2 != "path" || $3 != "/brand/tazhadpay-*.png") exit 1
    brand=1
  }
  $1 == "@public_assets" || $1 == "@direct_api" {
    if ($2 != "path" || !index($0, "/brand/*")) exit 1
    if ($1 == "@public_assets" && section == "(resid_checkout_routes)") public_assets++
    else if ($1 == "@direct_api" && (section == "(resid_routes)" || section == "(resid_single_host_routes)")) direct_api++
    else exit 1
    if (!brand) {
      print "\t@site_brand path /brand/tazhadpay-*.png"
      print "\thandle @site_brand {"
      print "\t\treverse_proxy checkout:3002"
      print "\t}"
    }
  }
  $1 ~ /^@checkout_(paths|fallback)$/ && $2 == "path" {
    if (section != "(resid_routes)" && section != "(resid_single_host_routes)") exit 1
    found++
    for (i=3; i<=NF; i++) seen[$i]=1
    if (!seen["/p/*"]) exit 1
    if (!seen["/demo/*"]) sub("/p/[*]", "/demo/* /p/*")
    if (!seen["/"]) sub("/demo/[*]", "/ /demo/*")
    if (!seen["/pay/*"]) sub("/p/[*]", "/p/* /pay/*")
    if (!seen["/api/pay-start/*"]) sub("/api/poll/[*]", "/api/poll/* /api/pay-start/*")
    if (!seen["/api/cancel/*"]) sub("/api/pay-start/[*]", "/api/pay-start/* /api/cancel/*")
    if (!index($0,"/pay/*") || !index($0,"/api/pay-start/*") || !index($0,"/api/cancel/*")) exit 1
  }
  { print }
  END { if (found != 1 || public_assets != 1 || direct_api != 1) exit 1 }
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
