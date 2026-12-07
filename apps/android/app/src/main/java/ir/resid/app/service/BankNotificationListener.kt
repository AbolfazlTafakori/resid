package ir.resid.app.service

import android.app.Notification
import android.os.Build
import android.os.Bundle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import dagger.hilt.android.AndroidEntryPoint
import ir.resid.app.data.db.AllowedPackageDao
import ir.resid.app.data.db.DeviceConfigDao
import ir.resid.app.data.db.EventLogger
import ir.resid.app.data.db.PendingMessageDao
import ir.resid.app.data.db.PendingMessageEntity
import ir.resid.app.data.net.CryptoUtils
import ir.resid.app.sync.WorkScheduler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import javax.inject.Inject

/**
 * Captures bank-app push notifications filtered strictly by server-configured allowed package list.
 * Reads EXTRA_BIG_TEXT, then EXTRA_TEXT, then EXTRA_MESSAGES fallback, skips ongoing and group-summary
 * notifications, and forwards raw text only (never parses amounts locally).
 */
@AndroidEntryPoint
class BankNotificationListener : NotificationListenerService() {
    @Inject
    lateinit var allowedPackageDao: AllowedPackageDao

    @Inject
    lateinit var pendingMessageDao: PendingMessageDao

    @Inject
    lateinit var deviceConfigDao: DeviceConfigDao

    @Inject
    lateinit var eventLogger: EventLogger

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onListenerConnected() {
        super.onListenerConnected()
        scope.launch {
            eventLogger.info("LISTENER", "شنونده اعلان‌های بانکی به سیستم متصل شد")
        }
    }

    override fun onListenerDisconnected() {
        super.onListenerDisconnected()
        scope.launch {
            eventLogger.warn("LISTENER", "اتصال شنونده اعلان‌های بانکی قطع شد")
        }
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null) return

        val notification = sbn.notification ?: return
        val flags = notification.flags
        if ((flags and Notification.FLAG_ONGOING_EVENT) != 0) return
        if ((flags and Notification.FLAG_GROUP_SUMMARY) != 0) return

        val pkg = sbn.packageName?.trim().orEmpty()
        if (pkg.isEmpty() || pkg == applicationContext.packageName) return

        val extras = notification.extras ?: return
        val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim()
        val normalText = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim()
        val messagesText = extractMessagingStyleText(extras)
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim()

        val mainContent = when {
            !bigText.isNullOrEmpty() -> bigText
            !normalText.isNullOrEmpty() -> normalText
            !messagesText.isNullOrEmpty() -> messagesText
            else -> null
        } ?: return

        val fullBody = if (!title.isNullOrEmpty() && !mainContent.contains(title)) {
            "$title\n$mainContent"
        } else {
            mainContent
        }

        val notifKey = sbn.key ?: pkg
        val postTimeMs = sbn.postTime

        scope.launch {
            val allowed = allowedPackageDao.getAllSync()
            if (allowed.isEmpty() || !allowed.contains(pkg)) {
                return@launch
            }

            val config = deviceConfigDao.get()
            val deviceUuid = config?.deviceUuid ?: "unpaired"
            val bankTsIso = CryptoUtils.formatUtcIsoMillis(postTimeMs)
            val sender = notifKey
            val dedupeHash = CryptoUtils.computeDedupeHash(
                deviceUuid = deviceUuid,
                sender = sender,
                bankTsIso = bankTsIso,
                body = fullBody,
            )

            pendingMessageDao.insertIgnore(
                PendingMessageEntity(
                    dedupeHash = dedupeHash,
                    source = "notification",
                    sender = sender,
                    packageName = pkg,
                    body = fullBody,
                    bankTsIso = bankTsIso,
                ),
            )
            eventLogger.info(
                "LISTENER",
                "اعلان بانکی در صف همگام‌سازی ثبت شد",
                "package=$pkg len=${fullBody.length}",
            )

            WorkScheduler.enqueueSync(applicationContext)
        }
    }

    private fun extractMessagingStyleText(extras: Bundle): String? {
        @Suppress("DEPRECATION")
        val rawMessages = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            extras.getParcelableArray(Notification.EXTRA_MESSAGES, Bundle::class.java)
        } else {
            extras.getParcelableArray(Notification.EXTRA_MESSAGES)
        } ?: return null

        val lines = rawMessages.mapNotNull { item ->
            (item as? Bundle)?.getCharSequence("text")?.toString()?.trim()?.takeIf { it.isNotEmpty() }
        }
        return lines.takeIf { it.isNotEmpty() }?.joinToString("\n")
    }

    override fun onDestroy() {
        scope.cancel()
        super.onDestroy()
    }
}
