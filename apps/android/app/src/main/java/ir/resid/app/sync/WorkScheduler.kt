package ir.resid.app.sync

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import java.util.concurrent.TimeUnit

object WorkScheduler {
    private const val SYNC_WORK_NAME = "resid_sync_work"
    private const val HEARTBEAT_WORK_NAME = "resid_heartbeat_work"
    private const val SERVICE_RESTART_WORK_NAME = "resid_service_restart"
    private const val PERIODIC_HEARTBEAT_NAME = "resid_periodic_heartbeat"
    private const val PERIODIC_SYNC_WATCHDOG_NAME = "resid_periodic_sync_watchdog"
    private const val PERIODIC_NOTIF_WATCH_NAME = "resid_periodic_notif_watch"
    private const val PERIODIC_UPDATE_CHECK_NAME = "resid_periodic_update_check"

    private val networkConstraints = Constraints.Builder()
        .setRequiredNetworkType(NetworkType.CONNECTED)
        .build()

    fun enqueueSync(context: Context) {
        val request = OneTimeWorkRequestBuilder<SyncWorker>()
            .setConstraints(networkConstraints)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.SECONDS)
            .build()

        WorkManager.getInstance(context).enqueueUniqueWork(
            SYNC_WORK_NAME,
            ExistingWorkPolicy.APPEND_OR_REPLACE,
            request,
        )
    }

    fun enqueueHeartbeat(context: Context) {
        val request = OneTimeWorkRequestBuilder<HeartbeatWorker>()
            .setConstraints(networkConstraints)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.SECONDS)
            .build()

        WorkManager.getInstance(context).enqueueUniqueWork(
            HEARTBEAT_WORK_NAME,
            ExistingWorkPolicy.REPLACE,
            request,
        )
    }

    fun enqueueServiceRestart(context: Context) {
        val request = OneTimeWorkRequestBuilder<ServiceRestartWorker>()
            .setInitialDelay(5, TimeUnit.SECONDS)
            .build()

        WorkManager.getInstance(context).enqueueUniqueWork(
            SERVICE_RESTART_WORK_NAME,
            ExistingWorkPolicy.REPLACE,
            request,
        )
    }

    fun ensurePeriodicSafetyNet(context: Context) {
        val wm = WorkManager.getInstance(context)

        val periodicHeartbeat = PeriodicWorkRequestBuilder<HeartbeatWorker>(15, TimeUnit.MINUTES)
            .setConstraints(networkConstraints)
            .build()
        wm.enqueueUniquePeriodicWork(
            PERIODIC_HEARTBEAT_NAME,
            ExistingPeriodicWorkPolicy.KEEP,
            periodicHeartbeat,
        )

        val periodicSyncWatchdog = PeriodicWorkRequestBuilder<SyncWorker>(15, TimeUnit.MINUTES)
            .setConstraints(networkConstraints)
            .build()
        wm.enqueueUniquePeriodicWork(
            PERIODIC_SYNC_WATCHDOG_NAME,
            ExistingPeriodicWorkPolicy.KEEP,
            periodicSyncWatchdog,
        )

        val periodicNotifWatch = PeriodicWorkRequestBuilder<NotificationWatchWorker>(6, TimeUnit.HOURS)
            .build()
        wm.enqueueUniquePeriodicWork(
            PERIODIC_NOTIF_WATCH_NAME,
            ExistingPeriodicWorkPolicy.KEEP,
            periodicNotifWatch,
        )

        val periodicUpdateCheck = PeriodicWorkRequestBuilder<UpdateCheckWorker>(24, TimeUnit.HOURS)
            .setConstraints(networkConstraints)
            .build()
        wm.enqueueUniquePeriodicWork(
            PERIODIC_UPDATE_CHECK_NAME,
            ExistingPeriodicWorkPolicy.KEEP,
            periodicUpdateCheck,
        )
    }
}
