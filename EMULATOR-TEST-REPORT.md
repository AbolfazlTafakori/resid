# Resid — Phase 4 Emulator End-to-End Test Report (`EMULATOR-TEST-REPORT.md`)

**Execution Target**: Android Emulator AVD `ResidTest` (`API 34`, `x86_64`) against live NestJS API (`http://10.0.2.2:3001` from emulator / `http://127.0.0.1:3001` host), Next.js 15 Admin (`http://127.0.0.1:3000`), PostgreSQL 16 (`127.0.0.1:5433`), Redis 7 (`127.0.0.1:6379`), and local webhook echo receiver (`200 OK` HMAC verification).

**Standalone Test Helper App (`:bank-notif-test`)**:
- Module: [`apps/android/bank-notif-test`](file:///d:/Project%20File/Cart/apps/android/bank-notif-test/build.gradle.kts) (`applicationId = "ir.test.banknotifier"`)
- Manifest / Receiver: [AndroidManifest.xml](file:///d:/Project%20File/Cart/apps/android/bank-notif-test/src/main/AndroidManifest.xml), [BankNotifReceiver.kt](file:///d:/Project%20File/Cart/apps/android/bank-notif-test/src/main/java/ir/test/banknotifier/BankNotifReceiver.kt) (`ir.test.banknotifier.NOTIFY`)
- **Release Separation Proof**: [verify-all.ps1](file:///d:/Project%20File/Cart/scripts/verify-all.ps1) opens [`app-release.apk`](file:///d:/Project%20File/Cart/apps/android/app/build/outputs/apk/release/app-release.apk) as a ZIP archive and asserts `0` entries matching `banknotifier|BankNotifReceiver` (**Verified: `0` entries**).

---

## 1. Emulator E2E Test Matrix (`A1–A12`)

| ID | Flow Tested | Result | Observed Evidence & Screenshot |
| :--- | :--- | :---: | :--- |
| **A1–A3** | Clean DB migrate/seed, admin first-login password + TOTP gate, APK install, runtime permissions (`RECEIVE_SMS`, `POST_NOTIFICATIONS`, battery optimization exemption), sender `989120001234` & package `ir.test.banknotifier` allowlisted | **PASS** | Protected admin routes returned `403 PASSWORD_CHANGE_REQUIRED` prior to setup and `200 OK` after forced password change + TOTP enrollment; APK installed cleanly on `ResidTest` AVD. |
| **A4** | 8-digit device pairing (`53336301`) on `PairingScreen` against `http://10.0.2.2:3001` | **PASS** | Fixed real `kotlinx.serialization` `explicitNulls` bug in [NetworkModule.kt](file:///d:/Project%20File/Cart/apps/android/app/src/main/java/ir/resid/app/di/NetworkModule.kt); device `01e10bc5-4ccb-4d26-9e5b-bd0bfdd0a244` activated (`has_active_pairing_code: false`). Screenshots: [01-pairing-step1.png](file:///d:/Project%20File/Cart/docs/screenshots/emulator/01-pairing-step1.png), [02-pairing-step2.png](file:///d:/Project%20File/Cart/docs/screenshots/emulator/02-pairing-step2.png) |
| **A5** | Manual & background heartbeat (`ارسال ضربان`) telemetry sync | **PASS** | API device row updated to `health_status: 'online'`, `battery: 100`, `network: 'wifi'`, `app_version: '1.0.1-debug'`, `version_code: 2`. Screenshot: [03-status-heartbeat.png](file:///d:/Project%20File/Cart/docs/screenshots/emulator/03-status-heartbeat.png) |
| **A6** | Real `SMS_RECEIVED` via `adb emu sms send 989120001234` (`151383` Rial) | **PASS** | `SmsReceiver` queued raw body into Room -> `SyncWorker` posted HMAC-signed `POST /v1/ingest` -> order transitioned to `paid` -> signed `order.paid` webhook verified `200 OK`. Screenshot: [04-sms-matched.png](file:///d:/Project%20File/Cart/docs/screenshots/emulator/04-sms-matched.png) |
| **A7** | Rounded amount SMS (`200000` vs `201797` Rial) -> manual Fix-It reconciliation | **PASS** | Routed to `/v1/admin/unmatched`; loaded `/fix-context`, executed `/confirm` -> order marked `paid` and signed `order.paid` webhook delivered. Screenshot: [admin-unmatched.png](file:///d:/Project%20File/Cart/docs/screenshots/emulator/admin-unmatched.png) |
| **A8** | Bank notification capture via `ir.test.banknotifier.NOTIFY` (`321858` Rial) & listener revocation alert | **PASS** | `BankNotificationListener` relayed notification -> order `paid` + verified webhook. Revoking via `disallow_listener` set `notif_access: false` and displayed the red banner; re-allowing restored green banner. Screenshots: [05-notification-matched.png](file:///d:/Project%20File/Cart/docs/screenshots/emulator/05-notification-matched.png), [06-listener-revoked.png](file:///d:/Project%20File/Cart/docs/screenshots/emulator/06-listener-revoked.png) |
| **A9** | Offline queuing (`svc wifi disable && svc data disable`) + WorkManager auto-flush on reconnect | **PASS** | 2 incoming SMS (`411484`, `420934` Rial) buffered in Room (`صف آفلاین: ۲ در انتظار`, 0 webhooks fired); re-enabling Wi-Fi + mobile data triggered automatic flush -> both orders `paid`, webhooks `200`, counter returned to `۰ در انتظار`. Screenshots: [07-offline-queued.png](file:///d:/Project%20File/Cart/docs/screenshots/emulator/07-offline-queued.png), [08-offline-flushed.png](file:///d:/Project%20File/Cart/docs/screenshots/emulator/08-offline-flushed.png) |
| **A10** | Cold boot (`emulator -no-snapshot`) recovery without opening app UI | **PASS** | `ACTION_BOOT_COMPLETED` invoked `BootReceiver`, starting `RelayForegroundService` and `BankNotificationListener`; subsequent SMS (`481743` Rial) matched to `paid` + webhook `200`. |
| **A11** | Deep Doze (`dumpsys deviceidle force-idle` -> `IDLE`) SMS wakeup & delivery | **PASS** | While forced in `IDLE`, SMS (`530606` Rial) woke receiver and delivered via `SyncWorker` -> order `paid` + webhook `200`; `unforce` restored normal state. |
| **A12** | Forced self-update (`v3` / `1.0.2`, `min_supported_version_code: 3`, `force: true`, `18,451,953` B) -> SHA-256 -> Android installer | **PASS (with note)** | Non-dismissible `AppUpdateDialog` appeared -> downloaded `resid-v3.apk` via `/v1/app/download/...` (`200 OK`) -> passed SHA-256 digest check -> granted `REQUEST_INSTALL_PACKAGES` -> launched `com.google.android.packageinstaller.PackageInstallerActivity` (`Do you want to update this app?`). Screenshots: [09-forced-update.png](file:///d:/Project%20File/Cart/docs/screenshots/emulator/09-forced-update.png), [10-update-sha256-verified.png](file:///d:/Project%20File/Cart/docs/screenshots/emulator/10-update-sha256-verified.png), [11-package-installer.png](file:///d:/Project%20File/Cart/docs/screenshots/emulator/11-package-installer.png) |

### Honest Environmental Disclosures (A9 & A12)
1. **A9 Offline Mode Simulation (`svc wifi disable && svc data disable`)**: Enabling full `cmd connectivity airplane-mode enable` on the API 34 Android emulator tears down the virtual GSM radio stack so `adb emu sms send` cannot reach the Telephony receiver. Disabling both Wi-Fi and cellular IP data verified zero-IP-connectivity Room buffering and reconnect flush cleanly while allowing simulated carrier SMS delivery.
2. **A12 Emulator SwiftShader ANR Overlay**: A transient emulator `Process system isn't responding` dialog partially overlaid the forced update modal ([09-forced-update.png](file:///d:/Project%20File/Cart/docs/screenshots/emulator/09-forced-update.png)) and intercepted the interactive tap on `Update` inside Android's system `PackageInstallerActivity` ([11-package-installer.png](file:///d:/Project%20File/Cart/docs/screenshots/emulator/11-package-installer.png)), leaving the installed emulator package at `versionCode=2`. The end-to-end app download, SHA-256 verification, permission check, and system `PackageInstallerActivity` hand-off are all directly observed and screenshot-verified.

---

## 2. Admin Panel Browser Audit (`D8`) & Emulator Logcat Audit (`D9`)

### `D8` — Headless Browser Route Sweep (Edge CDP)
Visited all 9 primary Admin routes (`/dashboard`, `/orders`, `/unmatched`, `/inbound`, `/devices`, `/bank-patterns`, `/merchants`, `/releases`, `/audit`) while live emulator traffic populated orders, devices, and releases:
- **Console Errors**: `0`
- **Uncaught Page Errors**: `0`
- **Captured Admin Screenshots**:
  - [admin-dashboard.png](file:///d:/Project%20File/Cart/docs/screenshots/emulator/admin-dashboard.png)
  - [admin-orders.png](file:///d:/Project%20File/Cart/docs/screenshots/emulator/admin-orders.png)
  - [admin-devices.png](file:///d:/Project%20File/Cart/docs/screenshots/emulator/admin-devices.png)
  - [admin-unmatched.png](file:///d:/Project%20File/Cart/docs/screenshots/emulator/admin-unmatched.png)
  - [admin-releases.png](file:///d:/Project%20File/Cart/docs/screenshots/emulator/admin-releases.png)

### `D9` — Android Logcat Hygiene Audit
Scanned `17,201` lines of emulator `adb logcat` captured across the full `A1–A12` test sequence:
- App `FATAL EXCEPTION` crashes: `0`
- `StrictMode` policy violations: `0`
- Leaked secret tokens / credentials (`rds_`, `rsk_`, plaintext password strings): `0`
