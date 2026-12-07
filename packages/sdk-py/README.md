# resid-sdk — Official Python SDK

Zero-dependency typed Python client for the **Resid** card-to-card payment confirmation gateway.

## Installation

```bash
pip install resid-sdk
```

## Quickstart (`python-telegram-bot`)

```python
import os
from telegram import InlineKeyboardButton, InlineKeyboardMarkup, Update
from telegram.ext import Application, CommandHandler, ContextTypes
from resid_sdk import ResidClient, verify_webhook_signature

resid = ResidClient(
    api_id=os.environ["RESID_API_ID"],
    api_secret=os.environ["RESID_API_SECRET"],
    base_url=os.environ.get("RESID_API_URL", "https://api.yourdomain.ir"),
)

async def buy(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    user_id = update.effective_user.id
    link = resid.create_link(
        base_amount_rial=1_500_000,
        order_ref=f"PYTG-{user_id}",
        customer_ref=str(user_id),
    )
    keyboard = InlineKeyboardMarkup(
        [[InlineKeyboardButton("💳 پرداخت کارت‌به‌کارت", url=link["url"])]]
    )
    await update.message.reply_text(
        f"مبلغ دقیق واریز: {link['total_amount_rial']:,} ریال",
        reply_markup=keyboard,
    )

# Webhook handler (FastAPI / Flask):
def handle_webhook(raw_body: bytes, headers: dict[str, str]) -> int:
    if not verify_webhook_signature(raw_body, headers, os.environ["RESID_WEBHOOK_SECRET"]):
        return 401
    return 200
```
