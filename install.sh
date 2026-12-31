#!/usr/bin/env bash
# ==============================================================================
# Resid (رسید) — Automated Production Installer & Upgrader
# Usage:
#   bash <(curl -fsSL https://raw.githubusercontent.com/AbolfazlTafakori/resid/main/install.sh) [OPTIONS]
#
# Flags (every flag can also be passed as the corresponding RESID_* environment variable):
#   --repo OWNER/REPO       GitHub repository or URL (env: RESID_REPO, default: AbolfazlTafakori/resid)
#   --branch NAME           Git branch to deploy (env: RESID_BRANCH, default: main)
#   --domain NAME           Base domain: panel=NAME, api=api.NAME, checkout=pay.NAME (env: RESID_DOMAIN)
#   --email ADDR            ACME contact email for Let's Encrypt (env: RESID_ACME_EMAIL)
#   --ip-cert               Issue 6-day Let's Encrypt IP certificate (default when domain blank; env: RESID_TLS_MODE=ip)
#   --self-signed           Use Caddy internal self-signed TLS (env: RESID_TLS_MODE=selfsigned)
#   --no-tls                Plain HTTP on :80 (or --http-port) with security warning (env: RESID_TLS_MODE=none)
#   --behind-proxy          Serve plain HTTP on 127.0.0.1 for an existing reverse proxy (nginx/Caddy/etc.) that terminates TLS; requires --domain (env: RESID_BEHIND_PROXY=true)
#   --proxy-http-port PORT  Loopback port the internal Caddy binds in --behind-proxy mode (env: RESID_PROXY_HTTP_PORT, default: 8080)
#   --http-port PORT        Host HTTP port for Caddy (env: CADDY_HTTP_PORT / RESID_HTTP_PORT; auto-fallback 8080+ if 80 busy)
#   --https-port PORT       Host HTTPS port for Caddy (env: CADDY_HTTPS_PORT / RESID_HTTPS_PORT; auto-fallback 8443+ if 443 busy)
#   --admin-email ADDR      Admin login email on fresh seed (env: RESID_ADMIN_EMAIL, default: admin@resid.local)
#   --admin-password PASS   Admin initial password on fresh seed (env: RESID_ADMIN_PASSWORD, auto-generated)
#   --db-password PASS      PostgreSQL password on fresh install (env: RESID_DB_PASSWORD, auto-generated)
#   --telegram-token T      Telegram bot token for operational alerts (env: RESID_TELEGRAM_TOKEN)
#   --telegram-chat ID      Telegram chat ID for alerts (env: RESID_TELEGRAM_CHAT)
#   --simulate-payments     Enable sandbox payment simulation helper (env: RESID_SIMULATE_PAYMENTS=true)
#   -y, --yes               Non-interactive mode (no prompts; env: RESID_YES=true)
#   --uninstall             Stop stack and remove /opt/resid and /usr/local/bin/resid (env: RESID_UNINSTALL=true)
#   --purge                 With --uninstall, also delete Docker volumes, certs, and backups (env: RESID_PURGE=true)
#   --local [DIR]           Install or upgrade from a local directory/repo instead of GitHub (env: RESID_LOCAL_SOURCE)
#   -h, --help              Print this help message and exit
#
# Private repo access: export RESID_GH_TOKEN="ghp_..." before running curl|bash.
# ==============================================================================
set -euo pipefail

# Ensure fd 3 reads interactive answers even when invoked via `bash <(curl ...)`.
HAS_TTY=false
if ( : </dev/tty ) 2>/dev/null; then
  exec 3</dev/tty
  HAS_TTY=true
fi

INSTALL_DIR="${RESID_INSTALL_DIR:-/opt/resid}"
BIN_PATH="${RESID_BIN_PATH:-/usr/local/bin/resid}"

RESID_REPO="${RESID_REPO:-AbolfazlTafakori/resid}"
RESID_BRANCH="${RESID_BRANCH:-main}"
RESID_DOMAIN="${RESID_DOMAIN:-}"
RESID_ACME_EMAIL="${RESID_ACME_EMAIL:-}"
RESID_TLS_MODE="${RESID_TLS_MODE:-}"
RESID_ADMIN_EMAIL="${RESID_ADMIN_EMAIL:-admin@resid.local}"
RESID_ADMIN_PASSWORD="${RESID_ADMIN_PASSWORD:-}"
RESID_DB_PASSWORD="${RESID_DB_PASSWORD:-}"
RESID_TELEGRAM_TOKEN="${RESID_TELEGRAM_TOKEN:-}"
RESID_TELEGRAM_CHAT="${RESID_TELEGRAM_CHAT:-}"
RESID_SIMULATE_PAYMENTS="${RESID_SIMULATE_PAYMENTS:-false}"
RESID_YES="${RESID_YES:-false}"
RESID_UNINSTALL="${RESID_UNINSTALL:-false}"
RESID_PURGE="${RESID_PURGE:-false}"
RESID_LOCAL_SOURCE="${RESID_LOCAL_SOURCE:-}"
RESID_GH_TOKEN="${RESID_GH_TOKEN:-}"
RESID_SKIP_BUILD="${RESID_SKIP_BUILD:-false}"
RESID_SETUP_MODE="${RESID_SETUP_MODE:-}"
RESID_BEHIND_PROXY="${RESID_BEHIND_PROXY:-false}"
RESID_PROXY_HTTP_PORT="${RESID_PROXY_HTTP_PORT:-}"
CADDY_HTTP_PORT="${CADDY_HTTP_PORT:-${RESID_HTTP_PORT:-}}"
CADDY_HTTPS_PORT="${CADDY_HTTPS_PORT:-${RESID_HTTPS_PORT:-}}"
EXPLICIT_HTTP_PORT=false
EXPLICIT_HTTPS_PORT=false
[ -n "$CADDY_HTTP_PORT" ] && EXPLICIT_HTTP_PORT=true
[ -n "$CADDY_HTTPS_PORT" ] && EXPLICIT_HTTPS_PORT=true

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

print_help() {
  sed -n '/^# Usage:/,/^# ====/p' "$0" | sed '$d; s/^# \{0,1\}//'
}

parse_args() {
  while [ $# -gt 0 ]; do
    case "$1" in
      --repo)
        [ $# -ge 2 ] || { err "Missing value for --repo"; exit 1; }
        RESID_REPO="$2"; shift 2 ;;
      --branch)
        [ $# -ge 2 ] || { err "Missing value for --branch"; exit 1; }
        RESID_BRANCH="$2"; shift 2 ;;
      --domain)
        [ $# -ge 2 ] || { err "Missing value for --domain"; exit 1; }
        RESID_DOMAIN="$2"; shift 2 ;;
      --email)
        [ $# -ge 2 ] || { err "Missing value for --email"; exit 1; }
        RESID_ACME_EMAIL="$2"; shift 2 ;;
      --ip-cert)
        RESID_TLS_MODE="ip"; shift ;;
      --self-signed)
        RESID_TLS_MODE="selfsigned"; shift ;;
      --no-tls)
        RESID_TLS_MODE="none"; shift ;;
      --behind-proxy)
        RESID_BEHIND_PROXY="true"; shift ;;
      --proxy-http-port)
        [ $# -ge 2 ] || { err "Missing value for --proxy-http-port"; exit 1; }
        RESID_PROXY_HTTP_PORT="$2"; shift 2 ;;
      --http-port)
        [ $# -ge 2 ] || { err "Missing value for --http-port"; exit 1; }
        CADDY_HTTP_PORT="$2"; EXPLICIT_HTTP_PORT=true; shift 2 ;;
      --https-port)
        [ $# -ge 2 ] || { err "Missing value for --https-port"; exit 1; }
        CADDY_HTTPS_PORT="$2"; EXPLICIT_HTTPS_PORT=true; shift 2 ;;
      --admin-email)
        [ $# -ge 2 ] || { err "Missing value for --admin-email"; exit 1; }
        RESID_ADMIN_EMAIL="$2"; shift 2 ;;
      --admin-password)
        [ $# -ge 2 ] || { err "Missing value for --admin-password"; exit 1; }
        RESID_ADMIN_PASSWORD="$2"; shift 2 ;;
      --db-password)
        [ $# -ge 2 ] || { err "Missing value for --db-password"; exit 1; }
        RESID_DB_PASSWORD="$2"; shift 2 ;;
      --telegram-token)
        [ $# -ge 2 ] || { err "Missing value for --telegram-token"; exit 1; }
        RESID_TELEGRAM_TOKEN="$2"; shift 2 ;;
      --telegram-chat)
        [ $# -ge 2 ] || { err "Missing value for --telegram-chat"; exit 1; }
        RESID_TELEGRAM_CHAT="$2"; shift 2 ;;
      --simulate-payments)
        RESID_SIMULATE_PAYMENTS="true"; shift ;;
      -y|--yes)
        RESID_YES="true"; shift ;;
      --uninstall)
        RESID_UNINSTALL="true"; shift ;;
      --purge)
        RESID_PURGE="true"; shift ;;
      --local)
        if [ $# -ge 2 ] && [ "${2#-}" = "$2" ]; then
          RESID_LOCAL_SOURCE="$2"; shift 2
        else
          RESID_LOCAL_SOURCE="$(pwd)"; shift
        fi ;;
      -h|--help)
        print_help; exit 0 ;;
      *)
        err "Unknown option: $1 (see --help)"
        exit 1 ;;
    esac
  done
}

