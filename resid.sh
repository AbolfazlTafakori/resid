#!/usr/bin/env bash
# ==============================================================================
# Resid (رسید) — Server Management CLI & Menu
# Usage: resid [subcommand]
# ==============================================================================
set -euo pipefail

HAS_TTY=false
if ( : </dev/tty ) 2>/dev/null; then
  exec 3</dev/tty
  HAS_TTY=true
fi

INSTALL_DIR="${RESID_INSTALL_DIR:-/opt/resid}"
BIN_PATH="${RESID_BIN_PATH:-/usr/local/bin/resid}"

if [ -t 1 ]; then
  C_RESET='\033[0m'
  C_BOLD='\033[1m'
  C_GREEN='\033[0;32m'
  C_CYAN='\033[0;36m'
  C_YELLOW='\033[0;33m'
  C_RED='\033[0;31m'
else
  C_RESET='' C_BOLD='' C_GREEN='' C_CYAN='' C_YELLOW='' C_RED=''
fi

info() { printf '%b[resid]%b %s\n' "$C_CYAN" "$C_RESET" "$*"; }
ok()   { printf '%b[  OK ]%b %s\n' "$C_GREEN" "$C_RESET" "$*"; }
warn() { printf '%b[WARN ]%b %s\n' "$C_YELLOW" "$C_RESET" "$*" >&2; }
err()  { printf '%b[ERROR]%b %s\n' "$C_RED" "$C_RESET" "$*" >&2; }

require_installed() {
  if [ ! -d "$INSTALL_DIR" ] || [ ! -f "$INSTALL_DIR/docker-compose.prod.yml" ]; then
    err "Resid is not installed under $INSTALL_DIR. Run 'resid install' first."
    exit 1
  fi
}

compose_cmd() {
  local args=(-f "$INSTALL_DIR/docker-compose.prod.yml")
  [ -f "$INSTALL_DIR/docker-compose.override.yml" ] && args+=(-f "$INSTALL_DIR/docker-compose.override.yml")
  [ -f "$INSTALL_DIR/.env.prod" ] && args+=(--env-file "$INSTALL_DIR/.env.prod")
  docker compose "${args[@]}" "$@"
}

get_env_val() {
  local file="$1"
  local key="$2"
  [ -f "$file" ] || return 0
  awk -v k="$key" '
    index($0, k "=") == 1 {
      print substr($0, length(k) + 2)
      exit
    }
  ' "$file"
}

set_env() {
  local file="$1"
  local key="$2"
  local val="$3"
  local tmp
  tmp="$(mktemp)"

  if [ -f "$file" ]; then
    awk -v k="$key" -v v="$val" '
      BEGIN { found = 0 }
      index($0, k "=") == 1 {
        print k "=" v
        found = 1
        next
      }
      { print }
      END {
        if (!found) print k "=" v
      }
    ' "$file" > "$tmp"
  else
    printf '%s=%s\n' "$key" "$val" > "$tmp"
  fi
  mv "$tmp" "$file"
  chmod 600 "$file"
}

prompt_tty() {
  local label="$1"
  local default_val="${2:-}"
  local out_var="$3"
  local answer=""

  if [ "$HAS_TTY" != "true" ]; then
    printf -v "$out_var" '%s' "$default_val"
    return 0
  fi
  if [ -n "$default_val" ]; then
    printf '%b?%b %s [%s]: ' "$C_CYAN" "$C_RESET" "$label" "$default_val" >&2
  else
    printf '%b?%b %s: ' "$C_CYAN" "$C_RESET" "$label" >&2
  fi
  IFS= read -r answer <&3 || true
  [ -z "$answer" ] && answer="$default_val"
  printf -v "$out_var" '%s' "$answer"
}

cmd_start() {
  require_installed
  info "Starting Resid services..."
  compose_cmd up -d
  ok "Services started."
}

cmd_stop() {
  require_installed
  info "Stopping Resid services..."
  compose_cmd stop
  ok "Services stopped."
}

cmd_restart() {
  require_installed
  info "Restarting Resid services..."
  compose_cmd restart
  ok "Services restarted."
}

cmd_status() {
  require_installed
  compose_cmd ps
}

