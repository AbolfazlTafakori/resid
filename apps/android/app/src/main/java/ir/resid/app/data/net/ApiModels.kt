package ir.resid.app.data.net

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class PairDeviceRequest(
    @SerialName("pairing_code") val pairingCode: String,
    @SerialName("device_uuid") val deviceUuid: String,
    @SerialName("label") val label: String? = null,
    @SerialName("app_version") val appVersion: String? = null,
    @SerialName("version_code") val versionCode: Int? = null,
    @SerialName("sim_label") val simLabel: String? = null,
    @SerialName("model") val model: String? = null,
    @SerialName("manufacturer") val manufacturer: String? = null,
    @SerialName("android_version") val androidVersion: String? = null,
    @SerialName("dev_override") val devOverride: Boolean? = null,
    @SerialName("dev_override_code") val devOverrideCode: String? = null,
)

@Serializable
data class PairDeviceResponse(
    @SerialName("device_id") val deviceId: String,
    @SerialName("device_secret") val deviceSecret: String,
    @SerialName("merchant_id") val merchantId: String,
    @SerialName("card_id") val cardId: String,
    @SerialName("dev_override") val devOverride: Boolean = false,
    @SerialName("allowed_packages") val allowedPackages: List<String> = emptyList(),
)

@Serializable
data class HeartbeatEventEntry(
    @SerialName("ts") val ts: String,
    @SerialName("level") val level: String,
    @SerialName("category") val category: String,
    @SerialName("message") val message: String,
    @SerialName("detail") val detail: String? = null,
)

@Serializable
data class HeartbeatRequest(
    @SerialName("battery") val battery: Int,
    @SerialName("network") val network: String,
    @SerialName("notif_access") val notifAccess: Boolean,
    @SerialName("app_version") val appVersion: String,
    @SerialName("version_code") val versionCode: Int? = null,
    @SerialName("version_name") val versionName: String? = null,
    @SerialName("model") val model: String? = null,
    @SerialName("android_version") val androidVersion: String? = null,
    @SerialName("manufacturer") val manufacturer: String? = null,
    @SerialName("battery_optimized") val batteryOptimized: Boolean? = null,
    @SerialName("exact_alarm") val exactAlarm: Boolean? = null,
    @SerialName("sim_count") val simCount: Int? = null,
    @SerialName("queue_depth") val queueDepth: Int? = null,
    @SerialName("last_sms_at") val lastSmsAt: String? = null,
    @SerialName("dev_override") val devOverride: Boolean? = null,
    @SerialName("dev_override_code") val devOverrideCode: String? = null,
    @SerialName("recent_events") val recentEvents: List<HeartbeatEventEntry>? = null,
)

@Serializable
data class HeartbeatResponse(
    @SerialName("ok") val ok: Boolean,
    @SerialName("server_time") val serverTime: String,
    @SerialName("allowed_packages") val allowedPackages: List<String> = emptyList(),
)

@Serializable
data class DeviceConfigResponse(
    @SerialName("device_id") val deviceId: String,
    @SerialName("merchant_id") val merchantId: String,
    @SerialName("card_id") val cardId: String,
    @SerialName("allowed_packages") val allowedPackages: List<String> = emptyList(),
)

@Serializable
data class IngestRequest(
    @SerialName("source") val source: String,
    @SerialName("sender") val sender: String,
    @SerialName("package_name") val packageName: String? = null,
    @SerialName("body") val body: String,
    @SerialName("bank_ts") val bankTs: String,
)

@Serializable
data class IngestResponse(
    @SerialName("accepted") val accepted: Boolean,
    @SerialName("dedupe") val dedupe: Boolean,
    @SerialName("match") val match: Boolean,
    @SerialName("inbound_id") val inboundId: String,
    @SerialName("match_status") val matchStatus: String,
    @SerialName("order_id") val orderId: String? = null,
    @SerialName("failure_reason") val failureReason: String? = null,
    @SerialName("transaction_kind") val transactionKind: String? = null,
)

@Serializable
data class AppLatestResponse(
    @SerialName("version_code") val versionCode: Int = 0,
    @SerialName("version_name") val versionName: String = "0.0.0",
    @SerialName("apk_url") val apkUrl: String? = null,
    @SerialName("sha256") val sha256: String? = null,
    @SerialName("notes") val notes: String = "",
    @SerialName("min_supported_version_code") val minSupportedVersionCode: Int = 1,
    @SerialName("force") val force: Boolean = false,
)

@Serializable
data class ProblemErrorBody(
    @SerialName("code") val code: String? = null,
    @SerialName("title") val title: String? = null,
    @SerialName("detail") val detail: String? = null,
    @SerialName("status") val status: Int? = null,
)
