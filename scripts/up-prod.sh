#!/usr/bin/env bash
# ==============================================================================
# Start Resid Production Docker Stack with Automatic Alternate-Port Fallback
# ==============================================================================
# Usage:
#   ./scripts/up-prod.sh [--build] [--http-port 8080] [--https-port 8443] [compose up args...]
#
# Checks host TCP ports before starting Caddy:
#   - Uses CADDY_HTTP_PORT (default 80) and CADDY_HTTPS_PORT (default 443) if free.
#   - Automatically falls back to the first free port starting at 8080 / 8443
#     when 80 or 443 is already bound by another service on the host.
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
COMPOSE_FILE="${COMPOSE_FILE:-$REPO_ROOT/docker-compose.prod.yml}"
ENV_FILE="${ENV_FILE:-$REPO_ROOT/.env.prod}"

EXPLICIT_HTTP="${CADDY_HTTP_PORT:-}"
EXPLICIT_HTTPS="${CADDY_HTTPS_PORT:-}"
EXTRA_ARGS=()

while [ $# -gt 0 ]; do
  case "$1" in
    --http-port)
      [ $# -ge 2 ] || { echo "Missing value for --http-port" >&2; exit 1; }
      EXPLICIT_HTTP="$2"; shift 2 ;;
    --https-port)
      [ $# -ge 2 ] || { echo "Missing value for --https-port" >&2; exit 1; }
      EXPLICIT_HTTPS="$2"; shift 2 ;;
    -h|--help)
      sed -n '2,14p' "$0" | sed 's/^# \{0,1\}//'
      exit 0 ;;
    *)
      EXTRA_ARGS+=("$1"); shift ;;
  esac
done

read_env_val() {
  local key="$1"
  [ -f "$ENV_FILE" ] || return 0
  awk -v k="$key" 'index($0, k "=") == 1 { print substr($0, length(k) + 2); exit }' "$ENV_FILE" | tr -d '\r'
}

compose_cmd() {
  local args=(-f "$COMPOSE_FILE")
  [ -f "$REPO_ROOT/docker-compose.override.yml" ] && args+=(-f "$REPO_ROOT/docker-compose.override.yml")
  [ -f "$ENV_FILE" ] && args+=(--env-file "$ENV_FILE")
  docker compose "${args[@]}" "$@"
}

own_caddy_port() {
  local container_port="$1"
  compose_cmd port caddy "$container_port" 2>/dev/null | awk -F: '{print $NF}' | head -n1 || true
}

is_port_busy() {
  local port="$1"
  local match=""
  if command -v ss >/dev/null 2>&1; then
    match="$(ss -H -ltn "sport = :$port" 2>/dev/null || true)"
    [ -n "$match" ] && return 0
  elif command -v netstat >/dev/null 2>&1; then
    match="$(netstat -ltn 2>/dev/null | awk '{print $4}' | grep -E "[:.]${port}$" || true)"
    [ -n "$match" ] && return 0
  fi
  if command -v python3 >/dev/null 2>&1; then
    python3 -c "import socket,sys; s=socket.socket();
try: s.bind(('0.0.0.0', int(sys.argv[1])))
except OSError: sys.exit(0)
finally: s.close()
sys.exit(1)" "$port" 2>/dev/null && return 0
  fi
  return 1
}

pick_free_port() {
  local desired="$1"
  local fallback_start="$2"
  local avoid="${3:-}"
  local own_port="${4:-}"

  if [ -n "$own_port" ] && [ "$desired" = "$own_port" ] && [ "$desired" != "$avoid" ]; then
    printf '%s' "$desired"
    return 0
  fi
  if [ "$desired" != "$avoid" ] && ! is_port_busy "$desired"; then
    printf '%s' "$desired"
    return 0
  fi

  local candidate="$fallback_start"
  local limit=$((fallback_start + 50))
  while [ "$candidate" -le "$limit" ]; do
    if [ "$candidate" != "$avoid" ] && { [ -n "$own_port" ] && [ "$candidate" = "$own_port" ] || ! is_port_busy "$candidate"; }; then
      printf '%s' "$candidate"
      return 0
    fi
    candidate=$((candidate + 1))
  done
  printf '%s' "$fallback_start"
}

saved_http="$(read_env_val CADDY_HTTP_PORT)"
saved_https="$(read_env_val CADDY_HTTPS_PORT)"
desired_http="${EXPLICIT_HTTP:-${saved_http:-80}}"
desired_https="${EXPLICIT_HTTPS:-${saved_https:-443}}"

own_http="$(own_caddy_port 80)"
own_https="$(own_caddy_port 443)"

if [ -n "$EXPLICIT_HTTP" ]; then
  CADDY_HTTP_PORT="$EXPLICIT_HTTP"
else
  CADDY_HTTP_PORT="$(pick_free_port "$desired_http" 8080 "" "$own_http")"
  if [ "$CADDY_HTTP_PORT" != "$desired_http" ]; then
    echo "[up-prod] Host port $desired_http is in use -> using free HTTP port $CADDY_HTTP_PORT" >&2
  fi
fi

if [ -n "$EXPLICIT_HTTPS" ]; then
  CADDY_HTTPS_PORT="$EXPLICIT_HTTPS"
else
  CADDY_HTTPS_PORT="$(pick_free_port "$desired_https" 8443 "$CADDY_HTTP_PORT" "$own_https")"
  if [ "$CADDY_HTTPS_PORT" != "$desired_https" ]; then
    echo "[up-prod] Host port $desired_https is in use -> using free HTTPS port $CADDY_HTTPS_PORT" >&2
  fi
fi

export CADDY_HTTP_PORT CADDY_HTTPS_PORT

if [ ! -f "$ENV_FILE" ]; then
  echo "[up-prod] WARNING: $ENV_FILE not found; copy .env.prod.example to .env.prod before production use." >&2
fi

echo "[up-prod] Starting Resid stack (CADDY_HTTP_PORT=$CADDY_HTTP_PORT, CADDY_HTTPS_PORT=$CADDY_HTTPS_PORT)..."
compose_cmd up -d ${EXTRA_ARGS[@]+"${EXTRA_ARGS[@]}"}

echo "[up-prod] Ready:"
echo "  HTTP  -> http://localhost:$([ "$CADDY_HTTP_PORT" = "80" ] && echo "80" || echo "$CADDY_HTTP_PORT") (Panel/Admin & /api)"
[ "$CADDY_HTTPS_PORT" != "443" ] && echo "  HTTPS -> https://localhost:${CADDY_HTTPS_PORT}" || echo "  HTTPS -> https://localhost"
