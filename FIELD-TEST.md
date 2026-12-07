# 15-Minute Real-Phone Field Test Runbook & Decision Trees (`FIELD-TEST.md`)

Use this guide alongside [GETTING-STARTED.md](file:///d:/Project%20File/Cart/GETTING-STARTED.md) when validating **Resid (`رسید`)** on a physical Android phone (`minSdk 26`, no Google Play Services needed).

---

## Part 1: 15-Minute Live Field Test Checklist

### Minute 0–3: Stack & Network Sanity Check
1. Run the 10-second health triage script on the server/PC:
   ```powershell
   node scripts/diagnose.mjs
   ```
   Confirm exit code `0` (`readyz OK`, Postgres UP, Redis UP).
2. Confirm reachability from the **phone's Chrome browser** (not just PC):
   - Path A (Debug APK LAN): `http://<PC_LAN_IP>:3001/readyz`
   - Path B (Release APK LAN HTTPS): `https://<PC_LAN_IP>/api/readyz` (after installing `certs/resid-local-ca.crt`)
   - Path C (Production VPS): `https://pay.yourdomain.ir/api/readyz`
3. Open Admin UI (`/login`), complete `/first-setup` if fresh seed (change password `>= 10` chars + scan TOTP QR), and issue an **8-digit single-use pairing code** (valid **10 minutes**) in `/devices` or `/merchants`.

### Minute 3–7: Install APK & Complete 4-Step Wizard
1. Install APK (`adb install -r "D:\Project File\Cart\apps\android\app\build\outputs\apk\release\app-release.apk"` or `app-debug.apk` for Path A).
2. Open **رسید | رله پرداخت**:
   - **Step 1**: Enter Server URL (`https://<LAN_IP>/api` for Path B, `https://<DOMAIN>/api` for Path C, `http://<LAN_IP>:3001` for Path A) + 8-digit pairing code (auto-submits).
   - **Step 2**: Grant **`RECEIVE_SMS`** (`Allow` — never requests `READ_SMS`). Toggle **شنونده پیام‌های بانکی رسید** ON (if greyed out on Android 13+, see Decision Tree **`c7`**).
   - **Step 3**: Tap **معافیت از محدودیت باتری** (`Allow / Unrestricted`). Open **عیب‌یابی** tab and apply your phone brand's keep-alive checklist (Xiaomi Autostart + Recents Lock, Samsung Never Auto-Sleeping, Huawei Manual Launch 3 toggles).
   - **Step 4**: Tap **ورود به صفحه وضعیت**.
3. If your shop SIM is in slot 2, confirm **تنظیمات -> فیلتر سیم‌کارت** is **`همه سیم‌کارت‌ها`** (or exact slot).

### Minute 7–11: Real Bank Payment E2E
1. Reserve a small order via `POST /v1/orders` (e.g., `base_amount_rial = 20000`) and note the **exact `total_amount_rial`** (e.g. `20047` Rial = `2,004` Toman + `7` Rial).
2. Transfer that **exact Rial amount** card-to-card to the merchant card.
3. On phone **وضعیت**: `پیام‌های امروز` increments and `صف آفلاین` drops to `۰`.
4. Within 5 seconds in Admin Panel:
   - `/orders` shows **`پرداخت‌شده`** (`paid`) + Jalali timestamp + timeline.
   - `/inbound` shows verbatim raw SMS/notification body + parsed fields (`amountRial`, `bankCode`, `cardLast4`, `reference`).
   - `/webhooks` shows `sent` (`HTTP 200`, signed `X-Resid-Signature`).
5. Send a **rounded deposit** (e.g. `50,000` Rial) with no matching pending order -> verify it appears in `/inbound` (`unmatched`) & `/unmatched`.

### Minute 11–13: Kill-Resistance & Heartbeat Verification
1. Wait **90 seconds** -> open `/devices` and confirm green **`آنلاین`** badge, battery %, network (`wifi`/`cellular`), **`معاف از باتری`**, `android_version`, `model`, `versionCode`, `sim_count`, `queue_depth = 0`, `last_sms_at`.
2. Swipe the app away from Recents (`onTaskRemoved`), lock screen for **2.5 minutes**, and verify heartbeat remains green (`<= 120s` online, `121s..300s` yellow `stale`, `> 300s` red `offline`).
3. Tap **عیب‌یابی -> ارسال فایل لاگ** and confirm export file name `resid-logs-v<version>-<deviceId>.txt` shares cleanly.

### Minute 13–15: Self-Update Drill (`N` -> `N+1`)
1. Build version `N+1` signed by the SAME release keystore (`.\scripts\bump-android-version.ps1` + Gradle `assembleRelease`).
2. Upload in Admin `/releases` -> tap **بررسی نسخه جدید** in phone **تنظیمات** -> verify download, SHA-256 verification, and seamless upgrade install while keeping pairing credentials intact.

---

## Part 2: Field-Test Decision Trees

### `a`: Phone pairs successfully (`200`), stays `pending`/`offline` or stops heartbeating
- **Symptom**: Admin `/devices` shows status `در انتظار`/`آفلاین` (`offline`, red) or `دارای تاخیر` (`stale`, >2 min) after pairing.
- **Check**:
  1. Look at phone **عیب‌یابی** tab -> tap **ارسال فایل لاگ** or read `[HEARTBEAT]` / `[SYNC]` errors.
  2. Check Admin `/devices` card badges: `باتری بهینه‌شده` / `بدون Exact Alarm` / `دسترسی اعلان غیرفعال`.
  3. On PC run `node scripts/diagnose.mjs`.
- **Likely Cause**: Doze/OEM killed `RelayForegroundService`; phone lost LAN Wi-Fi/VPN connection; OR phone clock drifted > 5 minutes causing HMAC timestamp skew rejection (`401`).
- **Fix**:
  1. Exempt Resid from battery optimization + apply vendor steps in phone **عیب‌یابی** tab -> tap **شروع مجدد سرویس پس‌زمینه** in **تنظیمات**.
  2. Ensure **Automatic Date & Time** is ON on Android (HMAC window = `±300s`).
  3. Re-test connection in phone **تنظیمات -> آزمایش اتصال**.
- **Verify**: Tap **بروزرسانی** in `/devices` or re-run `node scripts/diagnose.mjs` -> badge turns green **`آنلاین`** (`hb < 90s`).

### `b`: Heartbeat is green (`online`), real bank SMS arrives in Android Messages, NEVER reaches `/inbound`
- **Symptom**: Bank SMS sits in the stock SMS app, but phone **وضعیت** `پیام‌های امروز` is still `۰` and Admin `/inbound` has no record.
- **Check**:
  1. Phone **عیب‌یابی**: Is `دریافت پیامک (RECEIVE_SMS)` green? Is `صف آفلاین` > 0? Check recent `[SMS]` / `[SYNC]` log lines.
  2. Dual-SIM check: Open **تنظیمات -> فیلتر سیم‌کارت**. Is it restricted to SIM 1 while the SMS arrived on SIM 2?
  3. Xiaomi/MIUI check: Many MIUI ROMs hide incoming **service/verification SMS** behind `"Service SMS"` protection unless MIUI Permissions -> **`Service SMS`** + **`Receive SMS`** are explicitly set to **Always allow**.
- **Likely Cause**: Default stock SMS app consumed/blocked broadcast priority, `RECEIVE_SMS` permission missing, wrong SIM slot filter, or MIUI Service SMS permission off.
- **Fix**:
  1. Set **فیلتر سیم‌کارت** to **`همه سیم‌کارت‌ها`** (`-1`).
  2. Grant `RECEIVE_SMS` + MIUI `Service SMS` permission.
  3. Enable Android Notification Access for Google Messages / Banking app as dual-channel backup (`c7`).
- **Verify**: Run `adb shell dumpsys activity broadcasts | findstr ir.resid.app` (optional) or send a test SMS / bank transfer -> `پیام‌های امروز` increments immediately and row appears in `/inbound`.

### `c`: Message reaches `/inbound` with status `ignored` (unknown sender / package)
- **Symptom**: Raw SMS or notification is visible in `/inbound`, badge reads **`نادیده‌گرفته`** (`ignored`).
- **Check**: Inspect `sender` (e.g. `+98300099...` or `98200010`) and `package_name` in `/inbound`.
- **Likely Cause**: Real Iranian carrier sender ID for this bank was not in the seeded `bank_senders` list yet (`TODO_VERIFY` in [BANK-COVERAGE.md](file:///d:/Project%20File/Cart/BANK-COVERAGE.md)).
- **Fix**:
  1. In Admin `/inbound`, click **`رفع مشکل`** on that row.
  2. Confirm pre-detected bank dropdown -> click **`افزودن فرستنده «...» به بانک و بازپخش`** (adds sender to `bank_senders` and automatically calls `POST /v1/admin/inbound/:id/replay`).
- **Verify**: Message status updates to `matched` (if matching pending order exists) or `unmatched`, and all future SMS from that sender prioritize the bank cleanly.

### `c2`: Message reaches `/inbound` with status `invalid` (`NO_PATTERN_MATCHED` or `DEBIT_KEYWORD_MATCHED`)
- **Symptom**: Row appears in `/inbound` with red **`نامعتبر`** (`invalid`), e.g. `NO_PATTERN_MATCHED`.
- **Check**: Look at the verbatim `body` in `/inbound` and `failure_reason`.
- **Likely Cause**: Bank SMS wording differs from seeded regex (new abbreviation, spaces, missing header keyword, or customer actually triggered an *outgoing* debit message containing a debit keyword).
- **Fix**:
  1. Open **`رفع مشکل`** -> verify it is a genuine *credit/deposit* SMS (not a debit alert).
  2. Copy raw `body` -> open **`/bank-patterns`** -> select the bank -> paste into **آزمایش زنده عبارت باقاعده (Simulator)** -> refine `regex` / `creditKeywords` -> save pattern (hot-reloads Redis cache immediately!).
  3. Return to `/inbound` -> click **`رفع مشکل`** -> **`افزودن به نمونه‌های تاییدشده`** + **`بازپخش پیام (Replay)`** (`POST /v1/admin/inbound/:id/replay`).
- **Verify**: Replay returns `matched` (if order still pending) and marks order `paid` + dispatches webhook (audited in `/audit`). Run `pnpm --filter @resid/api exec tsx ../../scripts/test-bank-samples.ts` if also adding to `bank-catalog.ts`.

### `c3`: Message reaches `/inbound` with status `unmatched` (`NO_MATCHING_PENDING_ORDER` / `MULTIPLE_MATCHING_ORDERS`)
- **Symptom**: Yellow **`تطبیق‌نشده`** (`unmatched`) in `/inbound` and item queued in `/unmatched`.
- **Check**: Click **`رفع مشکل`** in `/inbound` -> compare `parsed` (`amountRial`, `cardLast4`) against the **سفارش‌های در انتظار فعلی** table (`amount_diff_rial`).
- **Likely Cause**:
  1. Customer manually typed the *base* rounded amount instead of the unique total (`amount_diff_rial != 0`).
  2. Order expired (> 15 min) before transfer settled (status became `expired` or `cooling`).
  3. Parser read `تومان` vs `ریال` incorrectly (10x off in `amount_diff_rial`).
  4. Customer transferred to a different card on the same phone and SMS omitted last 4 digits.
- **Fix**:
  - If customer paid wrong/rounded amount for an identifiable pending order -> click **`تایید دستی با این سفارش`** inside Fix-It or `/unmatched` (note expired orders reject API confirmation safely).
  - If 10x Toman/Rial issue -> fix `amountUnit` / `unitGroup` in `/bank-patterns`, then tap **`بازپخش پیام (Replay)`**.
- **Verify**: Order transitions to `paid` and webhook queues cleanly.

### `c4`: Order transitions to `paid`, shop backend never receives webhook
- **Symptom**: `/orders` says **`پرداخت‌شده`**, `/webhooks` shows `failed` or `pending`.
- **Check**: Open Admin `/merchants/<id>/webhooks` or `/webhooks` -> inspect `response_status`, `last_error`, `attempts`.
- **Likely Cause**: Shop `webhook_url` is unreachable from API container (`localhost` instead of `host.docker.internal` or public IP), returns non-2xx, times out (`> 10s`), or shop webhook verification code computed HMAC wrong (`sha256=HMAC-SHA256(${rawBody}${timestamp}, webhook_secret)`).
- **Fix**: Fix shop endpoint URL / signature verifier, then click **`ارسال مجدد` (Replay)** on the failed delivery row.
- **Verify**: Webhook delivery status transitions to `sent` (`HTTP 200`).

### `c5`: Pairing rejected on phone (`PAIRING_CODE_EXPIRED` / `PAIRING_LOCKED` / `DEVICE_DISABLED` / etc.)
- **Symptom**: App stays on Step 1 and shows a red error beneath the 8-digit pairing code box.
- **Check & Fix by exact Persian error message**:
  - **«کد جفت‌سازی منقضی شده است»** (`PAIRING_CODE_EXPIRED`, > 10 min) -> Go to `/devices` -> **جفت‌سازی مجدد** -> enter fresh 8-digit code.
  - **«کد جفت‌سازی نادرست است یا قبلاً استفاده شده»** (`PAIRING_CODE_UNKNOWN`) -> Re-check digits (codes are single-use; re-pair if already consumed).
  - **«این دستگاه در پنل ادمین غیرفعال شده است»** (`DEVICE_DISABLED`) -> Click **فعال‌سازی** on that card in `/devices`.
  - **«تعداد تلاش‌های جفت‌سازی بیش از حد مجاز (۵ بار در دقیقه)»** (`RATE_LIMITED`, HTTP 429) -> Wait 60 seconds.
  - **«به دلیل تلاش‌های ناموفق زیاد مسدود شده است (تا ۱ ساعت)»** (`PAIRING_LOCKED`, HTTP 429 after 20 failures/hr) -> Wait 1h or flush Redis `resid:pair:fail:*` key on ops side after confirming legitimate operator.
  - **«کد ۳۲ کاراکتری HTTP توسعه‌دهنده مطابقت ندارد»** (`INVALID_DEV_OVERRIDE_CODE`) -> Open Device **جزئیات** in Admin `/devices` and copy the exact 32-char code.
- **Verify**: Pairing returns `200 OK` and advances automatically to Wizard Step 2.

### `c6`: Release APK blocks Server URL (`https://` required) or fails SSL/TLS handshake
- **Symptom**: App red validation text says only `https://` is permitted, or connection test fails with `SSLHandshakeException` / `CertPathValidatorException`.
- **Check**: Inspect URL in app (`http://` vs `https://`) and verify `https://<IP_OR_DOMAIN>/api/readyz` in phone Chrome.
- **Likely Cause**:
  1. Entered `http://` in `app-release.apk` without owner dev override enabled.
  2. Entered `https://<LAN_IP>` (Path B) before installing `certs/resid-local-ca.crt` in phone Android CA Store, OR phone CA cert expired / generated for an old LAN IP (`DHCP` changed PC IP!).
- **Fix**:
  - Recommended: Re-run `.\scripts\create-local-ca.ps1` if PC LAN IP changed, restart Caddy, install `certs/resid-local-ca.crt` in **Settings -> Security -> Encryption & credentials -> Install a certificate -> CA certificate**, then set Server URL `https://<LAN_IP>/api`.
  - Quick owner-only fallback: Enable **حالت توسعه‌دهنده مالک** with 32-char code from `/devices` Detail modal + `http://<LAN_IP>/api` (owner's test phone ONLY).
- **Verify**: **تنظیمات -> آزمایش اتصال** returns green latency in ms.

### `c7`: Android 13–15 greys out Notification Access (`Restricted setting`)
- **Symptom**: Inside Notification Listener settings, toggling **شنونده پیام‌های بانکی رسید** is disabled with *"For your security, this setting is currently unavailable."*
- **Check**: Android API level is 33+ (Android 13/14/15) and APK was sideloaded outside Google Play.
- **Likely Cause**: Standard Android sideload protection for sensitive Notification Listener permissions.
- **Fix**: Tap **باز کردن اطلاعات برنامه (App Info)** in Resid Wizard/Diagnostics -> tap top-right **`⋮`** menu -> **Allow restricted settings** -> authenticate PIN/fingerprint -> return to Notification Access and enable Resid.
- **Verify**: **دسترسی شنونده پیامک/اعلان بانکی** card turns green in phone **عیب‌یابی** and Admin `/devices` shows `اعلان فعال`.

### `c8`: App works while screen is unlocked, stops capturing SMS after 10–30 minutes idle
- **Symptom**: Works immediately after opening Resid, then misses bank SMS when screen stays off on a counter phone.
- **Check**: Device brand (`Xiaomi`, `Huawei`, `Samsung`, `OPPO`/`Vivo`) and Admin `/devices` badges (`محدودیت باتری فعال` / `بدون Exact Alarm`).
- **Likely Cause**: Aggressive OEM background process killer (MIUI Powerkeeper, EMUI App Launch, Samsung Adaptive Battery).
- **Fix**: Open phone **عیب‌یابی** tab -> follow every vendor-specific toggle shown at top (`Autostart`, `No restrictions`, Lock 🔒 in Recents, `Alarms & reminders` allowed).
- **Verify**: Lock screen for **5 minutes**, run `.\scripts\simulate-sms.ps1` OR send a small transfer -> heartbeat continues and SMS captures without unlocking phone.

### `c9`: Dual-SIM phone misses SMS arriving on SIM 2 (or SIM 1)
- **Symptom**: Phone captures SMS from one carrier/bank SIM but ignores bank SMS arriving on the second SIM slot.
- **Check**: Phone **تنظیمات -> فیلتر سیم‌کارت** chip selection + **عیب‌یابی** `[SMS]` logs showing `slot=0` vs `slot=1`.
- **Likely Cause**: `watchedSimSlot` was set to `0` (`سیم ۱`) or `1` (`سیم ۲`) instead of All SIMs.
- **Fix**: Set **همه سیم‌کارت‌ها** (`-1`), tap Save, or select the exact SIM slot verified from the `[SMS]` event log detail.
- **Verify**: Send SMS to SIM 2 -> `[SMS]` INFO entry logs and syncs to `/inbound`.

### `c10`: Customer claims they paid twice, or duplicate SMS triggers confusion
- **Symptom**: Shop owner suspects double charge or sees duplicate delivery concern.
- **Check**: Inspect `/inbound` row & `/orders/<id>` timeline, and tap **`متن خام (ممیزی)`** (`GET /v1/admin/inbound/:id/raw`) to export exact verbatim bank text + `dedupe_hash`.
- **Likely Cause**: Android WorkManager/notification + SMS captured both notifications, or network retry resent `POST /v1/ingest`. Server enforces atomic `dedupe_hash` uniqueness -> second request returns `dedupe: true`, NEVER pays twice.
- **Fix**: Verify in `/audit` that only ONE `matched` transition & ONE webhook delivery exist; share raw disputed SMS payload (audited) if bank dispute persists. *(Note: `inbound_messages` rows are immutable audit evidence and are never deleted.)*
- **Verify**: `orders.status = paid`, `matched_inbound_id` matches canonical row, `GET /v1/admin/audit` confirms `inbound.raw_export` audit trail.

### `c11`: In-app APK self-update download or install fails
- **Symptom**: Update dialog shows `SHA-256` verification failed, `HTTP` error, or Android refuses installation ("App not installed as package conflicts").
- **Check**: Phone **عیب‌یابی** `[UPDATE]` logs + verify release keystore consistency.
- **Likely Cause**:
  1. New APK was signed with a different keystore (or you installed `app-debug.apk` and tried updating with `app-release.apk`, which have different `applicationId`s: `.debug` vs base).
  2. **Install unknown apps** permission not granted yet.
  3. Release uploaded was corrupted or URL uses `http://` without owner override.
- **Fix**: Ensure Release APK was signed by `%USERPROFILE%\.resid\resid-release.jks`, grant **Install unknown apps**, and re-publish cleanly in Admin `/releases`.
- **Verify**: Update downloads, passes SHA-256 verification, and installs cleanly over version `N` preserving pairing config.

### `c12`: STOP — When None of the Trees Resolve It (Paste Diagnostic Package to Engineer)
If an issue persists after walking the relevant tree above:
1. On server/PC run:
   ```powershell
   node scripts/diagnose.mjs
   ```
   Copy the full terminal output.
2. In Admin UI `/devices`, click **`کپی عیب‌یابی`** on the affected device card (copies full telemetry + last 20 heartbeat events JSON).
3. On the Android phone, open **عیب‌یابی -> ارسال فایل لاگ** (exports **`resid-logs-v<version>-<deviceId>.txt`**).
4. *(If running Docker stack)* Capture last 200 API log lines:
   ```powershell
   docker compose -f docker-compose.prod.yml logs --tail=200 api
   ```
5. **STOP** and paste those 4 outputs together to the engineer (never wipe the database or reinstall over lost logs before saving `resid-logs-*.txt`).
