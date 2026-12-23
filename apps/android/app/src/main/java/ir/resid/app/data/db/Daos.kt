package ir.resid.app.data.db

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import kotlinx.coroutines.flow.Flow
import javax.inject.Inject
import javax.inject.Singleton

const val MAX_SYNC_ATTEMPTS = 10
const val EVENT_LOG_RING_CAPACITY = 500

@Dao
interface PendingMessageDao {
    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun insertIgnore(message: PendingMessageEntity): Long

    @Query("SELECT * FROM pending_messages WHERE synced = 0 AND attempts < $MAX_SYNC_ATTEMPTS ORDER BY created_at_ms ASC LIMIT :limit")
    suspend fun getUnsynced(limit: Int = 50): List<PendingMessageEntity>

    @Query("SELECT * FROM pending_messages ORDER BY created_at_ms DESC LIMIT :limit")
    fun observeRecent(limit: Int = 20): Flow<List<PendingMessageEntity>>

    @Query("SELECT COUNT(*) FROM pending_messages WHERE synced = 0 AND attempts < $MAX_SYNC_ATTEMPTS")
    fun observePendingCount(): Flow<Int>

    @Query("SELECT COUNT(*) FROM pending_messages WHERE synced = 0 AND attempts < $MAX_SYNC_ATTEMPTS")
    suspend fun getPendingCount(): Int

    @Query("SELECT COUNT(*) FROM pending_messages WHERE synced = 0 AND attempts >= $MAX_SYNC_ATTEMPTS")
    fun observeDeadLetterCount(): Flow<Int>

    @Query("SELECT COUNT(*) FROM pending_messages WHERE synced = 0 AND attempts >= $MAX_SYNC_ATTEMPTS")
    suspend fun getDeadLetterCount(): Int

    @Query("UPDATE pending_messages SET attempts = 0, last_error = NULL WHERE synced = 0 AND attempts >= $MAX_SYNC_ATTEMPTS")
    suspend fun retryAllDeadLetters(): Int

    @Query("SELECT COUNT(*) FROM pending_messages WHERE created_at_ms >= :sinceMs")
    fun observeCountSince(sinceMs: Long): Flow<Int>

    @Query("SELECT MAX(created_at_ms) FROM pending_messages")
    fun observeLastCaptureMs(): Flow<Long?>

    @Query("SELECT MAX(bank_ts_iso) FROM pending_messages")
    suspend fun getLastBankTsIso(): String?

    @Query(
        "UPDATE pending_messages SET synced = 1, last_error = NULL, match_status = :matchStatus, " +
            "failure_reason = :failureReason, transaction_kind = :transactionKind WHERE dedupe_hash = :dedupeHash",
    )
    suspend fun markSynced(
        dedupeHash: String,
        matchStatus: String,
        failureReason: String?,
        transactionKind: String?,
    )

    @Query("UPDATE pending_messages SET attempts = attempts + 1, last_error = :error WHERE dedupe_hash = :dedupeHash")
    suspend fun recordRejection(dedupeHash: String, error: String)

    @Query("UPDATE pending_messages SET last_error = :error WHERE dedupe_hash = :dedupeHash")
    suspend fun recordTransientFailure(dedupeHash: String, error: String)

    @Query("SELECT COUNT(*) FROM pending_messages WHERE synced = 0 AND last_error IN ('HTTP 401', 'HTTP 403')")
    fun observeDeviceRejectedCount(): Flow<Int>

    @Query("SELECT MAX(created_at_ms) FROM pending_messages WHERE package_name = :packageName AND body = :body")
    suspend fun getLastEnqueuedMs(packageName: String, body: String): Long?
}

@Dao
interface DeviceConfigDao {
    @Query("SELECT * FROM device_config WHERE id = 1 LIMIT 1")
    fun observe(): Flow<DeviceConfigEntity?>

    @Query("SELECT * FROM device_config WHERE id = 1 LIMIT 1")
    suspend fun get(): DeviceConfigEntity?

    @Query("SELECT * FROM device_config WHERE id = 1 LIMIT 1")
    fun getSync(): DeviceConfigEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(config: DeviceConfigEntity)

