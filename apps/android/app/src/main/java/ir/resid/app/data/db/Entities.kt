package ir.resid.app.data.db

import androidx.room.ColumnInfo
import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "pending_messages")
data class PendingMessageEntity(
    @PrimaryKey
    @ColumnInfo(name = "dedupe_hash")
    val dedupeHash: String,

    @ColumnInfo(name = "source")
    val source: String, // "sms" | "notification"

    @ColumnInfo(name = "sender")
    val sender: String,

    @ColumnInfo(name = "package_name")
    val packageName: String? = null,

    @ColumnInfo(name = "body")
    val body: String,

    @ColumnInfo(name = "bank_ts_iso")
    val bankTsIso: String,

    @ColumnInfo(name = "sim_slot")
    val simSlot: Int = -1,

    @ColumnInfo(name = "attempts")
    val attempts: Int = 0,

    @ColumnInfo(name = "synced")
    val synced: Boolean = false,

    @ColumnInfo(name = "last_error")
    val lastError: String? = null,

    @ColumnInfo(name = "created_at_ms")
    val createdAtMs: Long = System.currentTimeMillis(),
)

@Entity(tableName = "device_config")
data class DeviceConfigEntity(
    @PrimaryKey
    val id: Int = 1,

    @ColumnInfo(name = "base_url")
    val baseUrl: String,

    @ColumnInfo(name = "device_uuid")
    val deviceUuid: String,

    @ColumnInfo(name = "device_id")
    val deviceId: String? = null,

    @ColumnInfo(name = "device_secret")
    val deviceSecret: String? = null,

    @ColumnInfo(name = "merchant_id")
    val merchantId: String? = null,

    @ColumnInfo(name = "card_id")
    val cardId: String? = null,

    @ColumnInfo(name = "paired_at_ms")
    val pairedAtMs: Long? = null,

    @ColumnInfo(name = "last_heartbeat_at_ms")
    val lastHeartbeatAtMs: Long? = null,

    @ColumnInfo(name = "last_heartbeat_ok")
    val lastHeartbeatOk: Boolean? = null,

    @ColumnInfo(name = "watched_sim_slot")
    val watchedSimSlot: Int = -1,

    @ColumnInfo(name = "dev_override_enabled")
    val devOverrideEnabled: Boolean = false,

    @ColumnInfo(name = "dev_override_code")
    val devOverrideCode: String? = null,
) {
    val isPaired: Boolean
        get() = !deviceId.isNullOrBlank() && !deviceSecret.isNullOrBlank()
}

@Entity(tableName = "allowed_packages")
data class AllowedPackageEntity(
    @PrimaryKey
    @ColumnInfo(name = "package_name")
    val packageName: String,
)

@Entity(tableName = "event_logs")
data class EventLogEntity(
    @PrimaryKey(autoGenerate = true)
    val id: Long = 0,

    @ColumnInfo(name = "ts_ms")
    val tsMs: Long = System.currentTimeMillis(),

    @ColumnInfo(name = "level")
    val level: String, // "INFO" | "WARN" | "ERROR"

    @ColumnInfo(name = "category")
    val category: String, // "SMS" | "NOTIF" | "SYNC" | "HEARTBEAT" | "SERVICE" | "UPDATE" | "PERM"

    @ColumnInfo(name = "message")
    val message: String,

    @ColumnInfo(name = "detail")
    val detail: String? = null,
)