cmd_logs() {
  require_installed
  local svc="${1:-}"
  shift || true

  if [ -z "$svc" ] && [ "$HAS_TTY" = "true" ]; then
    printf '\nSelect service logs:\n' >&2
    printf '  1) api      4) caddy\n' >&2
    printf '  2) admin    5) postgres\n' >&2
    printf '  3) checkout 6) redis\n' >&2
    printf '  7) all services\n' >&2
    local choice="1"
    prompt_tty "Choice [1-7]" "1" choice
    case "$choice" in
      1) svc="api" ;;
      2) svc="admin" ;;
      3) svc="checkout" ;;
      4) svc="caddy" ;;
      5) svc="postgres" ;;
      6) svc="redis" ;;
      7) svc="" ;;
      *) svc="api" ;;
    esac
  fi

  if [ -n "$svc" ]; then
    if [ "$#" -gt 0 ]; then
      compose_cmd logs "$@" "$svc"
    else
      compose_cmd logs --tail 100 "$svc"
    fi
  else
    compose_cmd logs --tail 80
  fi
}

probe_readyz_url() {
  local env_file="$INSTALL_DIR/.env.prod"
  local tls_mode site_addr http_port https_port probe_port scheme host_hdr
  tls_mode="$(get_env_val "$env_file" "RESID_TLS_MODE")"
  site_addr="$(get_env_val "$env_file" "RESID_SITE_ADDRESS")"
  http_port="$(get_env_val "$env_file" "CADDY_HTTP_PORT")"
  https_port="$(get_env_val "$env_file" "CADDY_HTTPS_PORT")"
  http_port="${http_port:-80}"
  https_port="${https_port:-443}"

  scheme="https"
  probe_port="$https_port"
  if [ "$tls_mode" = "none" ]; then
    scheme="http"
    probe_port="$http_port"
  fi
  host_hdr=""
  [ "$tls_mode" = "domain" ] && host_hdr="$site_addr"

  if [ -n "$host_hdr" ]; then
    curl -kfsSL --max-time 4 -H "Host: $host_hdr" "${scheme}://127.0.0.1:${probe_port}/api/readyz" 2>/dev/null || return 1
  else
    curl -kfsSL --max-time 4 "${scheme}://127.0.0.1:${probe_port}/api/readyz" 2>/dev/null || return 1
  fi
}

show_cert_expiry() {
  local env_file="$INSTALL_DIR/.env.prod"
  local tls_mode server_ip site_addr https_port cert_file
  tls_mode="$(get_env_val "$env_file" "RESID_TLS_MODE")"
  server_ip="$(get_env_val "$env_file" "RESID_SERVER_IP")"
  site_addr="$(get_env_val "$env_file" "RESID_SITE_ADDRESS")"
  https_port="$(get_env_val "$env_file" "CADDY_HTTPS_PORT")"
  https_port="${https_port:-443}"
  cert_file="$INSTALL_DIR/certs/ip/fullchain.pem"

  case "$tls_mode" in
    none)
      echo "TLS Mode: none (plain HTTP — no certificate)"
      ;;
    ip)
      if [ -f "$cert_file" ]; then
        echo "TLS Mode: Let's Encrypt IP ($server_ip)"
        openssl x509 -in "$cert_file" -noout -subject -issuer -dates 2>/dev/null || true
      else
        echo "TLS Mode: ip (cert file missing at $cert_file)"
      fi
      ;;
    selfsigned|domain)
      local connect_host="127.0.0.1"
      [ "$tls_mode" = "domain" ] && [ -n "$site_addr" ] && connect_host="$site_addr"
      echo "TLS Mode: $tls_mode ($connect_host:$https_port)"
      if command -v openssl >/dev/null 2>&1; then
        printf '' | openssl s_client -connect "127.0.0.1:${https_port}" -servername "$connect_host" 2>/dev/null \
          | openssl x509 -noout -subject -issuer -dates 2>/dev/null \
          || echo "  Certificate managed dynamically by Caddy."
      fi
      ;;
    *)
      echo "TLS Mode: ${tls_mode:-unknown}"
      ;;
  esac
}