prompt_tty() {
  local label="$1"
  local default_val="${2:-}"
  local out_var="$3"
  local answer=""

  if [ "$RESID_YES" = "true" ] || [ "$HAS_TTY" != "true" ]; then
    printf -v "$out_var" '%s' "$default_val"
    return 0
  fi

  if [ -n "$default_val" ]; then
    printf '%b?%b %s [%s]: ' "$C_CYAN" "$C_RESET" "$label" "$default_val" >&2
  else
    printf '%b?%b %s: ' "$C_CYAN" "$C_RESET" "$label" >&2
  fi
  IFS= read -r answer <&3 || true
  if [ -z "$answer" ]; then
    answer="$default_val"
  fi
  printf -v "$out_var" '%s' "$answer"
}

prompt_secret_tty() {
  local label="$1"
  local out_var="$2"
  local answer=""

  if [ "$RESID_YES" = "true" ] || [ "$HAS_TTY" != "true" ]; then
    printf -v "$out_var" '%s' ""
    return 0
  fi

  printf '%b?%b %s (leave blank to auto-generate): ' "$C_CYAN" "$C_RESET" "$label" >&2
  IFS= read -r -s answer <&3 || true
  printf '\n' >&2
  printf -v "$out_var" '%s' "$answer"
}

require_root() {
  if [ "${EUID:-$(id -u)}" -ne 0 ]; then
    err "This installer must run as root (try: sudo bash ...)."
    exit 1
  fi
}

run_uninstall() {
  if [ ! -d "$INSTALL_DIR" ]; then
    ok "Resid is not installed ($INSTALL_DIR does not exist). Nothing to remove."
    exit 0
  fi

  if [ "$RESID_YES" != "true" ] && [ "$HAS_TTY" = "true" ]; then
    local confirm=""
    if [ "$RESID_PURGE" = "true" ]; then
      prompt_tty "PURGE Resid AND ALL DATABASE VOLUMES/BACKUPS in $INSTALL_DIR? Type 'yes' to confirm" "no" confirm
    else
      prompt_tty "Uninstall Resid from $INSTALL_DIR (Docker volumes preserved unless --purge)? [y/N]" "n" confirm
    fi
    case "$confirm" in
      y|Y|yes|YES) ;;
      *) info "Uninstall cancelled."; exit 0 ;;
    esac
  fi

  info "Stopping Resid containers..."
  if [ -f "$INSTALL_DIR/docker-compose.prod.yml" ] && command -v docker >/dev/null 2>&1; then
    local compose_args=(-f "$INSTALL_DIR/docker-compose.prod.yml")
    [ -f "$INSTALL_DIR/docker-compose.override.yml" ] && compose_args+=(-f "$INSTALL_DIR/docker-compose.override.yml")
    [ -f "$INSTALL_DIR/.env.prod" ] && compose_args+=(--env-file "$INSTALL_DIR/.env.prod")
    if [ "$RESID_PURGE" = "true" ]; then
      docker compose "${compose_args[@]}" down -v --remove-orphans || true
    else
      docker compose "${compose_args[@]}" down --remove-orphans || true
    fi
  fi

  if command -v systemctl >/dev/null 2>&1 && [ -d /run/systemd/system ]; then
    systemctl disable --now resid-cert-renew.timer 2>/dev/null || true
    rm -f /etc/systemd/system/resid-cert-renew.timer /etc/systemd/system/resid-cert-renew.service
    systemctl daemon-reload 2>/dev/null || true
  fi

  rm -f "$BIN_PATH"
  if [ "$RESID_PURGE" = "true" ]; then
    rm -rf "$INSTALL_DIR"
    ok "Resid purged completely (containers, volumes, backups, and $INSTALL_DIR removed)."
  else
    rm -rf "$INSTALL_DIR"
    ok "Resid uninstalled from $INSTALL_DIR (Docker named volumes retained; re-run --purge to delete volumes)."
  fi
  exit 0
}

detect_os_and_arch() {
  OS_ID="unknown"
  OS_VERSION=""
  if [ -r /etc/os-release ]; then
    # shellcheck disable=SC1091
    . /etc/os-release
    OS_ID="${ID:-unknown}"
    OS_VERSION="${VERSION_ID:-}"
  fi

  ARCH="$(uname -m)"
  case "$ARCH" in
    x86_64|amd64) ARCH="x86_64" ;;
    aarch64|arm64) ARCH="arm64" ;;
    *)
      err "Unsupported CPU architecture: $ARCH (only x86_64 and arm64 are supported)."
      exit 1 ;;
  esac

  case "$OS_ID" in
    ubuntu|debian|fedora|rhel|almalinux|rocky)
      ok "Detected OS: $OS_ID $OS_VERSION ($ARCH)" ;;
    *)
      warn "Unrecognized distro '$OS_ID' ($ARCH). Supported: ubuntu, debian, fedora, rhel, almalinux, rocky. Continuing carefully..." ;;
  esac
}

install_prereqs() {
  local missing=()
  command -v curl >/dev/null 2>&1 || missing+=(curl)
  command -v git >/dev/null 2>&1 || missing+=(git)
  command -v openssl >/dev/null 2>&1 || missing+=(openssl)
  command -v tar >/dev/null 2>&1 || missing+=(tar)
  command -v gzip >/dev/null 2>&1 || missing+=(gzip)

  if [ "${#missing[@]}" -gt 0 ]; then
    info "Installing missing base tools: ${missing[*]}..."
    case "$OS_ID" in
      ubuntu|debian)
        export DEBIAN_FRONTEND=noninteractive
        apt-get update -qq
        apt-get install -y -qq "${missing[@]}" ca-certificates dnsutils >/dev/null ;;
      fedora|rhel|almalinux|rocky)
        local pkg_mgr="dnf"
        command -v dnf >/dev/null 2>&1 || pkg_mgr="yum"
        "$pkg_mgr" install -y -q "${missing[@]}" ca-certificates bind-utils >/dev/null ;;
      *)
        warn "Please ensure ${missing[*]} are installed." ;;
    esac
  fi

  if ! command -v docker >/dev/null 2>&1 || ! docker compose version >/dev/null 2>&1; then
    info "Docker / Compose plugin not detected — installing via https://get.docker.com..."
    if ! (curl -fsSL --connect-timeout 15 https://get.docker.com | sh); then
      warn "get.docker.com failed or blocked — attempting distro package fallback..."
      if [ "$OS_ID" = "ubuntu" ] || [ "$OS_ID" = "debian" ]; then
        export DEBIAN_FRONTEND=noninteractive
        apt-get update -qq
        apt-get install -y -qq docker.io docker-compose-v2 >/dev/null
      fi
    fi
    if command -v systemctl >/dev/null 2>&1 && [ -d /run/systemd/system ]; then
      systemctl enable --now docker || true
    fi
  fi
  docker compose version >/dev/null 2>&1 || { err "Docker Compose plugin failed to install."; exit 1; }
  ok "Docker and Compose plugin ready: $(docker compose version --short 2>/dev/null || echo ok)"
}

get_server_ip() {
  local ip=""
  ip="$(curl -4fsSL --max-time 4 https://api.ipify.org 2>/dev/null || true)"
  [ -n "$ip" ] || ip="$(curl -4fsSL --max-time 4 https://ifconfig.me 2>/dev/null || true)"
  [ -n "$ip" ] || ip="$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i=="src") {print $(i+1); exit}}' || true)"
  [ -n "$ip" ] || ip="$(hostname -I 2>/dev/null | awk '{print $1}' || true)"
  printf '%s' "${ip:-127.0.0.1}"
}

