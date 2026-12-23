# راهنمای سریع پذیرنده (Merchant Guide)

این راهنما برای راه‌اندازی سریع درگاه کارت‌به‌کارت **رسید (Resid)** روی فروشگاه، ربات تلگرام یا اپلیکیشن شما نوشته شده است.

---

## ۱. ورود اول و آماده‌سازی در ۵ دقیقه

1. **دریافت دعوت‌نامه و ورود امن (`/panel/login`)**:
   - این سامانه ایمیل ارسال نمی‌کند؛ مالک پلتفرم یک **رمز عبور موقت** و نشانی `/panel/login` در اختیار شما می‌گذارد.
   - بلافاصله پس از اولین ورود به صفحه تنظیم امنیت هدایت می‌شوید: رمز عبور جدید (حداقل ۱۰ کاراکتر) تعیین کنید و کد دو‌مرحله‌ای **TOTP** (Google Authenticator یا مشابه) را اسکن و تایید کنید.
2. **ثبت کارت بانکی و اتصال گوشی اندروید (`/panel/cards` → `/panel/download` → `/panel/devices`)**:
   - شماره کارت ۱۶ رقمی فعال خود را در بخش **کارت‌ها** ثبت کنید.
   - فایل APK را از **دانلود اپ** (یا نشانی عمومی `/download`) روی گوشی اندرویدی خود نصب کنید. در اندروید ۱۳ به بالا پس از نصب به مسیر `Settings → Apps → Resid Relay → ⋮ → Allow restricted settings` بروید، بهینه‌سازی باتری را خاموش کنید (`Unrestricted`) و دسترسی اعلان و دریافت پیامک بدهید.
   - در بخش **دستگاه‌ها** یک کد جفت‌سازی **۸ رقمی** (دارای ۱۰ دقیقه اعتبار) بسازید و داخل اپلیکیشن گوشی وارد کنید.
3. **شخصی‌سازی برند و بازگشت (`/panel/brand` و `/panel/settings`)**:
   - لوگو (PNG/SVG/WebP تا ۵۰۰ کیلوبایت)، رنگ اصلی و متن‌های راهنما را انتخاب کنید و خروجی را در **پیش‌نمایش زنده** ببینید.
   - در **تنظیمات**، آدرس بازگشت (`callback_url`)، اطلاعات پشتیبانی و کلید امضای وب‌هوک را پیکربندی کنید.
4. **صدور کلید API و ثبت وب‌هوک (`/panel/api-keys` و `/panel/webhooks`)**:
   - کلید جدید با دسترسی حداقلی (مثلاً `payment_links:write` و `orders:read`) بسازید و `key_secret` یک‌بارنمایش را ذخیره کنید.
   - در بخش **وب‌هوک‌ها**، نشانی سرور خود را ثبت و کلید `rwh_...` را ذخیره کنید (دکمه **تست** یک رویداد نمونه امضاشده ارسال می‌کند).

---

## ۲. نمونه کد اتصال و بررسی امضا

### الف) Node.js / TypeScript (`@resid/sdk`)

```ts
import express from 'express';
import { ResidClient, verifyWebhookSignature, verifyReturnSig } from '@resid/sdk';

const resid = new ResidClient({
  apiId: process.env.RESID_API_KEY!,
  apiSecret: process.env.RESID_API_SECRET!,
  baseUrl: process.env.RESID_API_URL!, // مثلاً https://api.yourdomain.ir
});

// ۱) ساخت لینک پرداخت
const link = await resid.createLink({
  baseAmountRial: 1_500_000, // ۱۵۰ هزار تومان به ریال
  orderRef: 'ORD-1042',
  callbackUrl: 'https://yourshop.ir/payment/return',
});
// خریدار را به link.url هدایت کنید

const app = express();

// ۲) دریافت وب‌هوک امضاشده (همیشه از rawBody استفاده کنید)
app.post('/webhooks/resid', express.raw({ type: 'application/json' }), (req, res) => {
  if (!verifyWebhookSignature(req.body, req.headers, process.env.RESID_WEBHOOK_SECRET!)) {
    return res.sendStatus(401);
  }
  const evt = JSON.parse(req.body.toString('utf8'));
  // evt.id را برای جلوگیری از پردازش تکراری ذخیره کنید
  if (evt.event === 'payment_link.paid') {
    // سفارش evt.data.order_ref با موفقیت پرداخت شد
  } else if (evt.event === 'payment_link.paid_review') {
    // پرداخت بالاتر از سقف تایید خودکار است و در پنل منتظر تایید شماست
  }
  return res.sendStatus(200);
});

// ۳) اعتبارسنجی صفحه بازگشت خریدار (GET /payment/return?order_ref=...&status=...&total_rial=...&sig=...)
app.get('/payment/return', (req, res) => {
  const fullUrl = `${req.protocol}://${req.get('host')}${req.originalUrl}`;
  if (!verifyReturnSig(fullUrl, process.env.RESID_WEBHOOK_SECRET!)) {
    return res.status(400).send('امضای بازگشت نامعتبر است');
  }
  // توجه: تحویل کالا را فقط پس از تایید وضعیت paid از وب‌هوک یا GET /v1/payment-links/:id/status انجام دهید
  return res.send(`سفارش ${String(req.query.order_ref)} تایید شد`);
});
```

### ب) Python (`resid-sdk`)

```python
import os
from resid_sdk import ResidClient, verify_webhook_signature, verify_return_sig

