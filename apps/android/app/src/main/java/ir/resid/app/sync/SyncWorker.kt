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
import ir.resid.app.data.net.IngestRequest
import ir.resid.app.data.net.ResidApiService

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

        val batch = pendingMessageDao.getUnsynced(limit = 50)
        if (batch.isEmpty()) {
            return Result.success()
        }

        var shouldRetry = false
        for (item in batch) {
            try {
                val res = apiService.ingest(
                    IngestRequest(
                        source = item.source,
                        sender = item.sender,
                        packageName = item.packageName,
                        body = item.body,
                        bankTs = item.bankTsIso,
                    ),
                )
                if (res.isSuccessful && res.body()?.accepted == true) {
                    pendingMessageDao.markSynced(item.dedupeHash)
                    val status = res.body()?.matchStatus ?: "accepted"
                    eventLogger.info(
                        "SYNC",
                        "پیام با موفقیت به سرور ارسال شد",
                        "source=${item.source} sender=${item.sender} status=$status",
                    )
                } else {
                    val code = res.code()
                    val errText = "HTTP $code"
                    pendingMessageDao.recordFailure(item.dedupeHash, errText)
                    val nextAttempts = item.attempts + 1
                    if (nextAttempts >= MAX_SYNC_ATTEMPTS) {
                        eventLogger.error(
                            "SYNC",
                            "پیام پس از $MAX_SYNC_ATTEMPTS تلاش به صف ناموفق منتقل شد",
                            "sender=${item.sender} error=$errText",
                        )
                    } else {
                        eventLogger.warn(
                            "SYNC",
                            "ارسال پیام ناموفق بود (تلاش $nextAttempts از $MAX_SYNC_ATTEMPTS)",
                            "sender=${item.sender} error=$errText",
                        )
                    }
                    if (code >= 500 || code == 429) {
                        shouldRetry = true
                        break
                    }
                }
            } catch (e: Exception) {
                val errText = e.message ?: "Network error"
                pendingMessageDao.recordFailure(item.dedupeHash, errText)
                val nextAttempts = item.attempts + 1
                if (nextAttempts >= MAX_SYNC_ATTEMPTS) {
                    eventLogger.error(
                        "SYNC",
                        "پیام پس از $MAX_SYNC_ATTEMPTS تلاش به صف ناموفق منتقل شد",
                        "sender=${item.sender} error=$errText",
                    )
                }
                shouldRetry = true
                break
            }
        }

        return if (shouldRetry) Result.retry() else Result.success()
    }
}
