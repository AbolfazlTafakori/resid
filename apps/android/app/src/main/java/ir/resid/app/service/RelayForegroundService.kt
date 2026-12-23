package ir.resid.app.service

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import dagger.hilt.android.AndroidEntryPoint
import ir.resid.app.MainActivity
import ir.resid.app.R
import ir.resid.app.data.db.EventLogger
import ir.resid.app.data.db.PendingMessageDao
import ir.resid.app.sync.WorkScheduler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import javax.inject.Inject

@AndroidEntryPoint
class RelayForegroundService : Service() {
    @Inject
    lateinit var eventLogger: EventLogger

    @Inject
    lateinit var pendingMessageDao: PendingMessageDao

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private var tickerJob: Job? = null

    override fun onCreate() {
        super.onCreate()
        ensureChannel()
        val notification = buildNotification()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC,
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
        WorkScheduler.ensurePeriodicSafetyNet(applicationContext)
        scope.launch {
            eventLogger.info("SERVICE", "سرویس رله پیش‌زمینه راه‌اندازی شد")
        }
        startHeartbeatTicker()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        scope.launch { nudgeSync() }
        if (tickerJob?.isActive != true) {
            startHeartbeatTicker()
        }
        return START_STICKY
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        WorkScheduler.enqueueServiceRestart(applicationContext)
        scope.launch {
            eventLogger.warn(
                "SERVICE",
                "برنامه از لیست اخیر بسته شد؛ زمان‌بندی راه‌اندازی مجدد ثبت شد",
            )
        }
        super.onTaskRemoved(rootIntent)
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        tickerJob?.cancel()
        scope.cancel()
        super.onDestroy()
    }

    private fun startHeartbeatTicker() {
        tickerJob?.cancel()
        tickerJob = scope.launch {
            while (isActive) {
                WorkScheduler.enqueueHeartbeat(applicationContext)
                nudgeSync()
                delay(90_000L)
            }
        }
    }

    private suspend fun nudgeSync() {
        WorkScheduler.nudgeSync(applicationContext, pendingMessageDao.getPendingCount())
    }

    private fun ensureChannel() {
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channel = NotificationChannel(
            CHANNEL_ID,
            getString(R.string.foreground_channel_name),
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            setShowBadge(false)
            setSound(null, null)
            enableVibration(false)
        }
        manager.createNotificationChannel(channel)
    }

    private fun buildNotification(): Notification {
        val openIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_resid)
            .setColor(0xFF059669.toInt())
            .setContentTitle(getString(R.string.foreground_notification_title))
            .setContentText(getString(R.string.foreground_notification_body))
            .setOngoing(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setContentIntent(openIntent)
            .build()
    }

    companion object {
        private const val CHANNEL_ID = "resid_relay_channel"
        private const val NOTIFICATION_ID = 1001

        fun start(context: Context) {
            val intent = Intent(context, RelayForegroundService::class.java)
            context.startForegroundService(intent)
        }
    }
}