client = ResidClient(
    api_id=os.environ["RESID_API_KEY"],
    api_secret=os.environ["RESID_API_SECRET"],
    base_url=os.environ["RESID_API_URL"],
)

link = client.create_link(
    base_amount_rial=1_500_000,
    order_ref="BOT-8812",
    callback_url="https://yourshop.ir/payment/return",
)

# داخل route وب‌هوک FastAPI/Django (روی bytes خام بدنه):
assert verify_webhook_signature(raw_body, request_headers, os.environ["RESID_WEBHOOK_SECRET"])

# داخل route بازگشت خریدار:
assert verify_return_sig(full_request_url, os.environ["RESID_WEBHOOK_SECRET"])
```

### ج) PHP 8+ (بدون وابستگی جانبی)

```php
<?php
$secret = getenv('RESID_WEBHOOK_SECRET');

// ۱) بررسی امضای وب‌هوک POST
$rawBody = file_get_contents('php://input');
$ts      = $_SERVER['HTTP_X_RESID_TIMESTAMP'] ?? '';
$sig     = strtolower(trim($_SERVER['HTTP_X_RESID_SIGNATURE'] ?? ''));

if (!ctype_digit($ts) || abs(time() - (int)$ts) > 300) { http_response_code(401); exit; }
$expectedWebhook = 'sha256=' . hash_hmac('sha256', $ts . '.' . $rawBody, $secret);
if (!hash_equals($expectedWebhook, $sig)) { http_response_code(401); exit; }

$event = json_decode($rawBody, true);
// $event['event'] === 'payment_link.paid' -> سفارش را تحویل دهید

// ۲) بررسی امضای بازگشت خریدار در صفحه Callback (GET)
$orderRef  = (string)($_GET['order_ref'] ?? '');
$status    = (string)($_GET['status'] ?? '');
$totalRial = (string)($_GET['total_rial'] ?? '');
$retSig    = strtolower(trim((string)($_GET['sig'] ?? '')));

$payload        = "order_ref={$orderRef}&status={$status}&total_rial={$totalRial}";
$expectedReturn = hash_hmac('sha256', $payload, $secret);
if (!hash_equals($expectedReturn, $retSig)) {
    http_response_code(400);
    exit('Invalid callback signature');
}
```

---

## ۳. نکات عملیاتی مهم

- **تفاوت `paid` و `paid_review`**: اگر مبلغ تراکنش از سقف تایید خودکار پلن یا سقف تنظیم‌شده شما بیشتر باشد، پس از رسیدن پیامک بانک وضعیت سفارش به `paid_review` می‌رود (ایونت `payment_link.paid_review`). پس از بررسی و تایید توسط شما (در **سفارش‌ها** یا **مغایرت‌ها**) یا اپراتور کل، وضعیت نهایی `paid` شده و وب‌هوک `payment_link.paid` ارسال می‌شود.
- **مغایرت و پیشنهاد سرشماره جدید پیامک**: اگر پیامکی از سرشماره جدید بانکی دریافت شد و خودکار تطبیق نیافت، در بخش **پیامک‌ها** دکمه **رفع مشکل** را بزنید تا درخواست افزودن سرشماره مستقیماً برای اپراتور کل ارسال شود.
- **بازگشت خریدار vs وب‌هوک**: هرگز فقط به رسیدن مرورگر کاربر به صفحه `callback_url` اتکا نکنید؛ حتماً `sig` را بررسی و تایید نهایی را از طریق وب‌هوک امضاشده (`payment_link.paid`) یا `GET /v1/payment-links/:id/status` انجام دهید.

## ۴. چند فروشگاه، کارت مشترک و حسابدار

- **کارت مشترک:** در پنل مدیریت، صفحه کارت‌های فروشگاه صاحب کارت را باز کنید، «اشتراک» را بزنید و فروشگاه‌های دیگر را انتخاب کنید. فروشگاه‌ها می‌توانند یک یا چند کارت مشترک داشته باشند. فقط گوشی فروشگاه صاحب کارت باید پیامک‌ها را برساند.
- **جدا شدن واریزها:** مبلغ یکتا بین همه فروشگاه‌های یک کارت مشترک است. هر واریز فقط به فروشگاه خودش می‌رسد و فقط همان سایت خبردار می‌شود.
- **فروش هر فروشگاه:** صفحه «فروش فروشگاه‌ها» در پنل مدیریت همه را کنار هم نشان می‌دهد. هر پذیرنده در صفحه «فروش و حسابداری» فقط فروش خودش را می‌بیند.
- **دیدن فروش در اپ:** در صفحه «فروش و حسابداری» یک کد دسترسی بسازید و آن را در بخش «فروش» اپ وارد کنید. برای هر فروشگاه یک کد لازم است و یک گوشی می‌تواند چند فروشگاه داشته باشد.
- **گوشی حسابدار:** در شروع اپ «حالت حسابداری» را بزنید. این گوشی پیامکی نمی‌خواند و هیچ دسترسی‌ای نمی‌خواهد. دسترسی آن را هر وقت بخواهید از پنل قطع کنید.
