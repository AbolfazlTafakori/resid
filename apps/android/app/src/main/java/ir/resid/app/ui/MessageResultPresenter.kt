package ir.resid.app.ui

import ir.resid.app.data.db.MAX_SYNC_ATTEMPTS
import ir.resid.app.data.db.PendingMessageEntity

data class MessageResult(
    val title: String,
    val tone: ResidStatusTone,
    val detail: String? = null,
)

/**
 * What the server decided about a queued message, in the operator's words.
 * Reason texts mirror the labels in packages/shared/src/transactions.ts.
 */
object MessageResultPresenter {
    val REASON_LABELS: Map<String, String> = mapOf(
        "MULTIPLE_MATCHING_ORDERS" to "چند سفارش باز با همین مبلغ وجود دارد",
        "ROUNDED_AMOUNT" to "مشتری مبلغ را بدون کد یکتا واریز کرده است",
        "LATE_PAYMENT" to "واریز پس از پایان مهلت سفارش",
        "ORDER_CANCELLED" to "سفارش این مبلغ پیش‌تر لغو شده است",
        "POSSIBLE_DOUBLE_PAYMENT" to "احتمال پرداخت دوباره همین سفارش",
        "UNTRUSTED_SENDER" to "فرستنده یک شماره شخصی است، نه بانک",
        "UNKNOWN_ACCOUNT" to "واریز به حسابی است که در کارت‌ها ثبت نشده",
        "MANUAL_REVIEW_KIND" to "این نوع واریز نیاز به بررسی دستی دارد",
        "MISSING_CREDIT_KEYWORD" to "نشانه‌ای از واریز در متن نیست",
        "PENDING_OR_BLOCKED_MESSAGE" to "مبلغ هنوز قطعی نشده یا مسدود است",
        "REVERSAL_OR_FAILED_MESSAGE" to "تراکنش ناموفق یا برگشتی",
        "REVERSAL_NO_MATCHING_PAID_ORDER" to "برگشت واریز بدون سفارش متناظر",
        "REVERSAL_ORDER_NOT_REVERSIBLE" to "سفارش این برگشت دیگر قابل تغییر نیست",
        "AMBIGUOUS_AMOUNT_SPACING" to "فاصله‌گذاری مبلغ مبهم است",
        "AMBIGUOUS_AMOUNT_UNIT" to "واحد مبلغ (ریال یا تومان) مشخص نیست",
    )

    fun present(message: PendingMessageEntity): MessageResult = when {
        message.synced -> serverVerdict(message)
        message.attempts >= MAX_SYNC_ATTEMPTS ->
            MessageResult("ارسال متوقف شد؛ سرور پیام را نپذیرفت", ResidStatusTone.Danger)
        else -> MessageResult("در صف ارسال", ResidStatusTone.Warning)
    }

    private fun serverVerdict(message: PendingMessageEntity): MessageResult {
        val detail = message.failureReason?.let(REASON_LABELS::get)
        return when (message.matchStatus) {
            "matched" -> MessageResult("پرداخت تأیید شد", ResidStatusTone.Success)
            "unmatched" -> unmatchedVerdict(detail)
            "reversed" -> MessageResult("واریز برگشت خورد", ResidStatusTone.Danger)
            "ignored" -> ignoredVerdict(message)
            "invalid" -> invalidVerdict(message, detail)
            // Delivered before the app stored verdicts, or a status this version does not know.
            else -> MessageResult("به سرور ارسال شد", ResidStatusTone.Neutral, detail)
        }
    }

    // With a specific reason an order may well exist, so "no order found" would mislead.
    private fun unmatchedVerdict(detail: String?): MessageResult {
        val title = if (detail == null) "سفارش متناظر پیدا نشد" else "خودکار تأیید نشد؛ بررسی دستی لازم است"
        return MessageResult(title, ResidStatusTone.Warning, detail)
    }

    private fun ignoredVerdict(message: PendingMessageEntity): MessageResult =
        if (message.failureReason == "DUPLICATE_NOTIFICATION") {
            MessageResult("اعلام تکراری همان واریز", ResidStatusTone.Neutral)
        } else {
            MessageResult("نادیده گرفته شد", ResidStatusTone.Neutral)
        }

    private fun invalidVerdict(message: PendingMessageEntity, detail: String?): MessageResult = when {
        message.failureReason == "DEBIT_OR_NON_CREDIT_MESSAGE" || message.transactionKind == "debit" ->
            MessageResult("پیام برداشت بود", ResidStatusTone.Neutral)
        message.failureReason == "OTP_MESSAGE" || message.transactionKind == "otp" ->
            MessageResult("پیام رمز بود", ResidStatusTone.Neutral)
        else -> MessageResult("متن پیام شناخته نشد", ResidStatusTone.Warning, detail)
    }
}
