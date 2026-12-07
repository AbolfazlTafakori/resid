# @resid/sdk — Official TypeScript / Node.js SDK

Zero-dependency, strict-typed TypeScript SDK (ESM + CJS) for accepting automated Iranian card-to-card payments via **Resid**.

## Installation

```bash
pnpm add @resid/sdk
```

## Quickstart (Telegram Bot with grammY + Node 20)

```ts
import express from 'express';
import { Bot } from 'grammy';
import { ResidClient, verifyWebhookSignature } from '@resid/sdk';

const resid = new ResidClient({
  apiId: process.env.RESID_API_ID!,
  apiSecret: process.env.RESID_API_SECRET!,
  baseUrl: process.env.RESID_API_URL ?? 'https://api.yourdomain.ir',
});

const bot = new Bot(process.env.TELEGRAM_BOT_TOKEN!);

bot.command('buy', async (ctx) => {
  const link = await resid.createLink({
    baseAmountRial: 1_500_000, // 150,000 Toman
    orderRef: `TG-${ctx.from?.id}-${Date.now()}`,
    customerRef: String(ctx.from?.id ?? ''),
  });

  await ctx.reply(
    `لینک پرداخت کارت‌به‌کارت آماده شد (مبلغ دقیق: ${link.total_amount_rial.toLocaleString('fa-IR')} ریال):`,
    {
      reply_markup: {
        inline_keyboard: [[{ text: '💳 پرداخت آنلاین کارت‌به‌کارت', url: link.url }]],
      },
    },
  );
});

const app = express();
app.post('/webhooks/resid', express.raw({ type: 'application/json' }), async (req, res) => {
  if (!verifyWebhookSignature(req.body, req.headers, process.env.RESID_WEBHOOK_SECRET!)) {
    return res.sendStatus(401);
  }

  const event = JSON.parse(req.body.toString('utf8'));
  // Important: webhook delivery is at-least-once — dedupe by event.id
  if (event.event === 'payment_link.paid') {
    const chatId = event.data.order_ref?.split('-')[1];
    if (chatId) {
      await bot.api.sendMessage(chatId, `✅ پرداخت شما با مبلغ ${event.data.total_rial} ریال تایید شد!`);
    }
  }
  return res.sendStatus(200);
});
```

## Webhook Signature Verification

Resid signs every outbox webhook payload using **RFC 4231 HMAC-SHA-256** over:

```text
`${X-Resid-Timestamp}.${rawBody}`
```

`verifyWebhookSignature(rawBody, headers, secret)` uses `crypto.timingSafeEqual` on equal-length UTF-8 buffers and enforces a default **300-second** replay window.
