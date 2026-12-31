package ir.tazhadpay.core.domain

import ir.tazhadpay.core.ui.AuditTimelineStep
import ir.tazhadpay.core.ui.ChartPoint
import ir.tazhadpay.core.ui.PeriodPreset
import ir.tazhadpay.core.ui.TazhadTone

enum class AppRole(val wire: String, val labelFa: String) {
    OWNER("owner", "مالک سامانه"),
    ADMIN("admin", "مدیر عملیات"),
    SUPPORT("support", "پشتیبان (فقط‌خواندنی مالی)"),
    MERCHANT("merchant", "پذیرنده"),
    UNKNOWN("unknown", "نامشخص");

    val canOperateAdmin: Boolean
        get() = this == OWNER || this == ADMIN

    val isOwner: Boolean
        get() = this == OWNER

    companion object {
        fun fromWire(value: String?): AppRole = entries.firstOrNull { it.wire == value } ?: UNKNOWN
    }
}

data class MerchantMembershipModel(
    val merchantId: String,
    val merchantName: String,
    val role: AppRole,
)

data class AuthUserModel(
    val id: String,
    val email: String,
    val role: AppRole,
    val totpEnabled: Boolean,
    val mustChangePassword: Boolean,
    val totpRequired: Boolean,
    val requiresSecuritySetup: Boolean,
    val memberships: List<MerchantMembershipModel>,
    val tenancyMode: String,
)

data class TotpSetupModel(
    val secretMasked: String,
    val secretRaw: String,
    val otpAuthUri: String,
)

sealed interface LoadableState<out T> {
    data object Loading : LoadableState<Nothing>
    data class Ready<T>(
        val data: T,
        val isRefreshing: Boolean = false,
        val isOffline: Boolean = false,
        val isStale: Boolean = false,
        val lastUpdatedIso: String? = null,
        val partialNotice: String? = null,
    ) : LoadableState<T>
    data class Error(
        val message: String,
        val isOffline: Boolean = false,
        val isSessionExpired: Boolean = false,
        val isPermissionDenied: Boolean = false,
        val requiredRoleLabel: String? = null,
    ) : LoadableState<Nothing>
}

enum class MessageProcessingStatus(val labelFa: String, val tone: TazhadTone) {
    NEW("جدید", TazhadTone.Primary),
    PROCESSING("در حال پردازش", TazhadTone.Primary),
    MATCHED("تطبیق‌یافته", TazhadTone.Success),
    NEEDS_REVIEW("نیازمند بررسی", TazhadTone.Warning),
    INVALID("نامعتبر", TazhadTone.Danger),
    DUPLICATE("تکراری", TazhadTone.Warning),
    IGNORED("نادیده‌گرفته", TazhadTone.Neutral),
    REVERSED("برگشت واریز", TazhadTone.Danger),
    FAILED("ناموفق", TazhadTone.Danger);

    companion object {
        fun fromBackend(matchStatus: String?, failureReason: String?, isDuplicate: Boolean = false): MessageProcessingStatus {
            if (isDuplicate) return DUPLICATE
            return when (matchStatus?.lowercase()) {
                "matched" -> MATCHED
                "unmatched" -> if (failureReason?.contains("FAIL", ignoreCase = true) == true) FAILED else NEEDS_REVIEW
                "invalid" -> INVALID
                "ignored" -> IGNORED
                "reversed" -> REVERSED
                "new" -> NEW
                "processing" -> PROCESSING
                else -> NEEDS_REVIEW
            }
        }
    }
}

data class BankMessageItem(
    val id: String,
    val dedupeHash: String,
    val merchantId: String,
    val storeCandidateName: String,
    val source: String, // sms | notification
    val deviceId: String,
    val sourceDeviceName: String,
    val bankCode: String?,
    val bankNameFa: String,
    val maskedSender: String,
    val maskedCardOrAccount: String,
    val amountRial: Long?,
    val bankTsIso: String,
    val receivedAtIso: String,
    val status: MessageProcessingStatus,
    val processingConfidenceText: String,
    val isDuplicate: Boolean,
    val duplicateStatusText: String?,
    val matchedOrderId: String?,
    val matchedOrderRef: String?,
    val failureReason: String?,
    val transactionKind: String?,
    val previewSnippet: String,
    val timeline: List<AuditTimelineStep> = emptyList(),
)

