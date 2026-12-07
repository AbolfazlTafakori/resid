package ir.resid.app.service

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import dagger.hilt.android.AndroidEntryPoint
import ir.resid.app.data.db.DeviceConfigDao
import ir.resid.app.data.db.EventLogger
import ir.resid.app.sync.WorkScheduler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import javax.inject.Inject

@AndroidEntryPoint
class BootReceiver : BroadcastReceiver() {
    @Inject
    lateinit var deviceConfigDao: DeviceConfigDao

    @Inject
    lateinit var eventLogger: EventLogger

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action
        if (
            action != Intent.ACTION_BOOT_COMPLETED &&
            action != Intent.ACTION_MY_PACKAGE_REPLACED
        ) {
            return
        }

        val pending = goAsync()
        scope.launch {
            try {
                val cfg = deviceConfigDao.get()
                if (cfg != null && cfg.isPaired) {
                    val appCtx = context.applicationContext
                    runCatching { RelayForegroundService.start(appCtx) }
                        .onFailure { err ->
                            eventLogger.warn(
                                "BOOT",
                                "خطا در راه‌اندازی مستقیم سرویس پس از بوت؛ از طریق WorkManager پیگیری می‌شود",
                                err.message,
                            )
                            WorkScheduler.enqueueServiceRestart(appCtx)
                        }
                    WorkScheduler.ensurePeriodicSafetyNet(appCtx)
                    WorkScheduler.enqueueSync(appCtx)
                    WorkScheduler.enqueueHeartbeat(appCtx)
                    eventLogger.info("BOOT", "رویداد سیستم پردازش و سرویس بازیابی شد", "action=$action")
                }
            } finally {
                pending.finish()
            }
        }
    }
}
