package ir.resid.app.sync

import android.content.Context
import androidx.hilt.work.HiltWorker
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import dagger.assisted.Assisted
import dagger.assisted.AssistedInject
import ir.resid.app.data.db.DeviceConfigDao
import ir.resid.app.data.db.EventLogger
import ir.resid.app.data.db.MAX_SYNC_ATTEMPTS
import ir.resid.app.data.db.PendingMessageDao
import ir.resid.app.data.db.PendingMessageEntity
import ir.resid.app.data.net.IngestRequest
import ir.resid.app.data.net.IngestResponse
import ir.resid.app.data.net.ResidApiService
import kotlinx.coroutines.CancellationException

@HiltWorker
class SyncWorker @AssistedInject constructor(
    @Assisted appContext: Context,
    @Assisted workerParams: WorkerParameters,
    private val pendingMessageDao: PendingMessageDao,
    private val deviceConfigDao: DeviceConfigDao,
    private val eventLogger: EventLogger,
    private val apiService: ResidApiService,
) : CoroutineWorker(appContext, workerParams) {

    override suspend fun doWork(): Result {
        val config = deviceConfigDao.get()
        if (config == null || !config.isPaired) {
            return Result.success()
        }

        var shouldRetry = false
        for (item in pendingMessageDao.getUnsynced(limit = 50)) {
            val outcome = send(item)
            shouldRetry = shouldRetry || outcome.retryWithBackoff
            if (outcome.stopsBatch) break
        }

        return if (shouldRetry) Result.retry() else Result.success()
    }

    private suspend fun send(item: PendingMessageEntity): SyncOutcome {
        val response = try {
            apiService.ingest(
                IngestRequest(
                    source = item.source,
                    sender = item.sender,
                    packageName = item.packageName,
                    body = item.body,
                    bankTs = item.bankTsIso,
                ),
            )
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            val outcome = SyncOutcomePolicy.forFailure(e)
            recordFailedAttempt(item, outcome, e.javaClass.simpleName)
            return outcome
        }

        val body = response.body()
        val outcome = SyncOutcomePolicy.forResponse(response.code(), body?.accepted == true)
        if (outcome == SyncOutcome.DELIVERED && body != null) {
            recordDelivery(item, body)
        } else {
            recordFailedAttempt(item, outcome, "HTTP ${response.code()}")
        }
        return outcome
    }

    private suspend fun recordDelivery(item: PendingMessageEntity, body: IngestResponse) {
        pendingMessageDao.markSynced(
            dedupeHash = item.dedupeHash,
            matchStatus = body.matchStatus,
            failureReason = body.failureReason,
            transactionKind = body.transactionKind,
        )
        eventLogger.info(
            "SYNC",
            "پیام با موفقیت به سرور ارسال شد",
            "source=${item.source} sender=${item.sender} status=${body.matchStatus} reason=${body.failureReason}",
        )
    }

    private suspend fun recordFailedAttempt(item: PendingMessageEntity, outcome: SyncOutcome, error: String) {
        val detail = "sender=${item.sender} error=$error"
        if (!outcome.consumesAttempt) {
            pendingMessageDao.recordTransientFailure(item.dedupeHash, error)
            val message = if (outcome == SyncOutcome.DEVICE_NOT_ACCEPTED) {
                "سرور این دستگاه را نمی‌پذیرد؛ پیام در صف ماند"
            } else {
                "ارسال فعلاً ممکن نشد؛ پیام در صف ماند"
            }
            eventLogger.warn("SYNC", message, detail)
            return
        }

        pendingMessageDao.recordRejection(item.dedupeHash, error)
        val attempts = item.attempts + 1
        if (attempts >= MAX_SYNC_ATTEMPTS) {
            eventLogger.error("SYNC", "پیام پس از $MAX_SYNC_ATTEMPTS بار رد شدن به صف ناموفق منتقل شد", detail)
        } else {
            eventLogger.warn("SYNC", "سرور پیام را نپذیرفت (تلاش $attempts از $MAX_SYNC_ATTEMPTS)", detail)
        }
    }
}
