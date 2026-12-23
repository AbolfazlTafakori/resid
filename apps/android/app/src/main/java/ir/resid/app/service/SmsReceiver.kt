package ir.resid.app.service

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Telephony
import android.telephony.SubscriptionManager
import dagger.hilt.android.AndroidEntryPoint
import ir.resid.app.data.db.AllowedSmsSenderDao
import ir.resid.app.data.db.DeviceConfigDao
import ir.resid.app.data.db.EventLogger
import ir.resid.app.data.db.SeenSmsSenderDao
import ir.resid.app.data.db.SeenSmsSenderEntity
import ir.resid.app.data.sms.SimSlotResolver
import ir.resid.app.data.sms.SmsSenderMatcher
import ir.resid.app.data.sms.describeSmsExtras
import ir.resid.app.sync.WorkScheduler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import javax.inject.Inject

/**
 * Captures incoming SMS via RECEIVE_SMS broadcast only (no READ_SMS permission).
 * Enforces the user's selected sender/conversation allowlist locally before queueing any message.
 */
@AndroidEntryPoint
class SmsReceiver : BroadcastReceiver() {
    @Inject
    lateinit var messageEnqueuer: MessageEnqueuer

    @Inject
    lateinit var deviceConfigDao: DeviceConfigDao

    @Inject
    lateinit var allowedSmsSenderDao: AllowedSmsSenderDao

    @Inject
    lateinit var seenSmsSenderDao: SeenSmsSenderDao

    @Inject
    lateinit var eventLogger: EventLogger

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) {
            return
        }
        val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent)
        if (messages.isNullOrEmpty()) {
            return
        }

        val extras = intent.extras
        // Vendor extras have no fixed type, so only the untyped getter never logs a cast warning.
        @Suppress("DEPRECATION")
        val extra: (String) -> Any? = { key -> extras?.get(key) }
        val simSlot = SimSlotResolver(::slotOfSubscription).resolve(extra)
        val extrasDebug = describeSmsExtras(extras?.keySet().orEmpty(), extra)
        val pendingResult = goAsync()

        scope.launch {
            try {
                val config = deviceConfigDao.get()
                val watchedSlot = config?.watchedSimSlot ?: -1
                val restrictToSelected = config?.restrictSmsToSelected != false

                // Group multipart SMS segments from the same originating address
                val grouped = linkedMapOf<String, MutableList<Pair<Long, String>>>()
                for (sms in messages) {
                    val sender = sms.displayOriginatingAddress?.trim().orEmpty()
                    val bodyPart = sms.displayMessageBody.orEmpty()
                    if (sender.isEmpty() || bodyPart.isEmpty()) continue
                    grouped.getOrPut(sender) { mutableListOf() }
                        .add(sms.timestampMillis to bodyPart)
                }

                if (watchedSlot >= 0 && simSlot >= 0 && simSlot != watchedSlot) {
                    eventLogger.info(
                        "SMS",
                        "پیامک سیم‌کارت غیرانتخابی نادیده گرفته شد",
                        "slot=$simSlot watched=$watchedSlot senders=${grouped.keys.joinToString(",")} extras=[$extrasDebug]",
                    )
                    return@launch
                }

                val allowedPatterns = if (restrictToSelected) {
                    allowedSmsSenderDao.getAllPatternsSync()
                } else {
                    emptyList()
                }

                val nowMs = System.currentTimeMillis()
                var enqueuedAny = false

                for ((sender, parts) in grouped) {
                    val isAllowed = !restrictToSelected || SmsSenderMatcher.matchesAny(sender, allowedPatterns)
                    val existingSeen = seenSmsSenderDao.getBySender(sender)
                    seenSmsSenderDao.upsert(
                        SeenSmsSenderEntity(
                            sender = sender,
                            lastSeenMs = nowMs,
                            blockedCount = if (isAllowed) {
                                existingSeen?.blockedCount ?: 0
                            } else {
                                (existingSeen?.blockedCount ?: 0) + 1
                            },
                        ),
                    )

                    if (!isAllowed) {
                        eventLogger.info(
                            "SMS",
                            "پیامک فرستنده غیرمجاز در دستگاه فیلتر شد",
                            "sender=$sender slot=$simSlot mode=selected_only",
                        )
                        continue
                    }

                    val fullBody = parts.joinToString(separator = "") { it.second }
                    val queued = messageEnqueuer.enqueue(
                        CapturedMessage(
                            source = SOURCE_SMS,
                            sender = sender,
                            body = fullBody,
                            bankTsMs = parts.first().first,
                            simSlot = simSlot,
                        ),
                    )
                    if (!queued) continue
                    enqueuedAny = true
                    eventLogger.info(
                        "SMS",
                        "پیامک در صف همگام‌سازی ثبت شد",
                        "sender=$sender slot=$simSlot watched=$watchedSlot len=${fullBody.length} extras=[$extrasDebug]",
                    )
                }

                if (enqueuedAny) {
                    WorkScheduler.enqueueSync(context.applicationContext)
                }
            } finally {
                pendingResult.finish()
            }
        }
    }

    private fun slotOfSubscription(subscriptionId: Int): Int =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            SubscriptionManager.getSlotIndex(subscriptionId)
        } else {
            -1
        }
}