cmd_health() {
  require_installed
  local pg_user pg_db expected running readyz_body redis_pong
  pg_user="$(get_env_val "$INSTALL_DIR/.env.prod" "POSTGRES_USER")"
  pg_db="$(get_env_val "$INSTALL_DIR/.env.prod" "POSTGRES_DB")"
  pg_user="${pg_user:-resid}"
  pg_db="${pg_db:-resid}"

  expected="$(compose_cmd config --services | wc -l | tr -d ' ')"
  running="$(compose_cmd ps --status running --services | wc -l | tr -d ' ')"

  printf '\n%b=== Resid Health Check ===%b\n' "$C_BOLD" "$C_RESET"
  echo "Containers running: $running / $expected"
  compose_cmd ps --format "table {{.Service}}\t{{.State}}\t{{.Status}}" 2>/dev/null || compose_cmd ps

  if readyz_body="$(probe_readyz_url)"; then
    ok "/api/readyz -> 200 OK ($readyz_body)"
  else
    err "/api/readyz -> FAILED"
  fi

  if compose_cmd exec -T postgres pg_isready -U "$pg_user" -d "$pg_db" >/dev/null 2>&1; then
    ok "postgres pg_isready -> OK"
  else
    err "postgres pg_isready -> FAILED"
  fi

  redis_pong="$(compose_cmd exec -T redis redis-cli ping 2>/dev/null | tr -d '\r' || true)"
  if [ "$redis_pong" = "PONG" ]; then
    ok "redis PING -> PONG"
  else
    err "redis PING -> ${redis_pong:-FAILED}"
  fi

  local apk_row
  apk_row="$(compose_cmd exec -T postgres psql -U "$pg_user" -d "$pg_db" -tAc "SELECT version_name || ' (code ' || version_code || ')' FROM app_releases WHERE active = true ORDER BY version_code DESC LIMIT 1" 2>/dev/null | tr -d '\r' || true)"
  if [ -n "$apk_row" ]; then
    ok "Latest APK release: $apk_row"
  else
    warn "Latest APK release: none published yet (upload via /releases)"
  fi

  if [ -d "$INSTALL_DIR/data/releases" ] && [ -d "$INSTALL_DIR/data/brands" ]; then
    ok "Data dirs: $INSTALL_DIR/data/{releases,brands} present"
  fi

  show_cert_expiry
  printf '\n%s\n\n' "See admin panel: /devices, /unmatched, /webhooks, /plans, /settlement"
}

cmd_settings() {
  require_installed
  local env_file="$INSTALL_DIR/.env.prod"
  local tls_mode http_port https_port public_base checkout_base site_addr site_url tg_tok tg_chat sim enc_key enc_preview
  tls_mode="$(get_env_val "$env_file" "RESID_TLS_MODE")"
  http_port="$(get_env_val "$env_file" "CADDY_HTTP_PORT")"
  https_port="$(get_env_val "$env_file" "CADDY_HTTPS_PORT")"
  http_port="${http_port:-80}"
  https_port="${https_port:-443}"
  public_base="$(get_env_val "$env_file" "PUBLIC_BASE_URL")"
  checkout_base="$(get_env_val "$env_file" "CHECKOUT_BASE_URL")"
  site_addr="$(get_env_val "$env_file" "RESID_SITE_ADDRESS")"
  tg_tok="$(get_env_val "$env_file" "TELEGRAM_BOT_TOKEN")"
  tg_chat="$(get_env_val "$env_file" "TELEGRAM_CHAT_ID")"
  sim="$(get_env_val "$env_file" "ALLOW_SIMULATE_PAYMENT")"
  enc_key="$(get_env_val "$env_file" "APP_ENCRYPTION_KEY")"
  if [ -n "$enc_key" ]; then
    enc_preview="[SET — ${#enc_key} chars, mode 600 in .env.prod]"
  else
    enc_preview="[MISSING]"
  fi

  site_url="$(get_env_val "$INSTALL_DIR/install-result.env" "PANEL_URL")"
  if [ -z "$site_url" ]; then
    local scheme="https" port_suffix=""
    if [ "$tls_mode" = "none" ]; then
      scheme="http"
      [ "$http_port" != "80" ] && port_suffix=":$http_port"
    else
      [ "$https_port" != "443" ] && port_suffix=":$https_port"
    fi
    site_url="${scheme}://${site_addr}${port_suffix}"
  fi

  printf '\n%b=== Resid Settings & URLs ===%b\n' "$C_BOLD" "$C_RESET"
  printf '  %-22s %s\n' "Install Directory:"  "$INSTALL_DIR"
  printf '  %-22s %s\n' "Panel URL:"          "$site_url"
  printf '  %-22s %s\n' "API URL (Android):"  "${public_base:-not set}"
  printf '  %-22s %s\n' "Checkout URL:"       "${checkout_base:-not set}"
  printf '  %-22s %s\n' "TLS Mode:"           "${tls_mode:-unknown}"
  printf '  %-22s %s\n' "Proxy Host Ports:"   "HTTP=$http_port  HTTPS=$https_port"
  printf '  %-22s %s\n' "Sandbox Simulate:"   "${sim:-false}"
  if [ -n "$tg_tok" ] && [ -n "$tg_chat" ]; then
    printf '  %-22s %s\n' "Telegram Alerts:" "enabled (chat_id=$tg_chat)"
  else
    printf '  %-22s %s\n' "Telegram Alerts:" "disabled"
  fi
  printf '  %-22s %s\n\n' "APP_ENCRYPTION_KEY:" "$enc_preview"
}

