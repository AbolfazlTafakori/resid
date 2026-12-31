# TazhadPAY Android Product Architecture & Integration Notes

این سند معماری دو اپلیکیشن اندروید **تژاد پی (TazhadPAY)**، جریان‌های کاربری، اندپوینت‌های استفاده‌شده از هسته API موجود، و فهرست قابلیت‌های نیازمند توسعه در سرور پیش از نسخه تولید را مستند می‌کند.

## ۱. ساختار دو اپلیکیشن و ماژول مشترک

| ماژول | نام تجاری | شناسه بسته (`applicationId`) | مخاطب و سطح ایزوله‌سازی |
| :--- | :--- | :--- | :--- |
| `:core` | هسته مشترک طراحی و شبکه | `ir.tazhadpay.core` | توکن‌های رنگی، فونت Vazirmatn، لوگوی رسمی، فرمت جلالی/ریال/تومان، ماسک PAN/شبا، ذخیره رمزنگاری‌شده کلید-مقدار و قراردادهای شبکه |
| `:owner` | **TazhadPAY Owner Operations** | `ir.tazhadpay.owner` | مالک پلتفرم (`owner`)، مدیر عملیات (`admin`) و پشتیبان فقط‌خواندنی مالی (`support`) — کنترل سراسری و صندوق متمرکز سرور |
| `:app` | **TazhadPAY Merchant Relay** | `ir.resid.app` (حفظ‌شده) | رله محلی پیامک/اعلان بانکی + حالت گزارش ۸ رقمی حسابداری + **پنل تک‌پذیرنده ایزوله‌شده** (`v1/merchant/*`) منحصراً برای نقش `merchant` |

---

## ۲. معماری اطلاعات و ناوبری

### الف) اپلیکیشن مالک (`:owner`)
- **نوار پایین (۵ مقصد اصلی):**
  1. `نمای کلی` (`overview`): ۱۱ شاخص کلیدی، انتخابگر بازه (`امروز` / `۷ روز` / `۳۰ روز` / `بازه شمسی`)، تغییر واحد (`تومان`/`ریال`)، نمودار روند فروش، برترین فروشگاه‌ها، سلامت زیرساخت
  2. `پیام‌ها` (`messages`): صندوق یکپارچه رویدادهای بانکی همگام‌سازی‌شده با سرور، ۱۰ فیلتر پیشرفته، برچسب اطمینان پارس و یکتاسازی (`dedupe_hash`)، جزئیات با تایم‌لاین ۷ مرحله‌ای و افشای متن خام با ثبت ممیزی و `FLAG_SECURE`
  3. `فروشگاه‌ها` (`stores`): جستجو و ۸ فیلتر عملیاتی، کارت ۱۴ شاخصی فروشگاه، ساخت/تعلیق/فعال‌سازی/حذف نرم (حذف دائمی از موبایل مسدود است) + صفحه جزئیات **۱۲ تب**
  4. `دستگاه‌ها` (`devices`): پایش آنلاین/آفلاین/تاخیر همگام‌سازی، باتری، شبکه، سیم‌کارت، نسخه اپ/اندروید، مجوز اعلان، عمق صف ارسال، صدور کد اتصال ۸ رقمی، اتصال مجدد، غیرفعال‌سازی و چک‌لیست عیب‌یابی
  5. `بیشتر` (Bottom Sheet): `حساب‌های بانکی` (با مدیریت اشتراک‌گذاری بین فروشگاه‌ها)، `سفارش‌ها`, `لینک‌های پرداخت`, `تطبیق‌نشده‌ها`, `فروش و حسابداری`, `تسویه حساب`, `وب‌هوک‌ها`, `هشدارها`, `گزارش ممیزی`, `وضعیت API و یکپارچه‌سازی`, `تنظیمات امنیتی`
- **لینک عمیق (Deep Links):** `tazhadpay://owner/overview`, `tazhadpay://owner/stores/<merchantId>`, `tazhadpay://owner/messages`, `tazhadpay://owner/accounting`, `tazhadpay://owner/alerts`, `tazhadpay://owner/security`

### ب) اپلیکیشن پذیرنده و رله (`:app`)
- حفظ کامل سرویس پس‌زمینه `RelayForegroundService`، گیرنده‌های `SmsReceiver` و `BankNotificationListener`، صف محلی Room (نسخه ۶)، `SyncWorker`، امضای HMAC رله و تمامی مجوزهای دقیق مانیفست موجود.
- جابه‌جایی فوری بین **حالت رله دستگاه** (`وضعیت/راه‌اندازی`, `فروش`, `فیلتر پیامک`, `دسترسی‌ها`, `تنظیمات`) و **پنل اختصاصی پذیرنده** (`نمای کلی`, `فروش و تسویه`, `سفارش‌ها و لینک‌ها`, `پیامک‌ها و مغایرت‌ها` و `بیشتر` برای کارت‌ها، دستگاه‌ها، وب‌هوک‌ها، کلیدهای API و امنیت).
- اجرای ایزوله‌سازی پذیرنده: ورود نقش‌های `owner` / `admin` / `support` در این اپ مسدود می‌شود و هیچ آمار سراسری، فروشگاه دیگر یا گزارش ممیزی داخلی نمایش داده نمی‌شود.

---

## ۳. قانون حیاتی پیامک و جلوگیری از پرداخت تکراری

