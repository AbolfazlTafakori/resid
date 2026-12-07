# Production Deployment Guide — Resid (`رسید`)

New to deploying Resid? Pick your path first in [GETTING-STARTED.md](file:///d:/Project%20File/Cart/GETTING-STARTED.md). This guide covers deploying the full Resid card-to-card payment gateway stack (`postgres`, `redis`, `api`, `admin`, `caddy`) using [docker-compose.prod.yml](file:///d:/Project%20File/Cart/docker-compose.prod.yml) and [Caddyfile](file:///d:/Project%20File/Cart/Caddyfile).

> **CRITICAL — Android Release Signing Keystore Backup Warning**
>
> Your Android release keystore (`apps/android/keystore.properties` pointing outside git, e.g. `%USERPROFILE%\.resid\resid-release.jks`) signs every production APK. **Losing this key means NO future in-app or manual APK updates can install over phones already in the field — every merchant would have to uninstall and re-pair manually.** Store **at least 3 encrypted offline backups** of the `.jks` file and passwords, and **NEVER commit** `*.jks`, `*.keystore`, or `keystore.properties` to git.

---

## 1. Architecture & Exposed Ports

Only **Caddy (`caddy:2-alpine`)** exposes external ports (`80` and `443`). `postgres`, `redis`, `api`, and `admin` communicate strictly over the internal `resid_internal` Docker bridge network.

| Service | Internal Port | Purpose |
|---|---|---|
| `caddy` | `80`, `443` (published) | TLS termination + routing (`<domain>` -> `admin:3000`, `pay.<domain>` -> `checkout:3002`, `api.<domain>` & `/api/*` -> `api:3001`; `/metrics` blocked externally) |
| `admin` | `3000` | Next.js 15 standalone Persian RTL Admin Panel (`API_BASE_URL=http://api:3001`) |
| `checkout` | `3002` | Next.js 15 standalone public card-to-card checkout & `/docs` (`API_BASE_URL=http://api:3001`) |
| `api` | `3001` | NestJS 11 API + BullMQ background workers + automatic startup migration loop ([docker-entrypoint.sh](file:///d:/Project%20File/Cart/apps/api/docker-entrypoint.sh)) |
| `postgres` | `5432` | PostgreSQL 16 (`resid_pg_data` named volume) |
| `redis` | `6379` | Redis 7 AOF persistence (`resid_redis_data` named volume) |

---

## 2. Environment Configuration

Copy [.env.prod.example](file:///d:/Project%20File/Cart/.env.prod.example) to `.env.prod` (never committed) and generate fresh cryptographic secrets:

```bash
cp .env.prod.example .env.prod
# Generate 3 distinct 64-char hex secrets (run 3 times):
openssl rand -hex 32
```

Required secrets to replace before booting in `NODE_ENV=production` (the API explicitly refuses to boot in production with `CHANGE_ME` / `change-me` defaults):
- `POSTGRES_PASSWORD`
- `JWT_SECRET`
- `JWT_REFRESH_SECRET`
- `APP_ENCRYPTION_KEY` (encrypts API secrets, merchant secrets, and pending TOTP secrets — **back up alongside your database dumps**)
- `METRICS_TOKEN` (protects Prometheus `/metrics` when scraped internally)

Optional alerts integration:
- `TELEGRAM_BOT_TOKEN` & `TELEGRAM_CHAT_ID`: Sends immediate operational alerts (`device_offline > 5m`, `unmatched_waiting > 10m`, `webhook_failing >= 3`, `match_rate_low`) and a **09:00 Asia/Tehran** daily summary to Telegram in addition to the admin bell notification center.

---

## 3. Reverse Proxy Modes (`Caddyfile`)

### Mode A: VPS / Public Domain with Automatic Let's Encrypt HTTPS (Recommended for Release APK)

> Release APKs (`app-release.apk`) enforce `ALLOW_CLEARTEXT=false` (`network_security_config.xml`) and **require `https://`**.

Set in `.env.prod` (configure 3 DNS `A` records pointing your root/admin hostname, `pay.<domain>`, and `api.<domain>` to your VPS IP):
```env
RESID_SITE_ADDRESS=yourdomain.ir
RESID_CHECKOUT_ADDRESS=pay.yourdomain.ir
RESID_API_ADDRESS=api.yourdomain.ir
RESID_PUBLIC_API_ORIGIN=https://api.yourdomain.ir
CHECKOUT_BASE_URL=https://pay.yourdomain.ir
PUBLIC_BASE_URL=https://api.yourdomain.ir
CORS_ORIGIN=https://yourdomain.ir,https://pay.yourdomain.ir
COOKIE_SECURE=true
ALLOW_SIMULATE_PAYMENT=false
```
Ensure DNS `A` records exist for all three hostnames (`yourdomain.ir`, `pay.yourdomain.ir`, `api.yourdomain.ir`) and ports `80`/`443` TCP are open. Caddy obtains and renews TLS certificates automatically for each hostname.

### Mode B: Windows Host / LAN IP Setup (Local Field Test)

If running Docker Desktop on a Windows PC on the same Wi-Fi LAN as the test phone:

1. Find the Windows LAN IPv4 address (`ipconfig`, e.g. `192.168.1.50`).
2. Allow inbound connections on Windows Defender Firewall (elevated PowerShell):
   ```powershell
   New-NetFirewallRule -DisplayName "Resid Caddy HTTP 80" -Direction Inbound -Protocol TCP -LocalPort 80 -Profile Private -Action Allow
   New-NetFirewallRule -DisplayName "Resid Caddy HTTPS 443" -Direction Inbound -Protocol TCP -LocalPort 443 -Profile Private -Action Allow
   ```
3. Choose one sub-mode:
   - **LAN HTTP (for `app-debug.apk` only)**: set `RESID_SITE_ADDRESS=:80`, `CORS_ORIGIN=http://192.168.1.50`, `PUBLIC_BASE_URL=http://192.168.1.50/api`, `COOKIE_SECURE=false`.
   - **LAN Local CA HTTPS (recommended for testing `app-release.apk` on Wi-Fi)**:
     1. Run `.\scripts\create-local-ca.ps1` (or `./scripts/create-local-ca.sh <LAN_IP>`), which creates `certs/resid-local-ca.crt`, `certs/lan-server.crt`, `certs/lan-server.key`, and `certs/lan-tls.caddy` (`Caddyfile` automatically imports `/etc/caddy/certs/*.caddy`).
     2. Install `certs/resid-local-ca.crt` on the test phone (`Settings -> Security -> Encryption & credentials -> Install a certificate -> CA certificate`).
     3. Keep `RESID_SITE_ADDRESS=:80`, set `CORS_ORIGIN=https://<LAN_IP>`, `PUBLIC_BASE_URL=https://<LAN_IP>/api`, `COOKIE_SECURE=true`.
   - Or terminate public HTTPS via a VPS / Cloudflare Tunnel with a real domain.

---

## 4. Build, Start, Migrate & Seed

```bash
# 1. Validate compose configuration
docker compose -f docker-compose.prod.yml --env-file .env.prod config

# 2. Build & launch full stack (api container runs Drizzle migrations automatically with DB-ready retry)
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build

# 3. Verify all services report Up / healthy
docker compose -f docker-compose.prod.yml --env-file .env.prod ps

# 4. Run initial seed ONCE on a fresh database (capture printed admin email + generated password)
docker compose -f docker-compose.prod.yml --env-file .env.prod exec api node /app/packages/db/dist/seed.js
```

### Mandatory First-Login Security Setup (`/first-setup`)

Freshly seeded admins have `must_change_password=true` and `totp_required=true`. On first login:
1. Open `https://your-domain/login` (or `http://localhost/login`).
2. Sign in with the seeded password printed during Step 4.
3. All panel API endpoints return `403 PASSWORD_CHANGE_REQUIRED` / `403 TOTP_ENROLLMENT_REQUIRED` until you complete `/first-setup`:
   - Change the seeded password (`>= 10` characters).
   - Scan the generated TOTP QR code (`qr_data_url`) with Google Authenticator / Aegis / Bitwarden and verify the 6-digit code.

---

## 5. Backups & Archive-Only Retention Policy

> **Retention Policy — Archive-Only**: Keep at least 7 days of local compressed PostgreSQL backups, sync daily snapshots off-site to encrypted object/offline storage **before** local pruning, and **never** run destructive wipes against the live `resid_pg_data` volume. Always back up `.env.prod` (`APP_ENCRYPTION_KEY`) alongside your dumps.

- **Windows PowerShell**: [scripts/backup.ps1](file:///d:/Project%20File/Cart/scripts/backup.ps1)
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\scripts\backup.ps1
  ```
- **Linux / macOS**: [scripts/backup.sh](file:///d:/Project%20File/Cart/scripts/backup.sh)
  ```bash
  chmod +x ./scripts/backup.sh
  ./scripts/backup.sh
  ```

Daily cron example (Linux, 03:30 UTC):
```cron
30 3 * * * cd /opt/resid && ./scripts/backup.sh >> /var/log/resid-backup.log 2>&1
```

Restore drill command:
```bash
gunzip -c backups/resid_resid_YYYYMMDD_HHMMSS.sql.gz | docker compose -f docker-compose.prod.yml --env-file .env.prod exec -T postgres psql -U resid -d resid
```

Zero-downtime update for `api`, `admin`, and `checkout`:
```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build api admin checkout caddy
```