create_backup_file() {
  local prefix="${1:-resid}"
  local env_file="$INSTALL_DIR/.env.prod"
  local pg_user pg_db stamp out_file
  pg_user="$(get_env_val "$env_file" "POSTGRES_USER")"
  pg_db="$(get_env_val "$env_file" "POSTGRES_DB")"
  pg_user="${pg_user:-resid}"
  pg_db="${pg_db:-resid}"

  mkdir -p "$INSTALL_DIR/backups"
  stamp="$(date +%Y%m%d_%H%M%S)"
  out_file="$INSTALL_DIR/backups/${prefix}_${pg_db}_${stamp}.sql.gz"

  compose_cmd exec -T postgres sh -c 'pg_dump -U "'"$pg_user"'" -d "'"$pg_db"'" --clean --if-exists --no-owner --no-privileges | gzip -c' > "$out_file"
  if [ ! -s "$out_file" ]; then
    rm -f "$out_file"
    err "Backup failed: $out_file is empty."
    exit 1
  fi
  printf '%s' "$out_file"
}

cmd_backup() {
  require_installed
  info "Creating PostgreSQL backup..."
  local out_file size
  out_file="$(create_backup_file "resid")"
  size="$(wc -c < "$out_file" | tr -d ' ')"
  ok "Backup created: $out_file ($size bytes)"
}