- پردازش تجمیعی پلتفرم در سرور با کلید یکتای `dedupe_hash` انجام می‌شود؛ صندوق پیامک‌های اپلیکیشن مالک فقط داده‌های نرمال‌سازی‌شده و همگام‌شده از سرور را می‌خواند و هرگز پیامک‌ها را به‌صورت مجزا دوباره پردازش یا تبدیل به پرداخت دوم نمی‌کند.
- اگر یک پیامک از دو دستگاه رله به سرور ارسال شود، وضعیت آن در سطح پلتفرم به‌صورت **تکراری (Duplicate)** مشخص می‌شود تا هر واریز حداکثر یک سفارش را تایید کند.

---

## ۴. اندپوینت‌های استفاده‌شده از API موجود (`apps/api`)

| دامنه | اندپوینت‌های متصل‌شده در `:core` (`TazhadPayApis.kt`) |
| :--- | :--- |
| احراز هویت و نشست | `POST /v1/admin/auth/login` (پشتیبانی `Authorization: Bearer` در `AdminJwtGuard`), `POST /v1/admin/auth/refresh`, `POST /v1/admin/auth/logout`, `POST /v1/admin/auth/logout-all`, `GET /v1/admin/auth/me`, `POST /v1/admin/auth/change-password`, `POST /v1/admin/auth/totp/setup`, `POST /v1/admin/auth/totp/verify` |
| داشبورد و فروش مالک | `GET /v1/admin/orders/summary`, `GET /v1/admin/sales`, `GET /v1/admin/settlement`, `GET /v1/admin/orders`, `POST /v1/admin/orders/:id/confirm-review`, `POST /v1/admin/orders/:id/cancel` |
| فروشگاه‌ها | `GET /v1/admin/merchants`, `POST /v1/admin/merchants`, `PATCH /v1/admin/merchants/:id`, `DELETE /v1/admin/merchants/:id` (حذف نرم), `POST /v1/admin/merchants/:id/rotate-secret`, `GET /v1/admin/merchants/:id/users`, `GET /v1/admin/merchants/:id/api-keys` |
| حساب‌های بانکی | `GET /v1/admin/merchants/:merchantId/cards`, `POST /v1/admin/merchants/:merchantId/cards`, `PUT /v1/admin/merchants/:merchantId/cards/:id/shares`, `DELETE /v1/admin/merchants/:merchantId/cards/:id` |
| دستگاه‌های رله | `GET /v1/admin/devices`, `POST /v1/admin/merchants/:merchantId/devices`, `POST /v1/admin/devices/:id/re-pair`, `POST /v1/admin/devices/:id/disable`, `POST /v1/admin/devices/:id/enable` |
| پیامک‌ها و مغایرت‌ها | `GET /v1/admin/inbound`, `GET /v1/admin/inbound/:id/raw`, `POST /v1/admin/inbound/:id/replay`, `POST /v1/admin/unmatched/:id/confirm-order`, `POST /v1/admin/unmatched/:id/ignore` |
| وب‌هوک، هشدار و ممیزی | `GET /v1/admin/webhook-endpoints`, `GET /v1/admin/webhooks`, `POST /v1/admin/webhooks/:id/replay`, `GET /v1/admin/alerts`, `POST /v1/admin/alerts/:id/read`, `GET /v1/admin/audit`, `GET /healthz` |
| پنل تک‌پذیرنده (`:app`) | `GET /v1/merchant/summary`, `GET /v1/merchant/sales`, `GET /v1/merchant/orders`, `GET /v1/merchant/cards`, `GET /v1/merchant/devices`, `GET /v1/merchant/inbound`, `GET /v1/merchant/unmatched`, `POST /v1/merchant/unmatched/:id/confirm`, `GET /v1/merchant/webhooks/endpoints`, `GET /v1/merchant/webhooks/deliveries`, `GET /v1/merchant/api-keys` |
| رله محلی (`:app` موجود) | `POST /v1/device/pair`, `POST /v1/device/heartbeat`, `POST /v1/ingest`, `POST /v1/ingest/batch`, `GET /v1/app/latest`, `GET /v1/app/reports/summary`, `GET /v1/app/reports/orders` |

---

## ۵. قابلیت‌های نیازمند توسعه در بک‌اند پیش از تولید (بدون ساخت داده جعلی در حالت زنده)

1. **درخواست و تسویه بانکی واقعی:** `GET /v1/admin/settlement` فعلاً فقط گزارش محاسباتی ناخالص/کارمزد/خالص است؛ اندپوینت ثبت درخواست و ردیابی تسویه حساب برای مالک و پذیرنده لازم است.
2. **فیلتر سروری پیامک‌ها و امتیاز پارس:** اضافه شدن فیلترهای `amount_min`، `amount_max`، `duplicates_only`، `from` / `to` و برگرداندن فیلد عددی اطمینان پارس و تایم‌لاین کامل ۷ مرحله‌ای در `GET /v1/admin/inbound`.
3. **شمارش و مبلغ پرداخت‌های ناموفق (`failed`):** تجمیع پرداخت‌های ناموفق و منقضی در `GET /v1/admin/sales` و `GET /v1/admin/settlement`.
4. **مدیریت پیشرفته دستگاه رله از راه دور:** اندپوینت تغییر نام دستگاه، انتقال مستقیم بین فروشگاه‌ها بدون جفت‌سازی مجدد، لاگ رویدادهای دستگاه و ارسال دستور Push Sync.
5. **اندپوینت لینک‌های پرداخت در پورتال پذیرنده (`v1/merchant/payment-links`):** جهت مشاهده و ساخت لینک پرداخت از درون اپلیکیشن موبایل پذیرنده.
6. **ثبت ممیزی کامل تایید هشدار:** ذخیره شناسه اپراتور و یادداشت پیگیری هنگام فراخوانی `POST /v1/admin/alerts/:id/read`.
