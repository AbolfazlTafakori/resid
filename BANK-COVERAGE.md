# Iranian Bank SMS & App Notification Coverage (`BANK-COVERAGE.md`)

Resid performs **zero SMS/notification parsing on the Android device**. The Android relay forwards raw text untouched (`POST /v1/ingest`), and [bank-parser.ts](file:///d:/Project%20File/Cart/apps/api/src/modules/bank-patterns/bank-parser.ts) normalizes text server-side via [`normalizeBankText`](file:///d:/Project%20File/Cart/packages/shared/src/money.ts):
- Converts Persian digits (`۰-۹`) and Arabic-Indic digits (`٠-٩`) to ASCII (`0-9`).
- Unifies Arabic variants (`ي`/`ى` -> `ی`, `ك` -> `ک`, `ة` -> `ه`).
- Strips numeric thousands separators `,`, `٬`, `،`, whitespace, and ZWNJ (`\u200c`).
- Multiplies Toman amounts by `10n` (`BIGINT` Rial in DB; debit/purchase keywords are strictly rejected).

Source of truth: [bank-catalog.ts](file:///d:/Project%20File/Cart/packages/db/src/bank-catalog.ts) and [`DEFAULT_BANK_APP_PACKAGES`](file:///d:/Project%20File/Cart/packages/shared/src/constants.ts).

---

## 1. Automated Corpus Verification

Verify all 21 bank pattern definitions (63 deposit formats across `ریال`, `تومان`, Persian/Arabic digits, mixed separators, tracking refs, card last-4 + 21 debit negative tests) anytime:

```bash
pnpm --filter @resid/api exec tsx ../../scripts/test-bank-samples.ts
```

Notice that `bank_senders` and `bank_packages` are marked conservatively with **`TODO_VERIFY`** whenever an exact Iranian short-code sender number or APK package ID has not yet been confirmed on live Iranian SIM / banking hardware. When a real SMS fails or comes from an unmapped sender in the field:
- Open Admin `/inbound` -> click **رفع مشکل** -> one-click **"افزودن فرستنده به بانک و بازپخش"**, OR add the live SMS body as a **Verified Sample** (`POST /v1/admin/bank-patterns/:id/samples`) and run **Replay** (`POST /v1/admin/inbound/:id/replay`).
- For synthetic CLI verification from Windows, run `.\scripts\simulate-sms.ps1 -Bank melli` (or `-Bank mellat` / `-Bank blubank` / `-Bank rounded`).

> See [GETTING-STARTED.md](file:///d:/Project%20File/Cart/GETTING-STARTED.md) for deployment paths and [FIELD-TEST.md](file:///d:/Project%20File/Cart/FIELD-TEST.md) for field triage decision trees.

---

## 2. Seeded Bank Regex & SMS Sender Catalog (22 Banks)

| # | `bank_code` | Bank Name | Priority | Credit Samples | Debit Block Tested | Seeded Default Senders | Sender Status | Notes |
|---|---|---|---|---:|:---:|---|---|---|
| 1 | `melli` | بانک ملی ایران | 10 | 3 | Yes | `BankMelli`, `+9830009417` | `TODO_VERIFY` | Bam/SMS deposits (ریال/تومان), `*last4`, refs |
| 2 | `mellat` | بانک ملت | 20 | 3 | Yes | `BankMellat`, `98300033` | `TODO_VERIFY` | Account/card deposits in Rial & Toman |
| 3 | `tejarat` | بانک تجارت | 30 | 3 | Yes | `TejaratBank` | `TODO_VERIFY` | Tejarat / Bajet SMS patterns |
| 4 | `saman` | بانک سامان | 40 | 3 | Yes | `SamanBank` | `TODO_VERIFY` | Mobillet / SMS deposits |
| 5 | `pasargad` | بانک پاسارگاد | 50 | 3 | Yes | `BankPasargad` | `TODO_VERIFY` | Pasargad & WePod deposit alerts |
| 6 | `shahr` | بانک شهر | 60 | 3 | Yes | `ShahrBank` | `TODO_VERIFY` | Shahr / Shahr Plus credit alerts |
| 7 | `sepah` | بانک سپه | 70 | 3 | Yes | `BankSepah` | `TODO_VERIFY` | Sepah SMS deposits |
| 8 | `ayandeh` | بانک آینده | 80 | 3 | Yes | `AyandehBank` | `TODO_VERIFY` | Ayandeh / Kilid deposit alerts |
| 9 | `sina` | بانک سینا | 90 | 3 | Yes | `SinaBank` | `TODO_VERIFY` | Sina bank deposits |
| 10 | `resalat` | بانک قرض‌الحسنه رسالت | 100 | 3 | Yes | `ResalatBank` | `TODO_VERIFY` | Qarz-ol-Hasaneh deposits |
| 11 | `enbank` | بانک اقتصاد نوین | 110 | 3 | Yes | `ENBank` | `TODO_VERIFY` | Eqtesad Novin / Hamrah Novin deposits |
| 12 | `karafarin` | بانک کارآفرین | 120 | 3 | Yes | `KarafarinBank` | `TODO_VERIFY` | Karafarin / Hibank deposits |
| 13 | `kosar` | موسسه / بانک کوثر (ادغامی سپه) | 130 | 3 | Yes | `KosarBank` | `TODO_VERIFY` | Legacy Kosar headers merged into Sepah |
| 14 | `iranzamin` | بانک ایران‌زمین | 140 | 3 | Yes | `IranZamin` | `TODO_VERIFY` | Iran Zamin deposits |
| 15 | `gardeshgari` | بانک گردشگری | 150 | 3 | Yes | `Gardeshgari`, `Tobank` | `TODO_VERIFY` | Gardeshgari & Tobank deposit alerts |
| 16 | `melal` | موسسه اعتباری / بانک ملل | 160 | 3 | Yes | `MelalBank` | `TODO_VERIFY` | Melal bank deposits |
| 17 | `khavarmianeh` | بانک خاورمیانه | 170 | 3 | Yes | `MEBank` | `TODO_VERIFY` | Middle East Bank deposits |
| 18 | `blubank` | بلوبانک سامان | 180 | 3 | Yes | `BluBank`, `blu` | `TODO_VERIFY` | Blu push notifications & SMS (ريال/تومان) |
| 19 | `digipay` | دیجی‌پی | 190 | 3 | Yes | `DigiPay` | `TODO_VERIFY` | Wallet top-up / card transfer notifications |
| 20 | `saderat` | بانک صادرات ایران | 200 | 3 | Yes | `BankSaderat` | `TODO_VERIFY` | Sepehr deposit alerts |
| 21 | `parsian` | بانک پارسیان | 210 | 3 | Yes | `ParsianBank` | `TODO_VERIFY` | Parsian deposit alerts |
| 22 | `maskan` | بانک مسکن | 220 | 3 | Yes | `Bank Maskan`, `Maskan Bank` | Verified | Signed Rial amounts (`انتقال اینترنت:+2,007,160`); app package not known yet |

> **Important**: `BANK_CATALOG` SMS templates follow real Iranian banking phrasing, and regex matching runs against message text regardless of sender match (sender lookup adds bank prioritization first). Because Iranian bank short-codes vary by gateway operator, verify actual sender IDs on your shop SIM in `/inbound` and manage them live via `/bank-patterns`.

---

## 3. Multi-Card Disambiguation Behavior

When a merchant has multiple active cards linked (`cards` table):
1. Each pending/cooling order has unique `(merchant_id, card_id, total_amount_rial)`.
2. When `POST /v1/ingest` parses an incoming message and extracts `cardLast4` (4 digits), [`lockCandidateOrders`](file:///d:/Project%20File/Cart/apps/api/src/modules/ingest/ingest.repository.ts) searches pending orders matching `total_amount_rial` across the merchant's active cards whose masked PAN ends in `cardLast4`.
3. If `cardLast4` is omitted by the bank SMS or matches no alternate card, matching falls back to the relaying Android device's bound `device.cardId`.

---

## 4. Seeded Android Notification Package Whitelist (`bank_packages`)

Admins edit this list in **`/bank-patterns` -> «پکیج‌های مجاز اعلان اپلیکیشن‌های بانکی»**, and `HeartbeatWorker` / `PairDevice` syncs active package IDs to the Android device Room cache (`allowed_packages`).

| `bank_code` | Application | `package_name` | Status |
|---|---|---|---|
| `melli` | بام بانک ملی | `ir.bmi.bam.nativeweb` | Verified (`Google Play / Store package`) |
| `melli` | همراه بانک ملی (قدیم) | `com.pmb.mobile` | `TODO_VERIFY` on target phone |
| `mellat` | همراه بانک ملت | `ir.mellat.mobile` | `TODO_VERIFY` on target phone |
| `saman` | بلوبانک سامان | `com.samanpr.blu` | Verified |
| `saman` | موبایلت / همراه بانک سامان | `com.saman.mobilebank` | `TODO_VERIFY` on target phone |
| `digipay` | دیجی‌پی | `com.mydigipay.app.android` | Verified |
| `tejarat` | همراه بانک تجارت | `ir.tejaratbank.mobilebank` | `TODO_VERIFY` on target phone |
| `tejarat` | باجت تجارت | `com.tejaratbank.bajet` | `TODO_VERIFY` on target phone |
| `pasargad` | همراه بانک پاسارگاد | `com.bpi.mobilebank` | `TODO_VERIFY` on target phone |
| `pasargad` | ویپاد پاسارگاد | `ir.pasargad.wepod` | `TODO_VERIFY` on target phone |
| `sepah` | همراه بانک سپه | `com.tosan.dara.sepah` | Verified |
| `shahr` | همراه شهر پلاس | `com.citydi.hplus` | Verified |
| `sina` | همراه بانک سینا | `com.tosan.dara.sina` | Verified |
| `resalat` | همراه بانک رسالت | `mob.banking.android.resalat` | Verified |
| `enbank` | همراه نوین (اقتصاد نوین) | `com.farazpardazan.enbank` | Verified |
| `karafarin` | های‌بانک کارآفرین | `ir.karafarinbank.digital.mb` | Verified |
| `gardeshgari` | موبایل بانک گردشگری | `mob.banking.android.gardesh` | Verified |
| `gardeshgari` | توبانک گردشگری | `com.gardeshpay.app` | Verified |
| `ayandeh` | کیلید (بانک آینده) | `ir.ayandehbank.kilid` | `TODO_VERIFY` on target phone |
| `parsian` | همراه بانک پارسیان | `com.parsian.mobilebank` | `TODO_VERIFY` on target phone |
| `kosar` | همراه بانک کوثر (ادغام سپه) | `ir.kosar.mobile` | `TODO_VERIFY` on target phone |
| `iranzamin` | همراه بانک ایران‌زمین | `ir.izbank.mobile` | `TODO_VERIFY` on target phone |
| `melal` | همراه بانک ملل | `ir.melalbank.mobile` | `TODO_VERIFY` on target phone |
| `khavarmianeh` | همراه بانک خاورمیانه | `ir.middleeastbank.mobile` | `TODO_VERIFY` on target phone |

### Field Discovery Commands (When a Bank Uses a Custom App Variant)

Connect the phone via USB debugging and send a real push notification from the banking app, then run:

```powershell
# Inspect active notifications and find exact pkg=...
adb shell dumpsys notification --noredact | findstr pkg=

# Or inspect all installed banking packages on the phone
adb shell pm list packages | findstr /I "bank blu bmi saman mellat tejarat pasargad sepah shahr sina resalat tobank"
```

Add or toggle any discovered package live in **`/bank-patterns`**; active devices receive the updated list within **90 seconds** on their next heartbeat.
