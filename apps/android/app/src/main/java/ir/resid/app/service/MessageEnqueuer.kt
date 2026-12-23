package ir.resid.app.service

import ir.resid.app.data.db.DeviceConfigDao
import ir.resid.app.data.db.PendingMessageDao
import ir.resid.app.data.db.PendingMessageEntity
import ir.resid.app.data.net.CryptoUtils
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import javax.inject.Inject
import javax.inject.Singleton

const val SOURCE_SMS = "sms"
const val SOURCE_NOTIFICATION = "notification"

data class CapturedMessage(
    val source: String,
    val sender: String,
    val body: String,
    val bankTsMs: Long,
    val packageName: String? = null,
    val simSlot: Int = -1,
)

fun toPendingMessage(captured: CapturedMessage, deviceUuid: String): PendingMessageEntity {
    val bankTsIso = CryptoUtils.formatUtcIsoMillis(captured.bankTsMs)
    return PendingMessageEntity(
        dedupeHash = CryptoUtils.computeDedupeHash(
            deviceUuid = deviceUuid,
            sender = captured.sender,
            bankTsIso = bankTsIso,
            body = captured.body,
        ),
        source = captured.source,
        sender = captured.sender,
        packageName = captured.packageName,
        body = captured.body,
        bankTsIso = bankTsIso,
        simSlot = captured.simSlot,
    )
}

/** The single way a captured bank message enters the upload queue. */
@Singleton
class MessageEnqueuer @Inject constructor(
    private val pendingMessageDao: PendingMessageDao,
    private val deviceConfigDao: DeviceConfigDao,
) {
    // Two callbacks for one re-posted notification must not both pass the repost check.
    private val mutex = Mutex()

    /** Returns false when the message was already queued. */
    suspend fun enqueue(captured: CapturedMessage): Boolean = mutex.withLock {
        if (isNotificationRepost(captured)) return@withLock false
        val deviceUuid = deviceConfigDao.get()?.deviceUuid ?: "unpaired"
        pendingMessageDao.insertIgnore(toPendingMessage(captured, deviceUuid)) != -1L
    }

    private suspend fun isNotificationRepost(captured: CapturedMessage): Boolean {
        val packageName = captured.packageName
        if (captured.source != SOURCE_NOTIFICATION || packageName == null) return false
        val lastEnqueuedMs = pendingMessageDao.getLastEnqueuedMs(packageName, captured.body)
        return NotificationRepostRule.isRepost(lastEnqueuedMs, System.currentTimeMillis())
    }
}