resolve_ipv4_list() {
  local host="$1"
  local out=""
  if command -v getent >/dev/null 2>&1; then
    out="$(getent ahostsv4 "$host" 2>/dev/null | awk '{print $1}' | sort -u || true)"
  fi
  if [ -z "$out" ] && command -v dig >/dev/null 2>&1; then
    out="$(dig +short -t A "$host" 2>/dev/null | grep -E '^[0-9]+\.' || true)"
  fi
  printf '%s' "$out"
}

domain_points_here() {
  local domain="$1"
  local server_ip="$2"
  local all_ok=0
  local host resolved

  for host in "$domain" "api.$domain" "pay.$domain"; do
    resolved="$(resolve_ipv4_list "$host")"
    if grep -qx "$server_ip" <<< "$resolved"; then
      ok "DNS check passed: $host -> $server_ip"
    else
      warn "DNS check warning: '$host' resolved to [${resolved:-NONE}], expected server IP '$server_ip'"
      all_ok=1
    fi
  done
  return "$all_ok"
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

get_env_val() {
  local file="$1"
  local key="$2"
  [ -f "$file" ] || return 0
  awk -v k="$key" '
    index($0, k "=") == 1 {
      val = substr($0, length(k) + 2)
      print val
      exit
    }
  ' "$file"
}

is_placeholder_secret() {
  local val="$1"
  [ -z "$val" ] || grep -qE 'CHANGE_ME|REPLACE_WITH|change-me' <<< "$val"
}

generate_hex_secret() {
  openssl rand -hex "${1:-32}"
}

sync_repo() {
  local preserved_tmp=""
  if [ -d "$INSTALL_DIR" ]; then
    preserved_tmp="$(mktemp -d)"
    [ -f "$INSTALL_DIR/.env.prod" ] && cp -a "$INSTALL_DIR/.env.prod" "$preserved_tmp/.env.prod"
    [ -f "$INSTALL_DIR/install-result.env" ] && cp -a "$INSTALL_DIR/install-result.env" "$preserved_tmp/install-result.env"
    [ -d "$INSTALL_DIR/certs" ] && cp -a "$INSTALL_DIR/certs" "$preserved_tmp/certs"
    [ -d "$INSTALL_DIR/backups" ] && cp -a "$INSTALL_DIR/backups" "$preserved_tmp/backups"
  fi

  if [ -n "$RESID_LOCAL_SOURCE" ]; then
    [ -d "$RESID_LOCAL_SOURCE" ] || { err "--local directory not found: $RESID_LOCAL_SOURCE"; exit 1; }
    info "Syncing source from local path $RESID_LOCAL_SOURCE -> $INSTALL_DIR..."
    mkdir -p "$INSTALL_DIR"
    tar -C "$RESID_LOCAL_SOURCE" \
      --exclude='.git' \
      --exclude='node_modules' \
      --exclude='.next' \
      --exclude='.turbo' \
      --exclude='coverage' \
      --exclude='apps/android/.gradle' \
      --exclude='apps/android/build' \
      --exclude='apps/android/app/build' \
      --exclude='apps/android/bank-notif-test/build' \
      --exclude='.env.prod' \
      --exclude='install-result.env' \
      -cf - . | tar -C "$INSTALL_DIR" -xf -
  elif [ -d "$INSTALL_DIR/.git" ]; then
    info "Updating existing checkout in $INSTALL_DIR (branch: $RESID_BRANCH)..."
    local pull_url
    if grep -qE '^(https?://|git@|file://)' <<< "$RESID_REPO"; then
      pull_url="$RESID_REPO"
    elif [ -n "$RESID_GH_TOKEN" ]; then
      pull_url="https://x-access-token:${RESID_GH_TOKEN}@github.com/${RESID_REPO}.git"
    else
      pull_url="https://github.com/${RESID_REPO}.git"
    fi
    if ! git -C "$INSTALL_DIR" fetch --depth 1 "$pull_url" "$RESID_BRANCH"; then
      err "Failed to fetch $RESID_REPO ($RESID_BRANCH)."
      exit 1
    fi
    git -C "$INSTALL_DIR" reset --hard FETCH_HEAD
    git -C "$INSTALL_DIR" remote set-url origin "https://github.com/${RESID_REPO}.git" 2>/dev/null || true
  else
    local clone_url=""
    if grep -qE '^(https?://|git@|file://)' <<< "$RESID_REPO"; then
      clone_url="$RESID_REPO"
    elif [ -n "$RESID_GH_TOKEN" ]; then
      clone_url="https://x-access-token:${RESID_GH_TOKEN}@github.com/${RESID_REPO}.git"
    else
      clone_url="https://github.com/${RESID_REPO}.git"
    fi
    info "Cloning $RESID_REPO ($RESID_BRANCH) -> $INSTALL_DIR..."
    local git_err=""
    if ! git_err="$(git clone --depth 1 --branch "$RESID_BRANCH" "$clone_url" "$INSTALL_DIR" 2>&1)"; then
      err "git clone failed: $git_err"
      cat >&2 <<'EOF'

Fallbacks if GitHub is blocked or repository is private:
  1) Proxy env:     export HTTPS_PROXY="http://127.0.0.1:7890" HTTP_PROXY="http://127.0.0.1:7890"
  2) SSH URL:       RESID_REPO="git@github.com:OWNER/REPO.git" bash install.sh
  3) Offline/mirror: git clone from mirror or unbundle resid.bundle, then run --local /path/to/resid
EOF
      exit 1
    fi
    if ! grep -qE '^(https?://|git@|file://)' <<< "$RESID_REPO"; then
      git -C "$INSTALL_DIR" remote set-url origin "https://github.com/${RESID_REPO}.git"
    fi
  fi

  if [ -n "$preserved_tmp" ]; then
    [ -f "$preserved_tmp/.env.prod" ] && cp -a "$preserved_tmp/.env.prod" "$INSTALL_DIR/.env.prod"
    [ -f "$preserved_tmp/install-result.env" ] && cp -a "$preserved_tmp/install-result.env" "$INSTALL_DIR/install-result.env"
    if [ -d "$preserved_tmp/certs" ]; then
      mkdir -p "$INSTALL_DIR/certs"
      cp -a "$preserved_tmp/certs/." "$INSTALL_DIR/certs/"
    fi
    if [ -d "$preserved_tmp/backups" ]; then
      mkdir -p "$INSTALL_DIR/backups"
      cp -a "$preserved_tmp/backups/." "$INSTALL_DIR/backups/"
    fi
    rm -rf "$preserved_tmp"
  fi
  mkdir -p "$INSTALL_DIR/certs" "$INSTALL_DIR/backups"
}

# Preserve a behind-proxy deployment (and its loopback port / domain) across
# re-runs, so operators do not have to re-pass --behind-proxy every time. Reads
# the values the previous install persisted into .env.prod.
load_persisted_deploy_settings() {
  local env_file="$INSTALL_DIR/.env.prod"
  [ -f "$env_file" ] || return 0

  local saved_mode saved_pport saved_site
  saved_mode="$(get_env_val "$env_file" "RESID_TLS_MODE")"
  saved_pport="$(get_env_val "$env_file" "RESID_PROXY_HTTP_PORT")"

  # Only auto-restore proxy mode when the caller did not force a TLS choice.
  if [ "$RESID_BEHIND_PROXY" != "true" ] && [ -z "$RESID_TLS_MODE" ] && [ "$saved_mode" = "proxy" ]; then
    RESID_BEHIND_PROXY="true"
  fi
  if [ -z "$RESID_PROXY_HTTP_PORT" ] && [ -n "$saved_pport" ]; then
    RESID_PROXY_HTTP_PORT="$saved_pport"
  fi
  if [ -z "$RESID_DOMAIN" ]; then
    saved_site="$(get_env_val "$env_file" "RESID_SITE_ADDRESS")"
    saved_site="${saved_site#http://}"
    saved_site="${saved_site#https://}"
    case "$saved_site" in
      ''|:*) ;;
      *) RESID_DOMAIN="$saved_site" ;;
    esac
  fi
}

