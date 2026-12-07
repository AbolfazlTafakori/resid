package ir.resid.app.sync

import android.app.AlarmManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.BatteryManager
import android.os.Build
import android.os.PowerManager
import android.telephony.TelephonyManager
import androidx.core.app.NotificationManagerCompat
import androidx.hilt.work.HiltWorker
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import dagger.assisted.Assisted
import dagger.assisted.AssistedInject
import ir.resid.app.BuildConfig
import ir.resid.app.data.db.AllowedPackageDao
import ir.resid.app.data.db.AllowedPackageEntity
import ir.resid.app.data.db.DeviceConfigDao
import ir.resid.app.data.db.EventLogDao
import ir.resid.app.data.db.EventLogger
import ir.resid.app.data.db.PendingMessageDao
import ir.resid.app.data.net.CryptoUtils
import ir.resid.app.data.net.HeartbeatEventEntry
import ir.resid.app.data.net.HeartbeatRequest
import ir.resid.app.data.net.ResidApiService

@HiltWorker
class HeartbeatWorker @AssistedInject constructor(
    @Assisted appContext: Context,
    @Assisted workerParams: WorkerParameters,
    private val deviceConfigDao: DeviceConfigDao,
    private val allowedPackageDao: AllowedPackageDao,
    private val pendingMessageDao: PendingMessageDao,
    private val eventLogDao: EventLogDao,
    private val eventLogger: EventLogger,
    private val apiService: ResidApiService,
) : CoroutineWorker(appContext, workerParams) {

    override suspend fun doWork(): Result {
        val config = deviceConfigDao.get()
        if (config == null || !config.isPaired) {
            return Result.success()
        }

        val batteryPct = readBatteryLevel(applicationContext)
        val networkType = readNetworkType(applicationContext)
        val notifAccess = NotificationManagerCompat
            .getEnabledListenerPackages(applicationContext)
            .contains(applicationContext.packageName)
        if (!notifAccess) {
            eventLogger.warn("LISTENER", "در زمان ارسال ضربان: دسترسی شنونده اعلان غیرفعال بود")
        }

        val pm = applicationContext.getSystemService(Context.POWER_SERVICE) as? PowerManager
        val ignoringBattery = pm?.isIgnoringBatteryOptimizations(applicationContext.packageName) ?: true
        val batteryOptimized = !ignoringBattery

        val exactAlarm = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val am = applicationContext.getSystemService(Context.ALARM_SERVICE) as? AlarmManager
            am?.canScheduleExactAlarms() == true
        } else {
            true
        }

        val simCount = readSimCount(applicationContext)
        val queueDepth = pendingMessageDao.getPendingCount()
        val lastSmsAt = pendingMessageDao.getLastBankTsIso()
        val recentEvents = eventLogDao.getAllDesc(20).map { ev ->
            HeartbeatEventEntry(
                ts = CryptoUtils.formatUtcIsoMillis(ev.tsMs),
                level = ev.level,
                category = ev.category,
                message = ev.message,
                detail = ev.detail,
            )
        }

        return try {
            val res = apiService.heartbeat(
                HeartbeatRequest(
                    battery = batteryPct,
                    network = networkType,
                    notifAccess = notifAccess,
                    appVersion = BuildConfig.VERSION_NAME,
                    versionCode = BuildConfig.VERSION_CODE,
                    versionName = BuildConfig.VERSION_NAME,
                    model = Build.MODEL,
                    androidVersion = Build.VERSION.RELEASE,
                    manufacturer = Build.MANUFACTURER,
                    batteryOptimized = batteryOptimized,
                    exactAlarm = exactAlarm,
                    simCount = simCount,
                    queueDepth = queueDepth,
                    lastSmsAt = lastSmsAt,
                    devOverride = if (config.devOverrideEnabled) true else false,
                    devOverrideCode = if (config.devOverrideEnabled) config.devOverrideCode?.trim() else null,
                    recentEvents = recentEvents,
                ),
            )
            val now = System.currentTimeMillis()
            if (res.isSuccessful) {
                val body = res.body()
                deviceConfigDao.updateHeartbeat(now, true)
                if (body != null && body.allowedPackages.isNotEmpty()) {
                    allowedPackageDao.deleteAll()
                    allowedPackageDao.insertAll(
                        body.allowedPackages.map { AllowedPackageEntity(it) },
                    )
                }
                Result.success()
            } else {
                deviceConfigDao.updateHeartbeat(now, false)
                eventLogger.warn("HEARTBEAT", "ارسال ضربان قلب رد شد", "HTTP ${res.code()}")
                if (res.code() >= 500) Result.retry() else Result.failure()
            }
        } catch (e: Exception) {
            deviceConfigDao.updateHeartbeat(System.currentTimeMillis(), false)
            eventLogger.warn("HEARTBEAT", "خطا در ارسال ضربان قلب", e.message)
            Result.retry()
        }
    }

    private fun readBatteryLevel(context: Context): Int {
        val intent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val level = intent?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = intent?.getIntExtra(BatteryManager.EXTRA_SCALE, -1) ?: -1
        if (level < 0 || scale <= 0) return 100
        return ((level * 100f) / scale).toInt().coerceIn(0, 100)
    }

    private fun readSimCount(context: Context): Int {
        val tm = context.getSystemService(Context.TELEPHONY_SERVICE) as? TelephonyManager ?: return 1
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            tm.activeModemCount.coerceAtLeast(1)
        } else {
            @Suppress("DEPRECATION")
            tm.phoneCount.coerceAtLeast(1)
        }
    }

    private fun readNetworkType(context: Context): String {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            ?: return "unknown"
        val network = cm.activeNetwork ?: return "offline"
        val caps = cm.getNetworkCapabilities(network) ?: return "offline"
        return when {
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "wifi"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "cellular"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "ethernet"
            else -> "other"
        }
    }
}