cmd_list_backups() {
  require_installed
  mkdir -p "$INSTALL_DIR/backups"
  local count
  count="$(find "$INSTALL_DIR/backups" -maxdepth 1 -name '*.sql.gz' -type f | wc -l | tr -d ' ')"
  if [ "$count" -eq 0 ]; then
    info "No backups found in $INSTALL_DIR/backups"
    return 0
  fi
  ls -lh "$INSTALL_DIR/backups"/*.sql.gz
}

cmd_restore() {
  require_installed
  local target="${1:-}"
  if [ -z "$target" ] && [ "$HAS_TTY" = "true" ]; then
    cmd_list_backups
    prompt_tty "Enter backup file path to restore" "" target
  fi
  [ -n "$target" ] || { err "Usage: resid restore <BACKUP_FILE.sql.gz>"; exit 1; }
  if [ ! -f "$target" ] && [ -f "$INSTALL_DIR/backups/$target" ]; then
    target="$INSTALL_DIR/backups/$target"
  fi
  [ -s "$target" ] || { err "Backup file not found or empty: $target"; exit 1; }

  local safety_file
  info "Taking pre-restore safety backup first..."
  safety_file="$(create_backup_file "safety")"
  ok "Safety backup created: $safety_file"

  local env_file="$INSTALL_DIR/.env.prod"
  local pg_user pg_db
  pg_user="$(get_env_val "$env_file" "POSTGRES_USER")"
  pg_db="$(get_env_val "$env_file" "POSTGRES_DB")"
  pg_user="${pg_user:-resid}"
  pg_db="${pg_db:-resid}"

  info "Stopping application writers (api, admin, checkout) during restore..."
  compose_cmd stop api admin checkout

  info "Restoring $target into PostgreSQL database '$pg_db'..."
  compose_cmd exec -T postgres psql -v ON_ERROR_STOP=1 -U "$pg_user" -d "$pg_db" -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;" >/dev/null
  gunzip -c "$target" | compose_cmd exec -T postgres psql -v ON_ERROR_STOP=1 -U "$pg_user" -d "$pg_db" >/dev/null

  info "Restarting stack and applying migrations if needed..."
  compose_cmd up -d
  ok "Restore completed cleanly from $target (safety backup at $safety_file)."
}

cmd_reset_admin() {
  require_installed
  local admin_email new_pass
  admin_email="$(get_env_val "$INSTALL_DIR/install-result.env" "ADMIN_EMAIL")"
  admin_email="${admin_email:-${RESID_ADMIN_EMAIL:-admin@resid.local}}"
  new_pass="Resid-$(openssl rand -hex 6)!"

  info "Resetting password for admin account '$admin_email'..."
  compose_cmd exec -T \
    -e SEED_ADMIN_EMAIL="$admin_email" \
    -e SEED_ADMIN_PASSWORD="$new_pass" \
    -e RESET_ADMIN_PASSWORD="true" \
    api node /app/packages/db/dist/seed.js >/dev/null

  if [ -f "$INSTALL_DIR/install-result.env" ]; then
    set_env "$INSTALL_DIR/install-result.env" "ADMIN_INITIAL_PASSWORD" "(reset via resid CLI)"
  fi

  printf '\n%b+----------------------------------------------------+%b\n' "$C_GREEN" "$C_RESET"
  printf '%b|          ADMIN PASSWORD RESET (SHOWN ONCE)         |%b\n' "$C_GREEN" "$C_RESET"
  printf '  Email:    %s\n' "$admin_email"
  printf '  Password: %s\n' "$new_pass"
  printf '  Note:     Password change & 2FA remain enforced.\n'
  printf '%b+----------------------------------------------------+%b\n\n' "$C_GREEN" "$C_RESET"
}

cmd_cert() {
  require_installed
  local sub="${1:-status}"
  local tls_mode
  tls_mode="$(get_env_val "$INSTALL_DIR/.env.prod" "RESID_TLS_MODE")"

  case "$sub" in
    status)
      show_cert_expiry
      ;;
    renew)
      if [ "$tls_mode" = "ip" ] && [ -x "$INSTALL_DIR/renew-cert.sh" ]; then
        info "Forcing Let's Encrypt IP certificate renewal..."
        "$INSTALL_DIR/renew-cert.sh"
        ok "Renewal completed."
      elif [ "$tls_mode" = "domain" ]; then
        info "Caddy automatically renews domain certificates; reloading Caddy..."
        compose_cmd restart caddy
      else
        warn "Certificate renewal is only applicable in 'ip' or 'domain' TLS modes (current: $tls_mode)."
      fi
      ;;
    *)
      err "Usage: resid cert [status|renew]"
      exit 1 ;;
  esac
}

cmd_telegram() {
  require_installed
  local env_file="$INSTALL_DIR/.env.prod"
  local tok chat
  prompt_tty "Telegram Bot Token (leave blank to disable alerts)" "$(get_env_val "$env_file" "TELEGRAM_BOT_TOKEN")" tok
  if [ -n "$tok" ]; then
    prompt_tty "Telegram Chat ID" "$(get_env_val "$env_file" "TELEGRAM_CHAT_ID")" chat
  else
    chat=""
  fi
  set_env "$env_file" "TELEGRAM_BOT_TOKEN" "$tok"
  set_env "$env_file" "TELEGRAM_CHAT_ID" "$chat"
  compose_cmd up -d api
  ok "Telegram alert configuration updated and api restarted."
}

cmd_update() {
  require_installed
  local local_src=""
  while [ $# -gt 0 ]; do
    case "$1" in
      --local)
        if [ $# -ge 2 ] && [ "${2#-}" = "$2" ]; then
          local_src="$2"; shift 2
        else
          local_src="$INSTALL_DIR"; shift
        fi ;;
      *) err "Unknown option for update: $1"; exit 1 ;;
    esac
  done

  if [ -n "$local_src" ]; then
    [ -d "$local_src" ] || { err "Local source directory not found: $local_src"; exit 1; }
    info "Updating $INSTALL_DIR from local source $local_src (keeping .env.prod, certs, backups)..."
    if [ "$local_src" != "$INSTALL_DIR" ]; then
      local preserved
      preserved="$(mktemp -d)"
      [ -f "$INSTALL_DIR/.env.prod" ] && cp -a "$INSTALL_DIR/.env.prod" "$preserved/.env.prod"
      [ -f "$INSTALL_DIR/install-result.env" ] && cp -a "$INSTALL_DIR/install-result.env" "$preserved/install-result.env"
      [ -f "$INSTALL_DIR/Caddyfile" ] && cp -a "$INSTALL_DIR/Caddyfile" "$preserved/Caddyfile"
      [ -f "$INSTALL_DIR/docker-compose.override.yml" ] && cp -a "$INSTALL_DIR/docker-compose.override.yml" "$preserved/docker-compose.override.yml"
      tar -C "$local_src" \
        --exclude='.git' --exclude='node_modules' --exclude='.next' --exclude='.turbo' \
        --exclude='.env.prod' --exclude='install-result.env' --exclude='Caddyfile' \
        --exclude='docker-compose.override.yml' -cf - . \
        | tar -C "$INSTALL_DIR" -xf -
      cp -a "$preserved/.env.prod" "$INSTALL_DIR/.env.prod"
      [ -f "$preserved/install-result.env" ] && cp -a "$preserved/install-result.env" "$INSTALL_DIR/install-result.env"
      [ -f "$preserved/Caddyfile" ] && cp -a "$preserved/Caddyfile" "$INSTALL_DIR/Caddyfile"
      [ -f "$preserved/docker-compose.override.yml" ] && cp -a "$preserved/docker-compose.override.yml" "$INSTALL_DIR/docker-compose.override.yml"
      rm -rf "$preserved"
    fi
  elif [ -d "$INSTALL_DIR/.git" ]; then
    info "Pulling latest changes in $INSTALL_DIR..."
    local cur_branch
    cur_branch="$(git -C "$INSTALL_DIR" rev-parse --abbrev-ref HEAD 2>/dev/null || echo main)"
    if ! git -C "$INSTALL_DIR" pull --ff-only origin "$cur_branch"; then
      warn "git pull failed (check GitHub connectivity or run 'resid update --local /path'). Continuing with local checkout rebuild..."
    fi
  else
    warn "No .git repository in $INSTALL_DIR; rebuilding current workspace."
  fi

  if [ -x "$INSTALL_DIR/scripts/upgrade-production.sh" ]; then
    info "Handing update to the safe migration and backup workflow..."
    RESID_INSTALL_DIR="$INSTALL_DIR" bash "$INSTALL_DIR/scripts/upgrade-production.sh"
    return
  fi

  warn "Safe upgrade script is not present; using the legacy rebuild path."
  info "Rebuilding and restarting containers (secrets preserved)..."
  if ! compose_cmd build --pull; then
    warn "build --pull failed — rebuilding from cache/local images..."
    compose_cmd build
  fi
  compose_cmd up -d

  if probe_readyz_url >/dev/null 2>&1 || compose_cmd exec -T api node -e "fetch('http://127.0.0.1:3001/readyz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1; then
    ok "Update complete and /api/readyz verified."
  else
    ok "Update containers started cleanly (run 'resid health' to verify readiness)."
  fi
}

cmd_self_update() {
  require_installed
  if [ -f "$INSTALL_DIR/resid.sh" ]; then
    local tmp
    tmp="$(mktemp)"
    tr -d '\r' < "$INSTALL_DIR/resid.sh" > "$tmp"
    mv "$tmp" "$BIN_PATH"
    chmod 755 "$BIN_PATH"
    ok "Updated $BIN_PATH from $INSTALL_DIR/resid.sh."
  else
    err "$INSTALL_DIR/resid.sh not found."
    exit 1
  fi
}

cmd_install() {
  if [ -f "$INSTALL_DIR/install.sh" ]; then
    bash "$INSTALL_DIR/install.sh" "$@"
  elif [ -f "./install.sh" ]; then
    bash ./install.sh "$@"
  else
    err "install.sh not found in $INSTALL_DIR or current directory."
    exit 1
  fi
}

cmd_uninstall() {
  if [ -f "$INSTALL_DIR/install.sh" ]; then
    bash "$INSTALL_DIR/install.sh" --uninstall "$@"
  else
    ok "Resid is not installed ($INSTALL_DIR missing)."
  fi
}

show_menu() {
  while true; do
    local total="0" running="0" tls_mode="-" api_url="-"
    if [ -d "$INSTALL_DIR" ] && [ -f "$INSTALL_DIR/docker-compose.prod.yml" ]; then
      total="$(compose_cmd config --services 2>/dev/null | wc -l | tr -d ' ')"
      running="$(compose_cmd ps --status running --services 2>/dev/null | wc -l | tr -d ' ')"
      tls_mode="$(get_env_val "$INSTALL_DIR/.env.prod" "RESID_TLS_MODE")"
      api_url="$(get_env_val "$INSTALL_DIR/.env.prod" "PUBLIC_BASE_URL")"
    fi

    printf '\n%b+----------------------------------------------------------+%b\n' "$C_CYAN" "$C_RESET"
    printf '%b|               RESID GATEWAY — CONTROL MENU               |%b\n' "$C_BOLD" "$C_RESET"
    printf '%b+----------------------------------------------------------+%b\n' "$C_CYAN" "$C_RESET"
    printf '  Containers: %s/%s running   TLS: %s\n' "$running" "$total" "${tls_mode:-unconfigured}"
    printf '  API URL:    %s\n' "${api_url:-not configured}"
    printf '%b+----------------------------------------------------------+%b\n' "$C_CYAN" "$C_RESET"
    printf '   1) Status                   10) List backups\n'
    printf '   2) Health check             11) Reset admin password\n'
    printf '   3) Logs                     12) SSL certificate\n'
    printf '   4) Start                    13) Telegram alerts\n'
    printf '   5) Stop                     14) Update to latest\n'
    printf '   6) Restart                  15) Update this menu\n'
    printf '   7) Show settings and URLs   16) Install / Upgrade\n'
    printf '   8) Backup now               17) Uninstall\n'
    printf '   9) Restore a backup          0) Exit\n'
    printf '%b+----------------------------------------------------------+%b\n' "$C_CYAN" "$C_RESET"

    local pick=""
    prompt_tty "Select an option [0-17]" "0" pick
    case "$pick" in
      1) cmd_status ;;
      2) cmd_health ;;
      3) cmd_logs ;;
      4) cmd_start ;;
      5) cmd_stop ;;
      6) cmd_restart ;;
      7) cmd_settings ;;
      8) cmd_backup ;;
      9) cmd_restore ;;
      10) cmd_list_backups ;;
      11) cmd_reset_admin ;;
      12) cmd_cert ;;
      13) cmd_telegram ;;
      14) cmd_update ;;
      15) cmd_self_update ;;
      16) cmd_install ;;
      17) cmd_uninstall ;;
      0|q|Q|exit) break ;;
      *) warn "Invalid selection: $pick" ;;
    esac
  done
}

print_usage() {
  cat <<'EOF'
Usage: resid [COMMAND]
Commands:
  install          Run interactive installer / upgrader
  update           Update repo, rebuild & restart (supports --local DIR)
  update-menu      Refresh /usr/local/bin/resid from /opt/resid/resid.sh
  uninstall        Stop stack and remove /opt/resid (supports --purge)
  reset-admin      Generate & set a new one-time admin password
  settings         Show URLs, TLS mode, and active configuration
  start|stop|restart|status
  logs [SVC]       Stream/view logs (api|admin|checkout|caddy|postgres|redis)
  health           Check containers, /api/readyz, postgres, redis, cert expiry
  backup           Create compressed PostgreSQL dump under backups/
  restore FILE     Take pre-restore safety backup and restore FILE
  backups          List available backups
  cert [status|renew]
  telegram         Reconfigure Telegram bot alert settings
EOF
}

main() {
  if [ $# -eq 0 ]; then
    if [ "$HAS_TTY" = "true" ]; then
      show_menu
    else
      print_usage
    fi
    exit 0
  fi

  local sub="$1"
  shift
  case "$sub" in
    start) cmd_start ;;
    stop) cmd_stop ;;
    restart) cmd_restart ;;
    status) cmd_status ;;
    logs) cmd_logs "$@" ;;
    health) cmd_health ;;
    settings) cmd_settings ;;
    backup) cmd_backup ;;
    backups|list-backups) cmd_list_backups ;;
    restore) cmd_restore "$@" ;;
    reset-admin) cmd_reset_admin ;;
    cert) cmd_cert "$@" ;;
    telegram) cmd_telegram ;;
    update) cmd_update "$@" ;;
    update-menu|self-update) cmd_self_update ;;
    install) cmd_install "$@" ;;
    uninstall) cmd_uninstall "$@" ;;
    -h|--help|help) print_usage ;;
    *)
      err "Unknown subcommand: $sub"
      print_usage
      exit 1 ;;
  esac
}

main "$@"
