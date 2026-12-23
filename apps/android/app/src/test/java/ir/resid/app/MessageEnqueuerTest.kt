package ir.resid.app

import ir.resid.app.data.db.DeviceConfigDao
import ir.resid.app.data.db.DeviceConfigEntity
import ir.resid.app.data.db.PendingMessageDao
import ir.resid.app.data.db.PendingMessageEntity
import ir.resid.app.service.CapturedMessage
import ir.resid.app.service.MessageEnqueuer
import ir.resid.app.service.SOURCE_NOTIFICATION
import ir.resid.app.service.SOURCE_SMS
import ir.resid.app.service.toPendingMessage
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

private class FakePendingMessageDao : PendingMessageDao {
    val rows = mutableListOf<PendingMessageEntity>()

    override suspend fun insertIgnore(message: PendingMessageEntity): Long {
        if (rows.any { it.dedupeHash == message.dedupeHash }) return -1L
        rows.add(message)
        return rows.size.toLong()
    }

    override suspend fun getLastEnqueuedMs(packageName: String, body: String): Long? =
        rows.filter { it.packageName == packageName && it.body == body }.maxOfOrNull { it.createdAtMs }

    override suspend fun getUnsynced(limit: Int) = unused()
    override fun observeRecent(limit: Int): Flow<List<PendingMessageEntity>> = emptyFlow()
    override fun observePendingCount(): Flow<Int> = emptyFlow()
    override suspend fun getPendingCount() = unused()
    override fun observeDeadLetterCount(): Flow<Int> = emptyFlow()
    override suspend fun getDeadLetterCount() = unused()
    override suspend fun retryAllDeadLetters() = unused()
    override fun observeCountSince(sinceMs: Long): Flow<Int> = emptyFlow()
    override fun observeLastCaptureMs(): Flow<Long?> = emptyFlow()
    override suspend fun getLastBankTsIso() = unused()
    override suspend fun markSynced(
        dedupeHash: String,
        matchStatus: String,
        failureReason: String?,
        transactionKind: String?,
    ) = unused()
    override suspend fun recordRejection(dedupeHash: String, error: String) = unused()
    override suspend fun recordTransientFailure(dedupeHash: String, error: String) = unused()
    override fun observeDeviceRejectedCount(): Flow<Int> = emptyFlow()

    private fun unused(): Nothing = error("not used by the enqueuer")
}

private class UnpairedConfigDao : DeviceConfigDao {
    override fun observe(): Flow<DeviceConfigEntity?> = emptyFlow()
    override suspend fun get(): DeviceConfigEntity? = null
    override fun getSync(): DeviceConfigEntity? = null
    override suspend fun upsert(config: DeviceConfigEntity) = Unit
    override suspend fun updateHeartbeat(atMs: Long, ok: Boolean) = Unit
    override suspend fun updateWatchedSimSlot(slot: Int) = Unit
    override suspend fun updateRestrictSmsToSelected(enabled: Boolean) = Unit
    override suspend fun clear() = Unit
}

class MessageEnqueuerTest {
    private val dao = FakePendingMessageDao()
    private val enqueuer = MessageEnqueuer(dao, UnpairedConfigDao())

    private fun notification(postTimeMs: Long, body: String = "Deposit 10,045") =
        CapturedMessage(SOURCE_NOTIFICATION, "key", body, postTimeMs, packageName = "com.bank")

    @Test
    fun dedupeHashIsByteIdenticalToTheServers() {
        val pending = toPendingMessage(
            CapturedMessage(SOURCE_SMS, "BankMellat", "واریز: 10,045 ریال\nمانده: 1,000", 1_796_540_400_000L),
            deviceUuid = "device-1",
        )
        assertEquals("2026-12-06T07:00:00.000Z", pending.bankTsIso)
        // sha256 of "uuid|sender|iso|body", computed with Node as computeInboundDedupeHash does.
        assertEquals("8b1f8dbaff1efc3a151d5dd0efbf3f57881448a51d2f4262e5c8bd39c53abb2b", pending.dedupeHash)
    }

    @Test
    fun repostedNotificationWithNewPostTimeIsQueuedOnce() = runBlocking {
        assertTrue(enqueuer.enqueue(notification(1_000L)))
        assertFalse(enqueuer.enqueue(notification(2_000L)))
        assertTrue(enqueuer.enqueue(notification(3_000L, body = "Deposit 20,000")))
        assertEquals(2, dao.rows.size)
    }

    @Test
    fun identicalSmsBodiesAtDifferentTimesAreBothQueued() = runBlocking {
        assertTrue(enqueuer.enqueue(CapturedMessage(SOURCE_SMS, "Bank", "same", 1_000L)))
        assertTrue(enqueuer.enqueue(CapturedMessage(SOURCE_SMS, "Bank", "same", 2_000L)))
    }
}
