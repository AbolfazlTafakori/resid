package ir.resid.app

import ir.resid.app.data.db.MAX_SYNC_ATTEMPTS
import ir.resid.app.data.db.PendingMessageEntity
import ir.resid.app.ui.MessageResult
import ir.resid.app.ui.MessageResultPresenter
import ir.resid.app.ui.ResidStatusTone
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class MessageResultPresenterTest {
    private fun message(
        status: String? = null,
        reason: String? = null,
        kind: String? = null,
        synced: Boolean = true,
        attempts: Int = 0,
    ) = PendingMessageEntity(
        dedupeHash = "h",
        source = "sms",
        sender = "Bank",
        body = "body",
        bankTsIso = "2026-12-06T07:00:00.000Z",
        attempts = attempts,
        synced = synced,
        matchStatus = status,
        failureReason = reason,
        transactionKind = kind,
    )

    private fun present(status: String?, reason: String? = null, kind: String? = null): MessageResult =
        MessageResultPresenter.present(message(status, reason, kind))

    @Test
    fun showsTheServerVerdict() {
        assertEquals(MessageResult("پرداخت تأیید شد", ResidStatusTone.Success), present("matched"))
        assertEquals(MessageResult("سفارش متناظر پیدا نشد", ResidStatusTone.Warning), present("unmatched"))
        assertEquals(MessageResult("واریز برگشت خورد", ResidStatusTone.Danger), present("reversed"))
        assertEquals(
            MessageResult("اعلام تکراری همان واریز", ResidStatusTone.Neutral),
            present("ignored", "DUPLICATE_NOTIFICATION"),
        )
    }

    @Test
    fun explainsWhyAnOrderWasNotConfirmed() {
        val reasons = listOf(
            "LATE_PAYMENT",
            "ROUNDED_AMOUNT",
            "UNTRUSTED_SENDER",
            "POSSIBLE_DOUBLE_PAYMENT",
            "MANUAL_REVIEW_KIND",
            "MULTIPLE_MATCHING_ORDERS",
            "ORDER_CANCELLED",
        )
        for (reason in reasons) {
            val result = present("unmatched", reason)
            assertEquals("خودکار تأیید نشد؛ بررسی دستی لازم است", result.title)
            assertEquals(MessageResultPresenter.REASON_LABELS.getValue(reason), result.detail)
            assertEquals(ResidStatusTone.Warning, result.tone)
        }
    }

    @Test
    fun saysNoOrderWasFoundOnlyWithoutASpecificReason() {
        val notFound = MessageResult("سفارش متناظر پیدا نشد", ResidStatusTone.Warning)
        assertEquals(notFound, present("unmatched", "NO_MATCHING_PENDING_ORDER"))
        assertEquals(notFound, present("unmatched", "SOME_FUTURE_REASON"))
        assertEquals(notFound, present("unmatched"))
    }

    @Test
    fun separatesDebitAndOtpFromUnreadableMessages() {
        val debit = MessageResult("پیام برداشت بود", ResidStatusTone.Neutral)
        val otp = MessageResult("پیام رمز بود", ResidStatusTone.Neutral)
        assertEquals(debit, present("invalid", "DEBIT_OR_NON_CREDIT_MESSAGE"))
        assertEquals(debit, present("invalid", kind = "debit"))
        assertEquals(otp, present("invalid", "OTP_MESSAGE"))
        assertEquals(otp, present("invalid", kind = "otp"))
        assertEquals(
            MessageResult("متن پیام شناخته نشد", ResidStatusTone.Warning),
            present("invalid", "NO_PATTERN_MATCHED"),
        )
    }

    @Test
    fun describesUnsentMessagesAndUnknownVerdicts() {
        assertEquals("در صف ارسال", MessageResultPresenter.present(message(synced = false, attempts = 3)).title)
        val stopped = MessageResultPresenter.present(message(synced = false, attempts = MAX_SYNC_ATTEMPTS))
        assertEquals(ResidStatusTone.Danger, stopped.tone)
        assertEquals("به سرور ارسال شد", present(null).title)
    }

    @Test
    fun reasonLabelsMatchTheSharedContract() {
        val contract = listOf("../../../packages/shared/src/transactions.ts", "../../packages/shared/src/transactions.ts")
            .map(::File)
            .first { it.exists() }
            .readText()
        for ((code, label) in MessageResultPresenter.REASON_LABELS) {
            val declaration = Regex("""\b$code:\s*\{\s*labelFa:\s*'([^']*)'""").find(contract)
            assertTrue("$code is missing from the contract", declaration != null)
            assertEquals(code, declaration?.groupValues?.get(1), label)
        }
    }
}
