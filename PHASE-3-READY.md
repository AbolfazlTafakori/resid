# PHASE 3 READY — Real Android Device Guide (`PHASE-3-READY.md`)

Start at [GETTING-STARTED.md](file:///d:/Project%20File/Cart/GETTING-STARTED.md) to pick Path A/B/C, then use this checklist alongside [FIELD-TEST.md](file:///d:/Project%20File/Cart/FIELD-TEST.md) and [PRODUCTION-DEPLOY.md](file:///d:/Project%20File/Cart/PRODUCTION-DEPLOY.md) when deploying **Resid (`رسید`)** onto physical shop phones.

---

## 1. Build Variants & APK Paths

| Variant | Application ID | Path | Intended Use |
|---|---|---|---|
| **Release** | `ir.resid.app` | `D:\Project File\Cart\apps\android\app\build\outputs\apk\release\app-release.apk` | Field/production phones (**HTTPS required**, R8 minified, signed by `%USERPROFILE%\.resid\resid-release.jks`) |
| **Debug** | `ir.resid.app.debug` | `D:\Project File\Cart\apps\android\app\build\outputs\apk\debug\app-debug.apk` | Local USB/LAN testing without TLS (`ALLOW_CLEARTEXT=true`), coexists side-by-side with release |

- **Minimum Android version**: Android 8.0 (`minSdk 26`).
- **Frozen Permissions Audit**: Exact 11-permission allowlist (`RECEIVE_SMS`, `INTERNET`, `ACCESS_NETWORK_STATE`, `POST_NOTIFICATIONS`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_DATA_SYNC`, `RECEIVE_BOOT_COMPLETED`, `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`, `SCHEDULE_EXACT_ALARM`, `REQUEST_INSTALL_PACKAGES`, `WAKE_LOCK`) — **no `READ_SMS`** (verified by `ManifestPermissionsTest` and `aapt2 dump permissions`).

### Installing the APK onto the Phone

Option A — USB (`adb`):

```powershell
# Production / HTTPS endpoint:
adb install -r "D:\Project File\Cart\apps\android\app\build\outputs\apk\release\app-release.apk"

# Debug / HTTP LAN endpoint:
adb install -r "D:\Project File\Cart\apps\android\app\build\outputs\apk\debug\app-debug.apk"
```

*(Optional over USB debugging for Debug APK only: run `adb reverse tcp:3001 tcp:3001` and use `http://127.0.0.1:3001` as the API Server URL in Step 3.)*

Option B — Direct copy / sideload or in-app self-update:
- Copy the APK to the phone's `Downloads` folder and open it in Files (grant **Install unknown apps** if prompted), or publish upgrades through **انتشار اپلیکیشن** (`/releases`) for SHA-256 verified self-updates.

### Network Reachability Pre-Check (Real Phone -> API)

- `app-release.apk` requires **`https://`** by default (`UrlPolicy` + `BaseUrlInterceptor` + `AppUpdateManager`).
  - **LAN HTTPS without public domain**: run `.\scripts\create-local-ca.ps1`, install `certs/resid-local-ca.crt` on the phone (`Settings -> Security -> Encryption & credentials -> Install a certificate -> CA certificate`), and enter `https://<PC_LAN_IP>/api` (see [GETTING-STARTED.md Path B](file:///d:/Project%20File/Cart/GETTING-STARTED.md#path-b-release-apk-on-local-wi-fi-local-ca-https--recommended-field-kit)).
  - **Owner Developer Override (owner's test phone only — never on shop devices)**: expand **حالت توسعه‌دهنده مالک** inside the app and enter the 32-character code shown in Admin `/devices` Device Detail to allow `http://<PRIVATE_LAN_IP>`. Admin marks the device with an amber `HTTP توسعه‌دهنده` badge.
- `app-debug.apk` permits `http://<PC_LAN_IP>:3001` (or `http://10.0.2.2:3001` on Android Emulator).
- Verify reachability from the phone's Chrome browser first: open `<BASE_URL>/readyz` — you must see `{"status":"ready","postgres":"up","redis":"up"}`.

---

## 2. Generate a Unified 8-Digit Single-Use Pairing Code (10-Min TTL)

1. Open `/login`, sign in, and complete **`/first-setup`** (password change + TOTP QR enrollment) if running on a freshly seeded instance.
2. Create or re-pair a device:
   - **New device**: **فروشندگان** (`/merchants`) -> open merchant -> **دستگاه‌ها** tab -> select destination bank card, enter device label and optional SIM label -> generate code.
   - **Existing device**: **سلامت دستگاه‌ها** (`/devices`) -> click **جفت‌سازی مجدد** (`re-pair`).
3. **Security Spec**: Every pairing code is **8 numeric digits** (`10000000`–`99999999`), **single-use**, **valid for 10 minutes**, stored as a **SHA-256 hash** on the server, and **shown to the admin exactly ONCE** in the issuance dialog (never displayed again in device lists).

---

## 3. Exact 4-Step Wizard Walkthrough on the Phone (`راه‌اندازی گوشی رله رسید`)

Open **رسید | رله پرداخت** and complete the 4-step wizard:

1. **Step 1 (`۱. جفت‌سازی با پنل مدیریت`)**: Enter the API Server URL (`https://...` in release) and the **8-digit pairing code**. Pairing auto-submits once 8 valid digits are entered.
2. **Step 2 (`۲. دسترسی دریافت پیامک و اعلان`)**: Grant **`RECEIVE_SMS`** and toggle **شنونده پیام‌های بانکی رسید** ON in Notification Listener settings.
3. **Step 3 (`۳. معافیت از بهینه‌سازی باتری`)**: Grant unrestricted battery exemption; on Android 13+, also open App Info to enable **Allow restricted settings** if needed.
4. **Step 4 (`دستگاه آماده پایش و ارسال پیامک‌ها است`)**: Tap **ورود به صفحه وضعیت** to launch `RelayForegroundService`.

---

## 4. Android 13+ (API 33+) "Allow Restricted Settings" Steps

Because Resid is distributed outside Google Play, Android 13–15 restricts `NotificationListenerService` until unlocked:
1. Open **Settings -> Apps -> See all apps -> رسید | رله پرداخت** (or use the App Info button inside Wizard Step 3 / **عیب‌یابی**).
2. Tap **`⋮`** in the top corner -> **Allow restricted settings**.
3. Return to **Settings -> Notifications -> Notification access** and toggle **شنونده پیام‌های بانکی رسید** **ON**.

---

## 5. OEM Keep-Alive Checklist (Built into Phone **عیب‌یابی** Tab)

The **عیب‌یابی** screen automatically detects `Build.MANUFACTURER` / `Build.BRAND` and shows vendor instructions + best-effort deep links (with App Info fallback) for:
- **Xiaomi / Redmi / POCO (MIUI & HyperOS)**: Enable *Autostart*, set Battery Saver to *No restrictions*, lock app with 🔒 in Recents.
- **Huawei / Honor (EMUI / MagicOS)**: Disable *Manage automatically* in *App launch*, enable *Auto-launch*, *Secondary launch*, and *Run in background*.
- **Samsung (One UI)**: Set Battery to *Unrestricted* and add Resid to *Never auto sleeping apps*.
- **OPPO / Realme / OnePlus / Vivo**: Enable background activity + autostart in battery/app settings.

---

## 6. Live SMS / Notification Test & Troubleshooting

1. Verify bank patterns and Android bank-app whitelist in **`/bank-patterns`** (21 seeded banks; see [BANK-COVERAGE.md](file:///d:/Project%20File/Cart/BANK-COVERAGE.md)).
2. Send a small real transfer or test payment to the paired bank card and confirm within **90 seconds** that:
   - **وضعیت** on the phone increments **پیام‌های امروز** and keeps **صف آفلاین** at `۰`.
   - `/inbound` displays the verbatim raw message text and parsed amount.
   - `/devices` shows **`آنلاین`** along with hardware model, Android version, `versionCode`, battery exemption status, `exact_alarm`, `sim_count`, and `last_sms_at`.
3. If an issue occurs on the shop phone:
   - Check `/devices` health badges and topbar **Alert Bell** notifications.
   - Inspect **عیب‌یابی** on the phone (500-event ring buffer) and tap **ارسال فایل لاگ** to share `resid-logs.txt`.
   - If messages exhausted 10 sync retries, tap **تلاش مجدد برای همه** on the **وضعیت** screen.
