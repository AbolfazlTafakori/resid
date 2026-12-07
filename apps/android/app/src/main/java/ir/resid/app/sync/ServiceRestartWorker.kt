package ir.resid.app.sync

import android.content.Context
import androidx.hilt.work.HiltWorker
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import dagger.assisted.Assisted
import dagger.assisted.AssistedInject
import ir.resid.app.data.db.DeviceConfigDao
import ir.resid.app.data.db.EventLogger
import ir.resid.app.service.RelayForegroundService

@HiltWorker
class ServiceRestartWorker @AssistedInject constructor(
    @Assisted appContext: Context,
    @Assisted workerParams: WorkerParameters,
    private val deviceConfigDao: DeviceConfigDao,
    private val eventLogger: EventLogger,
) : CoroutineWorker(appContext, workerParams) {

    override suspend fun doWork(): Result {
        val cfg = deviceConfigDao.get()
        if (cfg == null || !cfg.isPaired) {
            return Result.success()
        }
        return runCatching {
            RelayForegroundService.start(applicationContext)
            eventLogger.info("SERVICE", "سرویس رله توسط نگهبان WorkManager راه‌اندازی شد")
            Result.success()
        }.getOrElse { err ->
            eventLogger.warn(
                "SERVICE",
                "تلاش نگهبان برای راه‌اندازی مجدد سرویس با خطا مواجه شد",
                err.message,
            )
            Result.retry()
        }
    }
}