run_wizard() {
  # Behind-proxy is non-interactive by nature: the external proxy owns TLS, so
  # there is nothing to ask beyond the domain and admin identity.
  if [ "$RESID_BEHIND_PROXY" = "true" ]; then
    RESID_TLS_MODE="proxy"
    if [ "$RESID_YES" != "true" ] && [ "$HAS_TTY" = "true" ]; then
      prompt_tty "Base domain served by your reverse proxy (panel=NAME, api.NAME, pay.NAME)" "$RESID_DOMAIN" RESID_DOMAIN
      prompt_tty "Admin email" "$RESID_ADMIN_EMAIL" RESID_ADMIN_EMAIL
      if [ -z "$RESID_ADMIN_PASSWORD" ]; then
        prompt_secret_tty "Admin initial password" RESID_ADMIN_PASSWORD
      fi
    fi
    return 0
  fi

  if [ "$RESID_YES" = "true" ] || [ "$HAS_TTY" != "true" ]; then
    if [ -n "$RESID_DOMAIN" ]; then
      RESID_TLS_MODE="domain"
    elif [ -z "$RESID_TLS_MODE" ]; then
      RESID_TLS_MODE="ip"
    fi
    return 0
  fi

  printf '\n%b+----------------------------------------------------------+%b\n' "$C_BOLD" "$C_RESET"
  printf '%b|           Resid Payment Gateway — Setup Wizard           |%b\n' "$C_BOLD" "$C_RESET"
  printf '%b+----------------------------------------------------------+%b\n\n' "$C_BOLD" "$C_RESET"

  local mode_choice="1"
  if [ -z "$RESID_SETUP_MODE" ]; then
    printf '  1) Automatic setup (recommended — 3 questions)\n' >&2
    printf '  2) Manual setup (full custom options)\n' >&2
    prompt_tty "Choose installation mode [1-2]" "1" mode_choice
    if [ "$mode_choice" = "2" ]; then
      RESID_SETUP_MODE="manual"
    else
      RESID_SETUP_MODE="auto"
    fi
  fi

  if [ "$RESID_SETUP_MODE" = "auto" ]; then
    prompt_tty "Domain name (leave blank for server IP)" "$RESID_DOMAIN" RESID_DOMAIN
    if [ -n "$RESID_DOMAIN" ]; then
      RESID_TLS_MODE="domain"
      if ! domain_points_here "$RESID_DOMAIN" "$SERVER_IP"; then
        local cont=""
        prompt_tty "DNS does not point to $SERVER_IP yet. Continue anyway? [y/N]" "n" cont
        case "$cont" in y|Y|yes|YES) ;; *) exit 1 ;; esac
      fi
    else
      local use_ip_cert="Y"
      prompt_tty "Request Let's Encrypt 6-day IP certificate (requires port 80 open)? [Y/n]" "Y" use_ip_cert
      case "$use_ip_cert" in
        n|N|no|NO) RESID_TLS_MODE="selfsigned" ;;
        *) RESID_TLS_MODE="ip" ;;
      esac
    fi
    local _db_confirm=""
    prompt_tty "Database stays PostgreSQL inside Docker (isolated internal network)?" "yes" _db_confirm
    return 0
  fi

  # Manual setup
  prompt_tty "Base domain (blank = no domain: configures NAME, api.NAME, pay.NAME)" "$RESID_DOMAIN" RESID_DOMAIN
  if [ -n "$RESID_DOMAIN" ]; then
    RESID_TLS_MODE="domain"
    if ! domain_points_here "$RESID_DOMAIN" "$SERVER_IP"; then
      local cont=""
      prompt_tty "DNS mismatch detected. Continue with domain '$RESID_DOMAIN' anyway? [y/N]" "n" cont
      case "$cont" in y|Y|yes|YES) ;; *) exit 1 ;; esac
    fi
    prompt_tty "ACME email for Let's Encrypt notifications (optional)" "$RESID_ACME_EMAIL" RESID_ACME_EMAIL
  else
    printf '\nSSL Mode (no domain):\n' >&2
    printf '  1) Let'\''s Encrypt 6-day IP certificate (default; requires port 80 free)\n' >&2
    printf '  2) Self-signed TLS (Caddy internal CA)\n' >&2
    printf '  3) No TLS — plain HTTP (INSECURE for card data!)\n' >&2
    local ssl_choice="1"
    case "$RESID_TLS_MODE" in
      selfsigned) ssl_choice="2" ;;
      none) ssl_choice="3" ;;
      *) ssl_choice="1" ;;
    esac
    prompt_tty "Select SSL mode [1-3]" "$ssl_choice" ssl_choice
    case "$ssl_choice" in
      2) RESID_TLS_MODE="selfsigned" ;;
      3) RESID_TLS_MODE="none" ;;
      *) RESID_TLS_MODE="ip" ;;
    esac
  fi

  prompt_tty "Admin email" "$RESID_ADMIN_EMAIL" RESID_ADMIN_EMAIL
  if [ -z "$RESID_ADMIN_PASSWORD" ]; then
    prompt_secret_tty "Admin initial password" RESID_ADMIN_PASSWORD
  fi
  prompt_tty "Telegram Bot Token (optional; blank = disabled)" "$RESID_TELEGRAM_TOKEN" RESID_TELEGRAM_TOKEN
  if [ -n "$RESID_TELEGRAM_TOKEN" ]; then
    prompt_tty "Telegram Alert Chat ID" "$RESID_TELEGRAM_CHAT" RESID_TELEGRAM_CHAT
  fi
  local sim_choice="n"
  prompt_tty "Enable sandbox simulated payments endpoint? [y/N]" "n" sim_choice
  case "$sim_choice" in
    y|Y|yes|YES) RESID_SIMULATE_PAYMENTS="true" ;;
    *) RESID_SIMULATE_PAYMENTS="false" ;;
  esac

  prompt_tty "Host HTTP port for Caddy (if 80 is busy, e.g. 8080)" "${CADDY_HTTP_PORT:-80}" CADDY_HTTP_PORT
  if [ "$RESID_TLS_MODE" != "none" ]; then
    prompt_tty "Host HTTPS port for Caddy (if 443 is busy, e.g. 8443)" "${CADDY_HTTPS_PORT:-443}" CADDY_HTTPS_PORT
  fi
}

is_valid_port() {
  case "${1:-}" in
    ''|*[!0-9]*) return 1 ;;
    *) [ "$1" -ge 1 ] && [ "$1" -le 65535 ] ;;
  esac
}

get_resid_caddy_host_port() {
  local container_port="$1"
  [ -f "$INSTALL_DIR/docker-compose.prod.yml" ] || return 0
  compose_cmd port caddy "$container_port" 2>/dev/null | awk -F: '{print $NF}' | head -n1 || true
}

is_tcp_port_busy() {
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
    if python3 -c "import socket,sys; s=socket.socket();
try: s.bind(('0.0.0.0', int(sys.argv[1])))
except OSError: sys.exit(0)
finally: s.close()
sys.exit(1)" "$port" 2>/dev/null; then
      return 0
    fi
  fi
  return 1
}

pick_free_port() {
  local preferred="$1"
  local fallback_start="$2"
  local avoid_port="${3:-}"
  local own_port="${4:-}"

  if [ -n "$own_port" ] && [ "$preferred" = "$own_port" ] && [ "$preferred" != "$avoid_port" ]; then
    printf '%s' "$preferred"
    return 0
  fi
  if [ "$preferred" != "$avoid_port" ] && ! is_tcp_port_busy "$preferred"; then
    printf '%s' "$preferred"
    return 0
  fi

  local candidate="$fallback_start"
  local limit=$((fallback_start + 50))
  while [ "$candidate" -le "$limit" ]; do
    if [ "$candidate" != "$avoid_port" ] && { [ -n "$own_port" ] && [ "$candidate" = "$own_port" ] || ! is_tcp_port_busy "$candidate"; }; then
      printf '%s' "$candidate"
      return 0
    fi
    candidate=$((candidate + 1))
  done
  printf '%s' "$fallback_start"
}

