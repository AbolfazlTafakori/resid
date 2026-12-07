# Getting Started with Resid (`رسید`) — Choose Your Deployment Path

Resid is a card-to-card payment confirmation gateway: shops reserve unique Rial totals per checkout, the Android relay forwards raw bank SMS & bank-app notifications over HMAC-signed HTTPS, and the API parses, matches, confirms orders, and dispatches signed webhooks.

Before starting:
- **Software needed**: Node.js `22+`, `pnpm 9+`, Docker Desktop (for PostgreSQL 16 + Redis 7), and Git.
- **Physical phone** *(for field testing)*: Any Android `8.0+` (`minSdk 26`) device — no Google Play Services required.
- **Next read after boot**: Run the 15-minute live test checklist & troubleshooting trees in [FIELD-TEST.md](file:///d:/Project%20File/Cart/FIELD-TEST.md).

---

## 3-Command Local Boot (Fastest Start)

```bash
cp .env.example .env && cp apps/api/.env.example apps/api/.env && cp apps/admin/.env.example apps/admin/.env
docker compose up -d db redis && pnpm install && pnpm db:migrate && pnpm db:seed
pnpm dev
```

Save the credentials printed by `pnpm db:seed`, then open **`http://localhost:3000`** (Admin UI, RTL Persian) or run **`node scripts/diagnose.mjs`**.

---

## Choose Your Path

| Path | Best For | APK Variant | Transport |
|---|---|---|---|
| **Path A — Debug APK on LAN** | Fast local development & USB/Wi-Fi testing | `app-debug.apk` (`ir.resid.app.debug`) | `http://<LAN_IP>:3001` or `adb reverse` |
| **Path B — Release APK on LAN (Local CA HTTPS)** | Real-phone testing with production security behavior | `app-release.apk` (`ir.resid.app`) | `https://<LAN_IP>` via Caddy + trusted Local CA |
| **Path C — VPS Production (Domain TLS)** | Live merchant deployment 24/7 | `app-release.apk` (`ir.resid.app`) | `https://pay.yourdomain.ir` via Caddy + Let's Encrypt |

---

## Path A: Debug APK on Local Wi-Fi / USB (Fastest Phone Test)

1. Boot Postgres, Redis, API, and Admin with the 3-command local boot above (`pnpm dev`).
2. Confirm API readiness:
   ```powershell
   curl.exe http://127.0.0.1:3001/readyz
   ```
3. Run synthetic end-to-end payment verification from PC first (creates order, computes device HMAC, injects Bank Melli SMS, checks match + webhook):
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\simulate-sms.ps1
   node scripts/diagnose.mjs
   ```
4. Build & install the **Debug APK** on your USB-connected phone (coexists cleanly alongside Release APK):
   ```powershell
   adb install -r "D:\Project File\Cart\apps\android\app\build\outputs\apk\debug\app-debug.apk"
   ```
   - **Option A1 (Wi-Fi)**: Allow Windows Firewall inbound TCP `3001` on Private profile, find your PC LAN IP (`ipconfig`, e.g. `192.168.1.50`), and enter `http://192.168.1.50:3001` in the app.
   - **Option A2 (USB Cable Only)**: Run `adb reverse tcp:3001 tcp:3001` and enter `http://127.0.0.1:3001` in the app.
5. Open Admin Panel (`http://localhost:3000`), complete `/first-setup` (new password + TOTP QR), go to `/devices` -> **جفت‌سازی مجدد** -> enter the **8-digit code** in the app.

---

## Path B: Release APK on Local Wi-Fi (Local CA HTTPS — Recommended Field Kit)

Release APKs (`ir.resid.app`) forbid cleartext `http://` by default. Using a local CA gives the Release APK genuine `https://` on Wi-Fi without owning a public domain.

1. **Generate the Local Root CA + LAN server certificate**:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\create-local-ca.ps1
   ```
   *(On Linux/macOS run `bash ./scripts/create-local-ca.sh <LAN_IP>`.)*
   This writes `certs/resid-local-ca.crt`, `certs/lan-server.crt`, `certs/lan-server.key`, `certs/lan-tls.caddy` (all gitignored except `.gitkeep`) and trusts the CA in Windows `Cert:\CurrentUser\Root`.

2. **Prepare `.env.prod` and open Windows Firewall ports `80` & `443`**:
   ```powershell
   Copy-Item .env.prod.example .env.prod
   # Replace POSTGRES_PASSWORD, JWT_SECRET, JWT_REFRESH_SECRET, APP_ENCRYPTION_KEY, METRICS_TOKEN
   # (generate secrets with: openssl rand -hex 32)
   New-NetFirewallRule -DisplayName "Resid Caddy Web" -Direction Inbound -Protocol TCP -LocalPort 80,443 -Profile Private -Action Allow
   ```
   In `.env.prod`, set (replacing `10.242.203.156` with your LAN IP):
   ```env
   RESID_SITE_ADDRESS=:80
   CORS_ORIGIN=https://10.242.203.156
   PUBLIC_BASE_URL=https://10.242.203.156/api
   COOKIE_SECURE=true
   ```

3. **Start the full production Caddy stack**:
   ```powershell
   docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
   docker compose -f docker-compose.prod.yml --env-file .env.prod exec api node /app/packages/db/dist/seed.js
   ```
   Verify from PC without `-k`:
   ```powershell
   curl.exe --ssl-no-revoke --cacert certs\resid-local-ca.crt https://<LAN_IP>/api/readyz
   # Or after accepting the CurrentUser\Root prompt from create-local-ca.ps1:
   curl.exe --ssl-no-revoke https://<LAN_IP>/api/readyz
   ```

4. **Install `certs/resid-local-ca.crt` on your Android phone**:
   - Copy to phone: `adb push certs\resid-local-ca.crt /sdcard/Download/`
   - On phone open: **Settings -> Security -> Encryption & credentials -> Install a certificate -> CA certificate** -> select `resid-local-ca.crt`. *(Android settings wording varies slightly by brand: "CA certificate" / "گواهی مرجع".)*

5. **Install Release APK & Pair**:
   ```powershell
   adb install -r "D:\Project File\Cart\apps\android\app\build\outputs\apk\release\app-release.apk"
   ```
   Enter Server URL `https://<LAN_IP>/api` and the 8-digit pairing code from `/devices`.

> **Owner Developer HTTP Override (Owner's Test Phone Only — NEVER on Shop Devices)**
>
> For quick Release-APK tests on private Wi-Fi without installing a CA, open Device Detail in Admin `/devices`, copy the **32-character Developer Override Code**, expand **حالت توسعه‌دهنده مالک** inside the app's Pairing or Settings tab, enable it, and paste the 32-char code. Only RFC1918 private LAN IPs (`10.x`, `172.16-31.x`, `192.168.x`) are allowed, and Admin UI displays a prominent amber `HTTP توسعه‌دهنده` warning badge on that device.

---

## Path C: VPS Production Deployment (Public Domain + Auto Let's Encrypt TLS)

1. Point DNS `A` record `pay.yourdomain.ir -> <VPS_PUBLIC_IP>` and open TCP ports `80` and `443`.
2. Ensure no `certs/*.caddy` files are present on the VPS (`certs/` stays clean with only `.gitkeep`).
3. Configure `.env.prod`:
   ```env
   RESID_SITE_ADDRESS=pay.yourdomain.ir
   CORS_ORIGIN=https://pay.yourdomain.ir
   PUBLIC_BASE_URL=https://pay.yourdomain.ir/api
   COOKIE_SECURE=true
   ```
4. Boot, migrate (automatic on API startup), seed once, and finish `/first-setup` (password change + TOTP QR scan):
   ```bash
   docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
   docker compose -f docker-compose.prod.yml --env-file .env.prod exec api node /app/packages/db/dist/seed.js
   ```
5. Full VPS operational runbook (backups, keystore safety, firewall, monitoring): [PRODUCTION-DEPLOY.md](file:///d:/Project%20File/Cart/PRODUCTION-DEPLOY.md).

---

## Related Documentation

- **Real-Phone Checklist & 14 Decision Trees**: [FIELD-TEST.md](file:///d:/Project%20File/Cart/FIELD-TEST.md)
- **Production & Backups Runbook**: [PRODUCTION-DEPLOY.md](file:///d:/Project%20File/Cart/PRODUCTION-DEPLOY.md)
- **Device Readiness & Signing Audit**: [PHASE-3-READY.md](file:///d:/Project%20File/Cart/PHASE-3-READY.md)
- **21-Bank SMS Coverage Reference**: [BANK-COVERAGE.md](file:///d:/Project%20File/Cart/BANK-COVERAGE.md)
