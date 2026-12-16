package ir.resid.app.service

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import dagger.hilt.android.AndroidEntryPoint
import ir.resid.app.data.db.AllowedSmsSenderDao
import ir.resid.app.data.db.DeviceConfigDao
import ir.resid.app.data.db.EventLogger
import ir.resid.app.data.db.PendingMessageDao
import ir.resid.app.data.db.PendingMessageEntity
import ir.resid.app.data.db.SeenSmsSenderDao
import ir.resid.app.data.db.SeenSmsSenderEntity
import ir.resid.app.data.net.CryptoUtils
import ir.resid.app.data.sms.SmsSenderMatcher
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
    lateinit var pendingMessageDao: PendingMessageDao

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

        val (simSlot, extrasDebug) = extractSimSlotAndDebugExtras(intent)
        val pendingResult = goAsync()

        scope.launch {
            try {
                val config = deviceConfigDao.get()
                val deviceUuid = config?.deviceUuid ?: "unpaired"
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
                    val bankTsMs = parts.first().first
                    val bankTsIso = CryptoUtils.formatUtcIsoMillis(bankTsMs)
                    val dedupeHash = CryptoUtils.computeDedupeHash(
                        deviceUuid = deviceUuid,
                        sender = sender,
                        bankTsIso = bankTsIso,
                        body = fullBody,
                    )

                    pendingMessageDao.insertIgnore(
                        PendingMessageEntity(
                            dedupeHash = dedupeHash,
                            source = "sms",
                            sender = sender,
                            packageName = null,
                            body = fullBody,
                            bankTsIso = bankTsIso,
                            simSlot = simSlot,
                        ),
                    )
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

    private fun extractSimSlotAndDebugExtras(intent: Intent): Pair<Int, String> {
        val extras = intent.extras
        val simRelated = mutableListOf<String>()
        if (extras != null) {
            for (key in extras.keySet()) {
                if (key == "pdus" || key == "format") continue
                val intVal = extras.getInt(key, Int.MIN_VALUE).takeIf { it != Int.MIN_VALUE }
                val value = intVal ?: extras.getString(key) ?: "<bundle>"
                simRelated.add("$key=$value")
            }
        }
        val slotKeys = listOf(
            "slot",
            "simSlot",
            "android.telephony.extra.SLOT_INDEX",
            "slotIdx",
            "phone",
            "sim_id",
            "com.android.phone.extra.slot",
            "subscription",
            "android.telephony.extra.SUBSCRIPTION_INDEX",
            "subId",
        )
        var resolved = -1
        for (key in slotKeys) {
            val value = intent.getIntExtra(key, -1)
            if (value >= 0) {
                resolved = value
                break
            }
        }
        return resolved to simRelated.joinToString(";").take(300)
    }
}
