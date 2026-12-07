package ir.resid.app.sync

import android.content.Context
import android.content.Intent
import androidx.hilt.work.HiltWorker
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import dagger.assisted.Assisted
import dagger.assisted.AssistedInject
import ir.resid.app.MainActivity
import ir.resid.app.data.db.DeviceConfigDao
import ir.resid.app.service.AlertNotifier
import ir.resid.app.update.AppUpdateManager
import ir.resid.app.update.UpdateDecision

@HiltWorker
class UpdateCheckWorker @AssistedInject constructor(
    @Assisted appContext: Context,
    @Assisted workerParams: WorkerParameters,
    private val deviceConfigDao: DeviceConfigDao,
    private val appUpdateManager: AppUpdateManager,
) : CoroutineWorker(appContext, workerParams) {

    override suspend fun doWork(): Result {
        val cfg = deviceConfigDao.get()
        if (cfg == null || !cfg.isPaired) {
            return Result.success()
        }
        when (val decision = appUpdateManager.checkForUpdates()) {
            is UpdateDecision.UpdateAvailable -> {
                val urgency = if (decision.blocking) "اجباری" else "جدید"
                AlertNotifier.notify(
                    context = applicationContext,
                    notificationId = 1003,
                    title = "بروزرسانی $urgency رسید (${decision.latest.versionName})",
                    body = "نسخه جدید رله پرداخت رسید آماده دریافت است. برای نصب لمس کنید.",
                    intent = Intent(applicationContext, MainActivity::class.java),
                )
            }
            UpdateDecision.UpToDate -> Unit
        }
        return Result.success()
    }
}