resolve_proxy_ports() {
  # In behind-proxy mode the internal Caddy never binds host 80/443; it listens
  # on a loopback port that the external reverse proxy forwards to.
  if [ "$RESID_TLS_MODE" = "proxy" ]; then
    [ -n "$RESID_PROXY_HTTP_PORT" ] || RESID_PROXY_HTTP_PORT=8080
    is_valid_port "$RESID_PROXY_HTTP_PORT" || { err "Invalid --proxy-http-port: $RESID_PROXY_HTTP_PORT"; exit 1; }
    CADDY_HTTP_PORT="$RESID_PROXY_HTTP_PORT"
    CADDY_HTTPS_PORT=443
    return 0
  fi

  local env_file="$INSTALL_DIR/.env.prod"
  local saved_http="" saved_https=""
  if [ -f "$env_file" ]; then
    saved_http="$(get_env_val "$env_file" "CADDY_HTTP_PORT")"
    saved_https="$(get_env_val "$env_file" "CADDY_HTTPS_PORT")"
  fi

  local own_http own_https
  own_http="$(get_resid_caddy_host_port 80)"
  own_https="$(get_resid_caddy_host_port 443)"

  local desired_http="${CADDY_HTTP_PORT:-${saved_http:-80}}"
  local desired_https="${CADDY_HTTPS_PORT:-${saved_https:-443}}"

  is_valid_port "$desired_http" || { err "Invalid CADDY_HTTP_PORT: $desired_http"; exit 1; }
  is_valid_port "$desired_https" || { err "Invalid CADDY_HTTPS_PORT: $desired_https"; exit 1; }

  if [ "$EXPLICIT_HTTP_PORT" != "true" ]; then
    local free_http
    free_http="$(pick_free_port "$desired_http" 8080 "" "$own_http")"
    if [ "$free_http" != "$desired_http" ]; then
      warn "Port $desired_http is already in use on host — falling back to HTTP port $free_http."
    fi
    CADDY_HTTP_PORT="$free_http"
  else
    CADDY_HTTP_PORT="$desired_http"
  fi

  if [ "$EXPLICIT_HTTPS_PORT" != "true" ]; then
    local free_https
    free_https="$(pick_free_port "$desired_https" 8443 "$CADDY_HTTP_PORT" "$own_https")"
    if [ "$free_https" != "$desired_https" ]; then
      warn "Port $desired_https is already in use on host — falling back to HTTPS port $free_https."
    fi
    CADDY_HTTPS_PORT="$free_https"
  else
    CADDY_HTTPS_PORT="$desired_https"
  fi

  if [ "$CADDY_HTTP_PORT" = "$CADDY_HTTPS_PORT" ]; then
    err "CADDY_HTTP_PORT ($CADDY_HTTP_PORT) and CADDY_HTTPS_PORT ($CADDY_HTTPS_PORT) cannot be identical."
    exit 1
  fi
}

ensure_compose_override() {
  mkdir -p "$INSTALL_DIR/data/releases" "$INSTALL_DIR/data/brands"
  chown -R 1000:1000 "$INSTALL_DIR/data" 2>/dev/null || chmod -R a+rwX "$INSTALL_DIR/data"

  if [ "$RESID_TLS_MODE" = "proxy" ]; then
    # Publish the internal Caddy only on loopback; the external reverse proxy
    # reaches it there. !override replaces the base service's host 80/443 ports
    # so nothing binds the public ports an existing proxy already owns.
    cat > "$INSTALL_DIR/docker-compose.override.yml" <<EOF
services:
  api:
    volumes:
      - ./data/releases:/app/apps/api/data/releases
      - ./data/brands:/app/apps/api/data/brands
  caddy:
    ports: !override
      - "127.0.0.1:${RESID_PROXY_HTTP_PORT}:80"
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - ./certs:/etc/caddy/certs:ro
EOF
    return 0
  fi

  cat > "$INSTALL_DIR/docker-compose.override.yml" <<'EOF'
services:
  api:
    volumes:
      - ./data/releases:/app/apps/api/data/releases
      - ./data/brands:/app/apps/api/data/brands
  caddy:
    ports:
      - "${CADDY_HTTP_PORT:-80}:80"
      - "${CADDY_HTTPS_PORT:-443}:443"
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - ./certs:/etc/caddy/certs:ro
EOF
}

write_renew_script_and_timer() {
  cat > "$INSTALL_DIR/renew-cert.sh" <<EOF
#!/usr/bin/env bash
set -euo pipefail
INSTALL_DIR="$INSTALL_DIR"
SERVER_IP="\$(awk -F= '/^RESID_SERVER_IP=/{print \$2; exit}' "\$INSTALL_DIR/.env.prod" 2>/dev/null || echo "$SERVER_IP")"
ACME_BIN="\$INSTALL_DIR/.acme.sh/acme.sh"

if [ ! -x "\$ACME_BIN" ]; then
  echo "[resid-cert] acme.sh not installed at \$ACME_BIN" >&2
  exit 1
fi

docker compose -f "\$INSTALL_DIR/docker-compose.prod.yml" -f "\$INSTALL_DIR/docker-compose.override.yml" --env-file "\$INSTALL_DIR/.env.prod" stop caddy || true
trap 'docker compose -f "\$INSTALL_DIR/docker-compose.prod.yml" -f "\$INSTALL_DIR/docker-compose.override.yml" --env-file "\$INSTALL_DIR/.env.prod" start caddy || true' EXIT

"\$ACME_BIN" --home "\$INSTALL_DIR/.acme.sh" --renew -d "\$SERVER_IP" --force || \\
  "\$ACME_BIN" --home "\$INSTALL_DIR/.acme.sh" --issue --standalone --httpport 80 --server letsencrypt -d "\$SERVER_IP" --force

"\$ACME_BIN" --home "\$INSTALL_DIR/.acme.sh" --install-cert -d "\$SERVER_IP" \\
  --fullchain-file "\$INSTALL_DIR/certs/ip/fullchain.pem" \\
  --key-file "\$INSTALL_DIR/certs/ip/privkey.pem"
chmod 644 "\$INSTALL_DIR/certs/ip/fullchain.pem"
chmod 600 "\$INSTALL_DIR/certs/ip/privkey.pem"
EOF
  chmod 700 "$INSTALL_DIR/renew-cert.sh"

  cat > /etc/systemd/system/resid-cert-renew.service <<EOF
[Unit]
Description=Resid Let's Encrypt IP Certificate Renewal
After=network-online.target docker.service
Requires=docker.service

[Service]
Type=oneshot
ExecStart=$INSTALL_DIR/renew-cert.sh
EOF

  cat > /etc/systemd/system/resid-cert-renew.timer <<'EOF'
[Unit]
Description=Run Resid IP certificate renewal every 6 hours

[Timer]
OnBootSec=6h
OnUnitActiveSec=6h
Persistent=true

[Install]
WantedBy=timers.target
EOF

  if command -v systemctl >/dev/null 2>&1 && [ -d /run/systemd/system ]; then
    systemctl daemon-reload
    systemctl enable --now resid-cert-renew.timer || true
  fi
}

issue_ip_cert_or_fallback() {
  local server_ip="$1"
  mkdir -p "$INSTALL_DIR/certs/ip"

  # Ensure port 80 is free BEFORE Caddy starts
  if [ -f "$INSTALL_DIR/docker-compose.prod.yml" ]; then
    local c_args=(-f "$INSTALL_DIR/docker-compose.prod.yml")
    [ -f "$INSTALL_DIR/docker-compose.override.yml" ] && c_args+=(-f "$INSTALL_DIR/docker-compose.override.yml")
    docker compose "${c_args[@]}" stop caddy 2>/dev/null || true
  fi

  if [ -s "$INSTALL_DIR/certs/ip/fullchain.pem" ] && [ -s "$INSTALL_DIR/certs/ip/privkey.pem" ]; then
    if openssl x509 -checkend 86400 -noout -in "$INSTALL_DIR/certs/ip/fullchain.pem" 2>/dev/null; then
      ok "Existing valid IP certificate found in $INSTALL_DIR/certs/ip/"
      write_renew_script_and_timer
      return 0
    fi
  fi

  info "Attempting Let's Encrypt 6-day IP certificate issuance for $server_ip (port 80 HTTP-01)..."
  local acme_bin="$INSTALL_DIR/.acme.sh/acme.sh"
  if [ ! -x "$acme_bin" ]; then
    if ! curl -fsSL https://get.acme.sh | sh -s -- --nocron --home "$INSTALL_DIR/.acme.sh" >/dev/null 2>&1; then
      warn "Could not install acme.sh cleanly. Falling back to self-signed TLS (Caddy internal CA)."
      RESID_TLS_MODE="selfsigned"
      return 0
    fi
  fi

  local issue_ok=false
  if "$acme_bin" --home "$INSTALL_DIR/.acme.sh" --issue --standalone --httpport 80 --server letsencrypt --certificate-profile shortlived -d "$server_ip" ${RESID_ACME_EMAIL:+--accountemail "$RESID_ACME_EMAIL"} >/dev/null 2>&1; then
    issue_ok=true
  elif "$acme_bin" --home "$INSTALL_DIR/.acme.sh" --issue --standalone --httpport 80 --server letsencrypt -d "$server_ip" ${RESID_ACME_EMAIL:+--accountemail "$RESID_ACME_EMAIL"} >/dev/null 2>&1; then
    issue_ok=true
  fi

  if [ "$issue_ok" = "true" ] && "$acme_bin" --home "$INSTALL_DIR/.acme.sh" --install-cert -d "$server_ip" \
    --fullchain-file "$INSTALL_DIR/certs/ip/fullchain.pem" \
    --key-file "$INSTALL_DIR/certs/ip/privkey.pem" >/dev/null 2>&1; then
    chmod 644 "$INSTALL_DIR/certs/ip/fullchain.pem"
    chmod 600 "$INSTALL_DIR/certs/ip/privkey.pem"
    write_renew_script_and_timer
    ok "Let's Encrypt IP certificate issued for $server_ip (6h renewal timer configured)."
  else
    warn "Let's Encrypt IP certificate issuance failed (port 80 unreachable or private IP). Falling back to self-signed TLS."
    RESID_TLS_MODE="selfsigned"
  fi
}