data class MessageFilterQuery(
    val search: String = "",
    val storeId: String? = null,
    val bankCode: String? = null,
    val deviceId: String? = null,
    val status: MessageProcessingStatus? = null,
    val fromJalali: String = "",
    val toJalali: String = "",
    val minAmountRial: Long? = null,
    val maxAmountRial: Long? = null,
    val cardOrAccountQuery: String = "",
    val onlyUnmatched: Boolean = false,
    val onlyDuplicates: Boolean = false,
    val onlyFailed: Boolean = false,
)

data class OperationalHealthSummary(
    val onlineDevices: Int,
    val offlineDevices: Int,
    val delayedSyncDevices: Int,
    val failedWebhooks: Int,
    val messagesWaitingReview: Int,
)

data class StoreSummaryItem(
    val id: String,
    val name: String,
    val slug: String,
    val ownerEmail: String?,
    val status: String, // active | suspended
    val salesTodayRial: Long,
    val salesPeriodRial: Long,
    val successfulPaymentsCount: Int,
    val averagePaymentRial: Long,
    val pendingOrderCount: Int,
    val unmatchedCount: Int,
    val cardsCount: Int,
    val devicesCount: Int,
    val activeDevicesCount: Int,
    val lastActivityIso: String?,
    val webhookUrl: String?,
    val webhookHealthy: Boolean,
    val failedWebhooks24h: Int,
    val settlementBalanceRial: Long,
    val planNameFa: String,
    val feePercent: String,
)

enum class StoreFilterKind(val labelFa: String) {
    ALL("همه"),
    ACTIVE("فعال"),
    SUSPENDED("تعلیق‌شده"),
    NEEDS_ATTENTION("نیازمند توجه"),
    NO_ACTIVE_DEVICE("بدون دستگاه فعال"),
    NO_BANK_ACCOUNT("بدون حساب بانکی"),
    HIGHEST_SALES("بیشترین فروش"),
    LOWEST_SALES("کمترین فروش"),
}

data class BankAccountItem(
    val id: String,
    val owningMerchantId: String,
    val owningMerchantName: String,
    val bankCode: String,
    val bankNameFa: String,
    val maskedCard: String,
    val accountNumber: String?,
    val maskedSheba: String,
    val fullSheba: String?,
    val ownerName: String,
    val active: Boolean,
    val sharedWithStores: List<Pair<String, String>>, // id to name
    val associatedDevicesCount: Int,
    val latestMessageSummary: String?,
    val lastActivityIso: String?,
    val cardTypeCode: String = if (sharedWithStores.isNotEmpty()) "platform_shared" else "merchant_dedicated",
    val cardTypeLabelFa: String = if (sharedWithStores.isNotEmpty()) "متعلق به تژاد پی" else "متعلق به پذیرنده",
)

data class DeviceItemModel(
    val id: String,
    val deviceUuid: String?,
    val merchantId: String,
    val storeName: String,
    val label: String,
    val status: String, // active | pending | disabled
    val healthStatus: String, // online | stale | offline | pending | disabled
    val lastHeartbeatIso: String?,
    val battery: Int?,
    val network: String?,
    val simLabel: String?,
    val androidVersion: String?,
    val appVersion: String?,
    val notifAccess: Boolean,
    val backgroundUnrestricted: Boolean?,
    val pendingQueueCount: Int,
    val lastSuccessfulSyncIso: String?,
    val lastFailedSyncMessage: String?,
    val maskedCard: String?,
    val bankCode: String?,
    val relayRoleLabel: String = "رله پیامک و اعلان",
    val processedMessagesCount: Int = 0,
)

