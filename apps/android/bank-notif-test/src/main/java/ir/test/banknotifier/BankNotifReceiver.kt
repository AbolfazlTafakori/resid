package ir.test.banknotifier

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import java.util.concurrent.atomic.AtomicInteger

/**
 * Debug/emulator test helper receiver that posts synthetic bank notifications
 * when triggered via:
 * `adb shell am broadcast -n ir.test.banknotifier/.BankNotifReceiver -a ir.test.banknotifier.NOTIFY --es title "..." --es text "..."`
 *
 * Lives in a completely standalone Gradle module (`:bank-notif-test`) so it is
 * never compiled or bundled into `:app` (neither debug nor release).
 */
class BankNotifReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != ACTION_NOTIFY) return

        val title = intent.getStringExtra(EXTRA_TITLE) ?: "بانک تست"
        val text = intent.getStringExtra(EXTRA_TEXT) ?: return
        val bigText = intent.getStringExtra(EXTRA_BIG_TEXT)

        val manager = context.getSystemService(NotificationManager::class.java) ?: return
        val channel = NotificationChannel(
            CHANNEL_ID,
            "Bank Test Notifications",
            NotificationManager.IMPORTANCE_HIGH,
        )
        manager.createNotificationChannel(channel)

        val builder = Notification.Builder(context, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle(title)
            .setContentText(text)
            .setAutoCancel(true)

        if (!bigText.isNullOrBlank()) {
            builder.setStyle(Notification.BigTextStyle().bigText(bigText))
        }

        manager.notify(NOTIFICATION_ID.incrementAndGet(), builder.build())
    }

    companion object {
        const val ACTION_NOTIFY = "ir.test.banknotifier.NOTIFY"
        const val EXTRA_TITLE = "title"
        const val EXTRA_TEXT = "text"
        const val EXTRA_BIG_TEXT = "bigText"
        private const val CHANNEL_ID = "bank_tx_test"
        private val NOTIFICATION_ID = AtomicInteger(1000)
    }
}
