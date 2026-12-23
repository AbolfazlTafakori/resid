package ir.resid.app.sync

import java.io.IOException

/** What one upload attempt means for the queued message and for the rest of the batch. */
enum class SyncOutcome(
    val consumesAttempt: Boolean,
    val stopsBatch: Boolean,
    val retryWithBackoff: Boolean,
) {
    DELIVERED(consumesAttempt = false, stopsBatch = false, retryWithBackoff = false),
    REJECTED(consumesAttempt = true, stopsBatch = false, retryWithBackoff = false),
    SERVER_ERROR(consumesAttempt = false, stopsBatch = false, retryWithBackoff = true),
    UNREACHABLE(consumesAttempt = false, stopsBatch = true, retryWithBackoff = true),
    DEVICE_NOT_ACCEPTED(consumesAttempt = false, stopsBatch = true, retryWithBackoff = true),
}

/**
 * A queued message may be a customer's payment, so only a verdict about the message itself
 * uses up attempts. Everything else is retried for as long as it takes.
 */
object SyncOutcomePolicy {
    private val PERMANENT_REJECTION_STATUSES = setOf(400, 413, 422)

    fun forResponse(status: Int, accepted: Boolean): SyncOutcome = when {
        status in 200..299 && accepted -> SyncOutcome.DELIVERED
        status in PERMANENT_REJECTION_STATUSES -> SyncOutcome.REJECTED
        status == 401 || status == 403 -> SyncOutcome.DEVICE_NOT_ACCEPTED
        status == 429 -> SyncOutcome.UNREACHABLE
        else -> SyncOutcome.SERVER_ERROR
    }

    fun forFailure(error: Throwable): SyncOutcome =
        if (error is IOException) SyncOutcome.UNREACHABLE else SyncOutcome.SERVER_ERROR
}