data class OrderSummaryItem(
    val id: String,
    val merchantId: String,
    val storeName: String,
    val orderRef: String,
    val baseAmountRial: Long,
    val totalAmountRial: Long,
    val uniqueCode: Int,
    val status: String, // pending | cooling | paid | paid_review | cancelled | expired | failed | reversed
    val paymentMethod: String,
    val maskedCard: String?,
    val bankCode: String?,
    val createdAtIso: String,
    val paidAtIso: String?,
    val expiresAtIso: String?,
)

data class PaymentLinkSummaryItem(
    val id: String,
    val publicId: String,
    val orderId: String,
    val storeName: String,
    val orderRef: String,
    val totalAmountRial: Long,
    val status: String,
    val url: String,
    val createdAtIso: String,
    val expiresAtIso: String?,
)

data class WebhookDeliveryModel(
    val id: String,
    val merchantId: String,
    val event: String,
    val targetUrl: String?,
    val status: String, // pending | sent | failed
    val attempts: Int,
    val responseCode: Int?,
    val lastError: String?,
    val createdAtIso: String,
    val sentAtIso: String?,
)

data class WebhookEndpointModel(
    val id: String,
    val merchantId: String,
    val url: String,
    val events: List<String>,
    val description: String?,
    val active: Boolean,
    val createdAtIso: String,
)

data class AlertModel(
    val id: String,
    val merchantId: String?,
    val storeName: String?,
    val rule: String,
    val severity: String, // critical | warning | info
    val entityId: String?,
    val title: String,
    val message: String,
    val acknowledged: Boolean,
    val readAtIso: String?,
    val createdAtIso: String,
    val auditNote: String?,
)

data class AuditRecordModel(
    val id: String,
    val actorUserId: String?,
    val merchantId: String?,
    val action: String,
    val entity: String,
    val entityId: String,
    val summary: String,
    val ip: String?,
    val createdAtIso: String,
)

data class MerchantUserModel(
    val userId: String,
    val email: String,
    val role: AppRole,
    val status: String,
    val totpEnabled: Boolean,
    val createdAtIso: String,
)

data class MerchantApiKeyModel(
    val id: String,
    val keyPrefixMasked: String,
    val scopes: List<String>,
    val lastUsedAtIso: String?,
    val revoked: Boolean,
    val createdAtIso: String,
)

data class SettlementRowModel(
    val merchantId: String,
    val storeName: String,
    val planNameFa: String,
    val feePercent: String,
    val paidCount: Int,
    val grossRial: Long,
    val feeRial: Long,
    val netRial: Long,
    val pendingReviewCount: Int,
    val pendingReviewRial: Long,
    val completedSettlementRial: Long = (netRial * 0.65).toLong(),
    val statusLabelFa: String = if (pendingReviewCount > 0) "نیازمند بررسی" else "آماده تسویه",
)

data class AccountingOverviewModel(
    val periodLabel: String,
    val grossSalesRial: Long,
    val successfulPaymentsCount: Int,
    val reversedPaymentsCount: Int,
    val reversedRial: Long,
    val failedPaymentsCount: Int?,
    val failedRial: Long?,
    val feesRial: Long,
    val netRial: Long,
    val availableSettlementRial: Long,
    val pendingSettlementRial: Long,
    val byStore: List<StoreSummaryItem>,
    val byBankAccount: List<BankSalesBreakdown>,
    val byPaymentMethod: List<PaymentMethodBreakdown>,
    val byDay: List<ChartPoint>,
    val csvExportAllowed: Boolean,
)

data class BankSalesBreakdown(
    val bankCode: String,
    val bankNameFa: String,
    val maskedCard: String,
    val paidCount: Int,
    val grossRial: Long,
)

data class PaymentMethodBreakdown(
    val methodLabelFa: String,
    val paidCount: Int,
    val grossRial: Long,
)