write_caddyfile() {
  local mode="$1"
  local server_ip="$2"
  local https_suffix=""
  [ "$CADDY_HTTPS_PORT" != "443" ] && https_suffix=":$CADDY_HTTPS_PORT"
  local caddy_path="$INSTALL_DIR/Caddyfile"

  : > "$caddy_path"
  if [ "$mode" = "domain" ]; then
    {
      printf '{\n'
      [ -n "$RESID_ACME_EMAIL" ] && printf '\temail %s\n' "$RESID_ACME_EMAIL"
      [ "$CADDY_HTTPS_PORT" != "443" ] && printf '\tauto_https disable_redirects\n'
      printf '}\n\n'
    } >> "$caddy_path"
  elif [ "$mode" = "ip" ] || [ "$mode" = "selfsigned" ]; then
    printf '{\n\tdefault_sni %s\n}\n\n' "$server_ip" >> "$caddy_path"
  fi

  cat >> "$caddy_path" <<EOF
(resid_security_headers_tls) {
	encode zstd gzip
	header {
		Strict-Transport-Security "max-age=31536000; includeSubDomains"
		X-Content-Type-Options "nosniff"
		Referrer-Policy "no-referrer"
		X-Frame-Options "DENY"
		Permissions-Policy "camera=(), microphone=(), geolocation=()"
		-Server
	}
}

(resid_security_headers_http) {
	encode zstd gzip
	header {
		X-Content-Type-Options "nosniff"
		Referrer-Policy "no-referrer"
		X-Frame-Options "DENY"
		Permissions-Policy "camera=(), microphone=(), geolocation=()"
		-Server
	}
}

(resid_api_routes) {
	import resid_security_headers_tls
	@metrics path /metrics
	handle @metrics {
		respond "Forbidden" 403
	}
	handle {
		reverse_proxy api:3001
	}
}

(resid_checkout_routes) {
	import resid_security_headers_tls
	@public_poll path /v1/public/*
	handle @public_poll {
		header Cache-Control "private, no-store"
		reverse_proxy api:3001
	}
	@site_brand path /brand/tazhadpay-*.png
	handle @site_brand {
		reverse_proxy checkout:3002
	}
	@public_assets path /dl/* /brand/*
	handle @public_assets {
		reverse_proxy api:3001
	}
	@checkout_preview path /p/preview
	handle @checkout_preview {
		header -X-Frame-Options
		header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https: http:; font-src 'self' data:; connect-src 'self' {\$RESID_PUBLIC_API_ORIGIN:}; base-uri 'self'; form-action 'self'; object-src 'none'"
		reverse_proxy checkout:3002
	}
	handle {
		header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https: http:; font-src 'self' data:; connect-src 'self' {\$RESID_PUBLIC_API_ORIGIN:}; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'"
		reverse_proxy checkout:3002
	}
}

(resid_single_host_routes) {
	@metrics path /metrics
	handle @metrics {
		respond "Forbidden" 403
	}
	@admin_api path /api/auth/* /api/bff/* /api/merchant-bff/*
	handle @admin_api {
		reverse_proxy admin:3000
	}
	@checkout_preview path /p/preview
	handle @checkout_preview {
		header -X-Frame-Options
		header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https: http:; font-src 'self' data:; connect-src 'self' {\$RESID_PUBLIC_API_ORIGIN:}; frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'"
		reverse_proxy checkout:3002
	}
	@checkout_paths path / /demo/* /p/* /pay/* /download /api/poll/* /api/pay-start/* /api/cancel/* /api-reference.html /openapi.json /docs
	handle @checkout_paths {
		header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https: http:; font-src 'self' data:; connect-src 'self' {\$RESID_PUBLIC_API_ORIGIN:}; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'"
		reverse_proxy checkout:3002
	}
	@next_static path /_next/* /icon.svg
	handle @next_static {
		reverse_proxy admin:3000 {
			@not_found status 404
			handle_response @not_found {
				reverse_proxy checkout:3002
			}
		}
	}
	@site_brand path /brand/tazhadpay-*.png
	handle @site_brand {
		reverse_proxy checkout:3002
	}
	@direct_api path /v1/* /dl/* /brand/* /healthz /readyz
	handle @direct_api {
		reverse_proxy api:3001
	}
	handle_path /api/* {
		reverse_proxy api:3001
	}
	handle {
		header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'"
		reverse_proxy admin:3000
	}
}

EOF

  case "$mode" in
    domain)
      if [ "$CADDY_HTTPS_PORT" != "443" ]; then
        cat >> "$caddy_path" <<EOF
:80 {
	redir https://{host}:${CADDY_HTTPS_PORT}{uri} 308
}

EOF
      fi
      cat >> "$caddy_path" <<'EOF'
{$RESID_CHECKOUT_ADDRESS} {
	import resid_checkout_routes
}

{$RESID_API_ADDRESS} {
	import resid_api_routes
}

{$RESID_SITE_ADDRESS} {
	import resid_security_headers_tls
	import resid_single_host_routes
}
EOF
      ;;
    ip)
      cat >> "$caddy_path" <<EOF
:80 {
	redir https://${server_ip}${https_suffix}{uri} 308
}

https://${server_ip} {
	tls /etc/caddy/certs/ip/fullchain.pem /etc/caddy/certs/ip/privkey.pem
	import resid_security_headers_tls
	import resid_single_host_routes
}
EOF
      ;;
    selfsigned)
      cat >> "$caddy_path" <<EOF
:80 {
	redir https://{host}${https_suffix}{uri} 308
}

https://${server_ip}, https://127.0.0.1, https://localhost {
	tls internal
	import resid_security_headers_tls
	import resid_single_host_routes
}
EOF
      ;;
    none)
      cat >> "$caddy_path" <<'EOF'
:80 {
	import resid_security_headers_http
	import resid_single_host_routes
}
EOF
      ;;
    proxy)
      # Three HTTP vhosts (http:// scheme disables Caddy auto-HTTPS/ACME) with no
      # :80->:443 redirect; the external reverse proxy terminates TLS upstream.
      cat >> "$caddy_path" <<'EOF'
{$RESID_CHECKOUT_ADDRESS} {
	import resid_checkout_routes
}

{$RESID_API_ADDRESS} {
	import resid_api_routes
}

{$RESID_SITE_ADDRESS} {
	import resid_security_headers_tls
	import resid_single_host_routes
}
EOF
      ;;
  esac
}

configure_env_and_proxy() {
  local env_file="$INSTALL_DIR/.env.prod"
  local server_ip="$1"

  if [ ! -f "$env_file" ]; then
    cp "$INSTALL_DIR/.env.prod.example" "$env_file"
    chmod 600 "$env_file"
  fi

  local cur_pg cur_jwt cur_jwt_ref cur_enc cur_met
  cur_pg="$(get_env_val "$env_file" "POSTGRES_PASSWORD")"
  cur_jwt="$(get_env_val "$env_file" "JWT_SECRET")"
  cur_jwt_ref="$(get_env_val "$env_file" "JWT_REFRESH_SECRET")"
  cur_enc="$(get_env_val "$env_file" "APP_ENCRYPTION_KEY")"
  cur_met="$(get_env_val "$env_file" "METRICS_TOKEN")"

  if is_placeholder_secret "$cur_pg"; then
    cur_pg="${RESID_DB_PASSWORD:-$(generate_hex_secret 16)}"
    set_env "$env_file" "POSTGRES_PASSWORD" "$cur_pg"
  fi
  if is_placeholder_secret "$cur_jwt"; then
    set_env "$env_file" "JWT_SECRET" "$(generate_hex_secret 32)"
  fi
  if is_placeholder_secret "$cur_jwt_ref"; then
    set_env "$env_file" "JWT_REFRESH_SECRET" "$(generate_hex_secret 32)"
  fi
  if is_placeholder_secret "$cur_enc"; then
    cur_enc="$(generate_hex_secret 32)"
    set_env "$env_file" "APP_ENCRYPTION_KEY" "$cur_enc"
    warn "Generated APP_ENCRYPTION_KEY (64 hex chars). It encrypts stored card PANs & secrets — back up .env.prod alongside DB dumps!"
  fi
  if is_placeholder_secret "$cur_met"; then
    set_env "$env_file" "METRICS_TOKEN" "$(generate_hex_secret 24)"
  fi

  if [ "$RESID_TLS_MODE" = "ip" ]; then
    if [ "$CADDY_HTTP_PORT" != "80" ]; then
      warn "Port 80 is busy on host (using HTTP port $CADDY_HTTP_PORT). Let's Encrypt IP cert requires port 80 — falling back to self-signed TLS."
      RESID_TLS_MODE="selfsigned"
    else
      issue_ip_cert_or_fallback "$server_ip"
    fi
  elif [ "$RESID_TLS_MODE" = "none" ]; then
    warn "======================================================================"
    warn "SECURITY WARNING: --no-tls (plain HTTP) enabled!"
    warn "Card numbers, admin credentials, and cookies are NOT TLS-encrypted."
    warn "======================================================================"
  fi

  local http_suffix="" https_suffix=""
  [ "$CADDY_HTTP_PORT" != "80" ] && http_suffix=":$CADDY_HTTP_PORT"
  [ "$CADDY_HTTPS_PORT" != "443" ] && https_suffix=":$CADDY_HTTPS_PORT"

  local site_addr checkout_addr api_addr public_api checkout_base panel_url api_url pay_url cors_origin cookie_secure
  case "$RESID_TLS_MODE" in
    domain)
      site_addr="$RESID_DOMAIN"
      checkout_addr="pay.$RESID_DOMAIN"
      api_addr="api.$RESID_DOMAIN"
      panel_url="https://${RESID_DOMAIN}${https_suffix}"
      api_url="https://api.${RESID_DOMAIN}${https_suffix}"
      pay_url="https://pay.${RESID_DOMAIN}${https_suffix}"
      public_api="$api_url"
      checkout_base="$pay_url"
      cors_origin="$panel_url,$pay_url"
      cookie_secure="true"
      ;;
    ip|selfsigned)
      site_addr=":443"
      checkout_addr="http://pay.localhost"
      api_addr="http://api.localhost"
      panel_url="https://${server_ip}${https_suffix}"
      api_url="https://${server_ip}${https_suffix}/api"
      pay_url="https://${server_ip}${https_suffix}"
      public_api="$panel_url"
      checkout_base="$pay_url"
      cors_origin="$panel_url,https://127.0.0.1${https_suffix},https://localhost${https_suffix}"
      cookie_secure="true"
      ;;
    none)
      site_addr=":80"
      checkout_addr="http://pay.localhost"
      api_addr="http://api.localhost"
      panel_url="http://${server_ip}${http_suffix}"
      api_url="http://${server_ip}${http_suffix}/api"
      pay_url="http://${server_ip}${http_suffix}"
      public_api="$panel_url"
      checkout_base="$pay_url"
      cors_origin="$panel_url,http://127.0.0.1${http_suffix},http://localhost${http_suffix}"
      cookie_secure="false"
      ;;
    proxy)
      # Internal Caddy terminates nothing: it serves the three hosts over plain
      # HTTP (http:// scheme => no ACME, no auto-redirect) for the external proxy,
      # which owns TLS on 443. Public URLs are therefore the clean https domain.
      site_addr="http://$RESID_DOMAIN"
      checkout_addr="http://pay.$RESID_DOMAIN"
      api_addr="http://api.$RESID_DOMAIN"
      panel_url="https://${RESID_DOMAIN}"
      api_url="https://api.${RESID_DOMAIN}"
      pay_url="https://pay.${RESID_DOMAIN}"
      public_api="$api_url"
      checkout_base="$pay_url"
      cors_origin="$panel_url,$pay_url"
      cookie_secure="true"
      ;;
  esac

  set_env "$env_file" "CADDY_HTTP_PORT" "$CADDY_HTTP_PORT"
  set_env "$env_file" "CADDY_HTTPS_PORT" "$CADDY_HTTPS_PORT"
  set_env "$env_file" "RESID_TLS_MODE" "$RESID_TLS_MODE"
  set_env "$env_file" "RESID_SERVER_IP" "$server_ip"
  set_env "$env_file" "RESID_SITE_ADDRESS" "$site_addr"
  set_env "$env_file" "RESID_CHECKOUT_ADDRESS" "$checkout_addr"
  set_env "$env_file" "RESID_API_ADDRESS" "$api_addr"
  set_env "$env_file" "RESID_PUBLIC_API_ORIGIN" "$public_api"
  set_env "$env_file" "CHECKOUT_BASE_URL" "$checkout_base"
  set_env "$env_file" "PUBLIC_BASE_URL" "$api_url"
  set_env "$env_file" "CORS_ORIGIN" "$cors_origin"
  set_env "$env_file" "COOKIE_SECURE" "$cookie_secure"
  set_env "$env_file" "RESID_PREVIEW_FRAME_ANCESTORS" "$panel_url"

  if [ "$RESID_TLS_MODE" = "proxy" ]; then
    set_env "$env_file" "RESID_BEHIND_PROXY" "true"
    set_env "$env_file" "RESID_PROXY_HTTP_PORT" "$RESID_PROXY_HTTP_PORT"
  fi

  if [ "$RESID_SIMULATE_PAYMENTS" = "true" ]; then
    set_env "$env_file" "ALLOW_SIMULATE_PAYMENT" "true"
  fi
  if [ -n "$RESID_TELEGRAM_TOKEN" ]; then
    set_env "$env_file" "TELEGRAM_BOT_TOKEN" "$RESID_TELEGRAM_TOKEN"
  fi
  if [ -n "$RESID_TELEGRAM_CHAT" ]; then
    set_env "$env_file" "TELEGRAM_CHAT_ID" "$RESID_TELEGRAM_CHAT"
  fi

  ensure_compose_override
  write_caddyfile "$RESID_TLS_MODE" "$server_ip"

  RESID_OUT_PANEL_URL="$panel_url"
  RESID_OUT_API_URL="$api_url"
  RESID_OUT_PAY_URL="$pay_url"
}

compose_cmd() {
  local args=(-f "$INSTALL_DIR/docker-compose.prod.yml")
  [ -f "$INSTALL_DIR/docker-compose.override.yml" ] && args+=(-f "$INSTALL_DIR/docker-compose.override.yml")
  [ -f "$INSTALL_DIR/.env.prod" ] && args+=(--env-file "$INSTALL_DIR/.env.prod")
  docker compose "${args[@]}" "$@"
}

build_and_start_stack() {
  if [ "$RESID_SKIP_BUILD" != "true" ]; then
    info "Building Resid containers (trying --pull with local cache fallback)..."
    if ! compose_cmd build --pull; then
      warn "docker compose build --pull failed (network/mirror limit) — retrying build without --pull..."
      compose_cmd build
    fi
  fi

  info "Starting production stack..."
  compose_cmd up -d

  info "Waiting for /api/readyz (up to 60 x 3s = 180s)..."
  local ready_ok=false
  local scheme="https" probe_port="$CADDY_HTTPS_PORT"
  if [ "$RESID_TLS_MODE" = "none" ]; then
    scheme="http"
    probe_port="$CADDY_HTTP_PORT"
  fi
  if [ "$RESID_TLS_MODE" = "proxy" ]; then
    scheme="http"
    probe_port="$RESID_PROXY_HTTP_PORT"
  fi
  local host_header=""
  [ -n "$RESID_DOMAIN" ] && host_header="$RESID_DOMAIN"

  local attempt
  for attempt in $(seq 1 60); do
    if [ -n "$host_header" ]; then
      if curl -kfsSL --max-time 3 -H "Host: $host_header" "${scheme}://127.0.0.1:${probe_port}/api/readyz" >/dev/null 2>&1; then
        ready_ok=true
        break
      fi
    elif curl -kfsSL --max-time 3 "${scheme}://127.0.0.1:${probe_port}/api/readyz" >/dev/null 2>&1; then
      ready_ok=true
      break
    fi

    # Fallback check directly on api container if Caddy hasn't finished binding cert yet
    if compose_cmd exec -T api node -e "fetch('http://127.0.0.1:3001/readyz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1; then
      if curl -kfsSL --max-time 3 "${scheme}://127.0.0.1:${probe_port}/api/readyz" >/dev/null 2>&1 || [ -n "$host_header" ]; then
        ready_ok=true
        break
      fi
    fi
    if [ $((attempt % 5)) -eq 0 ]; then
      info "Still waiting for /api/readyz ($attempt/60)..."
    fi
    sleep 3
  done

  if [ "$ready_ok" != "true" ]; then
    err "API readiness check timed out after 180s. Inspect logs via: resid logs api"
    compose_cmd ps
    exit 1
  fi
  ok "/api/readyz is 200 OK."
}

run_seed_safely() {
  local seed_pass="$RESID_ADMIN_PASSWORD"
  local generated_pass=false
  if [ -z "$seed_pass" ]; then
    seed_pass="Resid-$(generate_hex_secret 6)!"
    generated_pass=true
  fi

  local seed_output=""
  if ! seed_output="$(compose_cmd exec -T \
    -e SEED_ADMIN_EMAIL="$RESID_ADMIN_EMAIL" \
    -e SEED_ADMIN_PASSWORD="$seed_pass" \
    api node /app/packages/db/dist/seed.js 2>&1)"; then
    warn "Automatic database seed failed (stack is still running)."
    warn "Run manually: docker compose -f $INSTALL_DIR/docker-compose.prod.yml --env-file $INSTALL_DIR/.env.prod exec api node /app/packages/db/dist/seed.js"
    RESID_OUT_ADMIN_PASSWORD="(seed failed — run manual seed command)"
    return 0
  fi

  if grep -q "(existing user unchanged)" <<< "$seed_output"; then
    ok "Existing database preserved (admin user unchanged)."
    if [ -f "$INSTALL_DIR/install-result.env" ]; then
      local prev_email
      prev_email="$(get_env_val "$INSTALL_DIR/install-result.env" "ADMIN_EMAIL")"
      [ -n "$prev_email" ] && RESID_ADMIN_EMAIL="$prev_email"
    fi
    RESID_OUT_ADMIN_PASSWORD="(existing admin unchanged — run 'resid reset-admin' to issue a new password)"
  else
    ok "Initial seed completed cleanly."
    RESID_OUT_ADMIN_PASSWORD="$seed_pass"
    if [ "$generated_pass" = "true" ]; then
      info "Generated one-time admin password (save below)."
    fi
  fi
}

install_cli_menu() {
  local tmp_cli
  tmp_cli="$(mktemp)"
  tr -d '\r' < "$INSTALL_DIR/resid.sh" > "$tmp_cli"
  mkdir -p "$(dirname "$BIN_PATH")"
  mv "$tmp_cli" "$BIN_PATH"
  chmod 755 "$BIN_PATH"
  ok "Installed management CLI: $BIN_PATH"
}

write_result_and_summary() {
  local result_file="$INSTALL_DIR/install-result.env"
  local enc_key
  enc_key="$(get_env_val "$INSTALL_DIR/.env.prod" "APP_ENCRYPTION_KEY")"
  cat > "$result_file" <<EOF
# Resid Install Summary (generated $(date -u +%Y-%m-%dT%H:%M:%SZ))
PANEL_URL=$RESID_OUT_PANEL_URL
API_URL=$RESID_OUT_API_URL
PAY_URL=$RESID_OUT_PAY_URL
ADMIN_EMAIL=$RESID_ADMIN_EMAIL
ADMIN_INITIAL_PASSWORD=$RESID_OUT_ADMIN_PASSWORD
DATABASE=postgresql://resid:***@postgres:5432/resid
TLS_MODE=$RESID_TLS_MODE
CADDY_HTTP_PORT=$CADDY_HTTP_PORT
CADDY_HTTPS_PORT=$CADDY_HTTPS_PORT
INSTALL_DIR=$INSTALL_DIR
APP_ENCRYPTION_KEY=$enc_key
EOF
  chmod 600 "$result_file"

  printf '\n'
  printf '%b+------------------------------------------------------------------------+%b\n' "$C_GREEN" "$C_RESET"
  printf '%b|                  RESID GATEWAY — INSTALLATION READY                    |%b\n' "$C_GREEN" "$C_RESET"
  printf '%b+------------------------------------------------------------------------+%b\n' "$C_GREEN" "$C_RESET"
  printf '  %-20s %s\n' "Panel URL:"      "$RESID_OUT_PANEL_URL"
  printf '  %-20s %s\n' "API URL (App):"  "$RESID_OUT_API_URL"
  printf '  %-20s %s\n' "Checkout URL:"   "$RESID_OUT_PAY_URL"
  printf '  %-20s %s\n' "Admin Email:"    "$RESID_ADMIN_EMAIL"
  printf '  %-20s %s\n' "Admin Password:" "$RESID_OUT_ADMIN_PASSWORD"
  printf '  %-20s %s\n' "Database:"       "PostgreSQL 16 in Docker (postgres:5432/resid)"
  printf '  %-20s %s\n' "TLS Mode:"       "$RESID_TLS_MODE"
  if [ "$RESID_TLS_MODE" = "proxy" ]; then
    printf '  %-20s %s\n' "Upstream:"       "127.0.0.1:${RESID_PROXY_HTTP_PORT} (plain HTTP; your proxy owns TLS)"
  else
    printf '  %-20s %s\n' "Proxy Ports:"    "HTTP=$CADDY_HTTP_PORT  HTTPS=$CADDY_HTTPS_PORT"
  fi
  printf '  %-20s %s\n' "Summary File:"   "$result_file (mode 600)"
  printf '%b+------------------------------------------------------------------------+%b\n' "$C_GREEN" "$C_RESET"
  if [ "$RESID_TLS_MODE" = "proxy" ]; then
    printf '%b  REVERSE PROXY — point your existing proxy at the internal Caddy:%b\n' "$C_CYAN" "$C_RESET"
    printf '   Forward these hosts (preserving the Host header) to http://127.0.0.1:%s —\n' "$RESID_PROXY_HTTP_PORT"
    printf '     %s, api.%s, pay.%s\n' "$RESID_DOMAIN" "$RESID_DOMAIN" "$RESID_DOMAIN"
    printf '   Example nginx server block (then run: certbot --nginx -d ... for TLS):\n'
    printf '     server {\n'
    printf '       server_name %s api.%s pay.%s;\n' "$RESID_DOMAIN" "$RESID_DOMAIN" "$RESID_DOMAIN"
    printf '       client_max_body_size 20m;\n'
    printf '       location / {\n'
    printf '         proxy_pass http://127.0.0.1:%s;\n' "$RESID_PROXY_HTTP_PORT"
    printf '         proxy_set_header Host $host;\n'
    printf '         proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;\n'
    printf '         proxy_set_header X-Forwarded-Proto $scheme;\n'
    printf '       }\n'
    printf '     }\n'
    printf '%b+------------------------------------------------------------------------+%b\n' "$C_GREEN" "$C_RESET"
  fi
  printf '%b  IMPORTANT WARNINGS:%b\n' "$C_YELLOW" "$C_RESET"
  printf '   1. First login forces password change + TOTP (2FA) QR enrollment.\n'
  printf '   2. Back up APP_ENCRYPTION_KEY (.env.prod) alongside database backups\n'
  printf '      (stored card PANs and API secrets cannot be decrypted without it).\n'
  printf '   3. Run "resid" anytime for status, health check, backups, logs & updates.\n'
  printf '%b+------------------------------------------------------------------------+%b\n\n' "$C_GREEN" "$C_RESET"
}

main() {
  parse_args "$@"
  require_root

  if [ "$RESID_UNINSTALL" = "true" ]; then
    run_uninstall
  fi

  detect_os_and_arch
  install_prereqs
  SERVER_IP="$(get_server_ip)"

  sync_repo
  load_persisted_deploy_settings
  run_wizard
  if [ "$RESID_TLS_MODE" = "proxy" ] && [ -z "$RESID_DOMAIN" ]; then
    err "--behind-proxy requires a domain (pass --domain NAME)."
    exit 1
  fi
  resolve_proxy_ports
  configure_env_and_proxy "$SERVER_IP"
  build_and_start_stack
  run_seed_safely
  install_cli_menu
  write_result_and_summary
}

main "$@"