    @Query("UPDATE device_config SET last_heartbeat_at_ms = :atMs, last_heartbeat_ok = :ok WHERE id = 1")
    suspend fun updateHeartbeat(atMs: Long, ok: Boolean)

    @Query("UPDATE device_config SET watched_sim_slot = :slot WHERE id = 1")
    suspend fun updateWatchedSimSlot(slot: Int)

    @Query("UPDATE device_config SET restrict_sms_to_selected = :enabled WHERE id = 1")
    suspend fun updateRestrictSmsToSelected(enabled: Boolean)

    @Query("DELETE FROM device_config")
    suspend fun clear()
}

@Dao
interface AllowedPackageDao {
    @Query("SELECT package_name FROM allowed_packages")
    suspend fun getAllSync(): List<String>

    @Query("SELECT package_name FROM allowed_packages")
    fun observeAll(): Flow<List<String>>

    @Query("DELETE FROM allowed_packages")
    suspend fun deleteAll()

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertAll(items: List<AllowedPackageEntity>)
}

@Dao
interface AllowedSmsSenderDao {
    @Query("SELECT * FROM allowed_sms_senders ORDER BY added_at_ms DESC")
    fun observeAll(): Flow<List<AllowedSmsSenderEntity>>

    @Query("SELECT sender_pattern FROM allowed_sms_senders")
    suspend fun getAllPatternsSync(): List<String>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(item: AllowedSmsSenderEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(items: List<AllowedSmsSenderEntity>)

    @Query("DELETE FROM allowed_sms_senders WHERE normalized_key = :normalizedKey")
    suspend fun deleteByKey(normalizedKey: String)

    @Query("DELETE FROM allowed_sms_senders")
    suspend fun clearAll()
}

@Dao
interface SeenSmsSenderDao {
    @Query("SELECT * FROM seen_sms_senders ORDER BY last_seen_ms DESC LIMIT 30")
    fun observeRecent(): Flow<List<SeenSmsSenderEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(item: SeenSmsSenderEntity)

    @Query("SELECT * FROM seen_sms_senders WHERE sender = :sender LIMIT 1")
    suspend fun getBySender(sender: String): SeenSmsSenderEntity?

    @Query("DELETE FROM seen_sms_senders")
    suspend fun clearAll()
}

@Dao
interface EventLogDao {
    @Insert
    suspend fun insert(entry: EventLogEntity)

    @Query("DELETE FROM event_logs WHERE id NOT IN (SELECT id FROM event_logs ORDER BY ts_ms DESC, id DESC LIMIT :keepCount)")
    suspend fun pruneToLatest(keepCount: Int = EVENT_LOG_RING_CAPACITY)

    @Query("SELECT * FROM event_logs ORDER BY ts_ms DESC, id DESC LIMIT :limit")
    fun observeRecent(limit: Int = EVENT_LOG_RING_CAPACITY): Flow<List<EventLogEntity>>

    @Query("SELECT * FROM event_logs ORDER BY ts_ms DESC, id DESC LIMIT :limit")
    suspend fun getAllDesc(limit: Int = EVENT_LOG_RING_CAPACITY): List<EventLogEntity>

    @Query("DELETE FROM event_logs")
    suspend fun clearAll()
}

@Singleton
class EventLogger @Inject constructor(
    private val dao: EventLogDao,
) {
    suspend fun log(
        level: String,
        category: String,
        message: String,
        detail: String? = null,
    ) {
        runCatching {
            dao.insert(
                EventLogEntity(
                    tsMs = System.currentTimeMillis(),
                    level = level,
                    category = category,
                    message = message,
                    detail = detail?.take(2000),
                ),
            )
            dao.pruneToLatest(EVENT_LOG_RING_CAPACITY)
        }
    }

    suspend fun info(category: String, message: String, detail: String? = null) =
        log("INFO", category, message, detail)

    suspend fun warn(category: String, message: String, detail: String? = null) =
        log("WARN", category, message, detail)

    suspend fun error(category: String, message: String, detail: String? = null) =
        log("ERROR", category, message, detail)
}