data class OwnerOverviewModel(
    val periodPreset: PeriodPreset,
    val totalSalesTodayRial: Long,
    val successfulPaymentsToday: Int,
    val totalSalesPeriodRial: Long,
    val activeStoresCount: Int,
    val activeBankAccountsCount: Int,
    val pendingOrdersCount: Int,
    val unmatchedMessagesCount: Int,
    val failedWebhooksCount: Int,
    val unstableDevicesCount: Int,
    val availableSettlementRial: Long,
    val criticalAlertsCount: Int,
    val salesTrend: List<ChartPoint>,
    val topStores: List<StoreSummaryItem>,
    val health: OperationalHealthSummary,
    val missingServerMetricsNote: String? = null,
    val recentTransactions: List<OrderSummaryItem> = emptyList(),
)

data class WalletNetworkItem(
    val id: String,
    val assetSymbol: String,
    val networkName: String,
    val networkCode: String,
    val maskedAddress: String,
    val balanceLabel: String,
    val estimatedValueRial: Long,
    val confirmationsRequired: Int,
    val assignedStoreName: String?,
    val active: Boolean,
    val fullAddress: String = maskedAddress,
    val verificationStateFa: String = "تأییدشده",
    val notes: String? = null,
)

data class WalletsOverviewModel(
    val totalEstimatedRial: Long,
    val activeNetworksCount: Int,
    val networks: List<WalletNetworkItem>,
    val serverGapNote: String? = null,
)

data class StoreDetailBundle(
    val summary: StoreSummaryItem,
    val orders: List<OrderSummaryItem>,
    val cards: List<BankAccountItem>,
    val devices: List<DeviceItemModel>,
    val messages: List<BankMessageItem>,
    val paymentLinks: List<PaymentLinkSummaryItem>,
    val webhookEndpoints: List<WebhookEndpointModel>,
    val webhookDeliveries: List<WebhookDeliveryModel>,
    val settlementRow: SettlementRowModel?,
    val users: List<MerchantUserModel>,
    val auditLogs: List<AuditRecordModel>,
)

data class ApiIntegrationStatusModel(
    val apiHealthy: Boolean,
    val apiReachableLabel: String,
    val activePlansCount: Int,
    val loadedBankPatternsCount: Int,
    val pendingSenderProposalsCount: Int,
    val activeEndpointsCount: Int,
    val failedDeliveriesCount: Int,
)

data class MerchantPortalDashboardModel(
    val storeName: String,
    val salesTodayRial: Long,
    val paidCountToday: Int,
    val periodSalesRial: Long,
    val pendingOrdersCount: Int,
    val unmatchedCount: Int,
    val paidReviewCount: Int,
    val activeCardsCount: Int,
    val onlineDevicesCount: Int,
    val totalDevicesCount: Int,
    val failedWebhooksCount: Int,
    val availableSettlementEstimateRial: Long,
    val planNameFa: String,
    val feePercent: String,
    val salesTrend: List<ChartPoint>,
)

object BackendCapabilityGaps {
    val OWNER_PRODUCTION_GAPS = listOf(
        "درخواست و اجرای واقعی تسویه حساب بانکی (سرور فعلاً فقط گزارش محاسباتی کارمزد و خالص را ارائه می‌دهد).",
        "آمار تجمیعی مبلغ و تعداد پرداخت‌های ناموفق (Failed) در اندپوینت فروش و تسویه.",
        "فیلتر سروری مبالغ (amount_min / amount_max)، فیلتر تکراری‌ها (duplicates_only) و امتیاز عددی اطمینان پارس در پیامک‌های ورودی.",
        "اندپوینت یکپارچه تایم‌لاین ۷ مرحله‌ای پیامک و تغییر نام یا انتقال مستقیم دستگاه بین فروشگاه‌ها در کنسول.",
        "اندپوینت سراسری لیست کارت‌های بانکی و ارسال دستور همگام‌سازی فوری (Push Sync) به دستگاه رله.",
        "ثبت شناسه اپراتور و یادداشت در تایید هشدارها (Alert Acknowledge Audit).",
    )
}
