#!/usr/bin/env bash
set -euo pipefail

LAN_IP="${1:-}"
HTTPS_PORT="${2:-${CADDY_HTTPS_PORT:-443}}"
if [ -z "$LAN_IP" ]; then
  if command -v ip >/dev/null 2>&1; then
    LAN_IP="$(ip route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<=NF;i++) if ($i=="src") {print $(i+1); exit}}')"
  fi
fi
if [ -z "$LAN_IP" ]; then
  echo "Usage: $0 <LAN_IP>" >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
CERTS_DIR="$REPO_ROOT/certs"
mkdir -p "$CERTS_DIR"

echo "==> Generating Local LAN CA + TLS cert for IP: $LAN_IP"

CA_KEY="$CERTS_DIR/resid-local-ca.key"
CA_CRT="$CERTS_DIR/resid-local-ca.crt"
LEAF_KEY="$CERTS_DIR/lan-server.key"
LEAF_CSR="$CERTS_DIR/tmp-leaf.csr"
LEAF_CRT="$CERTS_DIR/tmp-leaf.crt"
EXT_CFG="$CERTS_DIR/tmp-ext.cnf"
CHAIN_CRT="$CERTS_DIR/lan-server.crt"
LAN_CADDY="$CERTS_DIR/lan-tls.caddy"

cleanup() {
  rm -f "$LEAF_CSR" "$LEAF_CRT" "$EXT_CFG" "$CA_KEY" "$CERTS_DIR/resid-local-ca.srl"
}
trap cleanup EXIT

openssl genrsa -out "$CA_KEY" 2048 2>/dev/null
openssl req -x509 -new -nodes -key "$CA_KEY" -sha256 -days 3650 \
  -subj "/CN=Resid Local LAN Root CA/O=Resid Gateway/C=IR" \
  -addext "basicConstraints=critical,CA:TRUE,pathlen:0" \
  -addext "keyUsage=critical,digitalSignature,cRLSign,keyCertSign" \
  -out "$CA_CRT"

openssl genrsa -out "$LEAF_KEY" 2048 2>/dev/null
openssl req -new -key "$LEAF_KEY" -subj "/CN=$LAN_IP" -out "$LEAF_CSR"

cat >"$EXT_CFG" <<EOF
basicConstraints=CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=IP:$LAN_IP,IP:127.0.0.1,DNS:localhost
EOF

openssl x509 -req -in "$LEAF_CSR" -CA "$CA_CRT" -CAkey "$CA_KEY" -CAcreateserial \
  -out "$LEAF_CRT" -days 730 -sha256 -extfile "$EXT_CFG" 2>/dev/null

cat "$LEAF_CRT" "$CA_CRT" >"$CHAIN_CRT"

cat >"$LAN_CADDY" <<EOF
:443 {
	tls /etc/caddy/certs/lan-server.crt /etc/caddy/certs/lan-server.key
	header Strict-Transport-Security "max-age=31536000; includeSubDomains"
	import resid_routes
}
EOF

echo "Generated:"
echo "  CA cert for phone : certs/resid-local-ca.crt"
echo "  Server cert chain : certs/lan-server.crt"
echo "  Server key        : certs/lan-server.key"
echo "  Caddy LAN block   : certs/lan-tls.caddy"
echo ""
echo "Trust on Linux:   sudo cp certs/resid-local-ca.crt /usr/local/share/ca-certificates/resid-local-ca.crt && sudo update-ca-certificates"
echo "Trust on macOS:   sudo security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain certs/resid-local-ca.crt"
echo "Trust on Android: Settings -> Security -> Encryption & credentials -> Install a certificate -> CA certificate"
if [ "$HTTPS_PORT" != "443" ]; then
  echo "App Server URL:   https://${LAN_IP}:${HTTPS_PORT}/api"
else
  echo "App Server URL:   https://${LAN_IP}/api"
fi
