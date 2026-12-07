package ir.resid.app.sync

import android.content.Context
import android.content.Intent
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import androidx.hilt.work.HiltWorker
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import dagger.assisted.Assisted
import dagger.assisted.AssistedInject
import ir.resid.app.data.db.DeviceConfigDao
import ir.resid.app.data.db.EventLogger
import ir.resid.app.service.AlertNotifier

@HiltWorker
class NotificationWatchWorker @AssistedInject constructor(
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
        val enabled = NotificationManagerCompat
            .getEnabledListenerPackages(applicationContext)
            .contains(applicationContext.packageName)

        if (!enabled) {
            eventLogger.warn(
                "LISTENER",
                "پایش دوره‌ای: دسترسی شنونده اعلان غیرفعال تشخیص داده شد",
            )
            AlertNotifier.notify(
                context = applicationContext,
                notificationId = 1002,
                title = "نیاز به فعال‌سازی دسترسی اعلان رسید",
                body = "دسترسی خواندن اعلان‌های بانکی غیرفعال شده است. برای دریافت اعلان اپلیکیشن‌های بانکی لمس کنید.",
                intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS),
            )
        } else {
            eventLogger.info("LISTENER", "پایش دوره‌ای ۶ ساعته: دسترسی اعلان برقرار است")
        }
        return Result.success()
    }
}
