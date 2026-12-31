package ir.tazhadpay.core.net

import ir.tazhadpay.core.security.SecureSessionStore
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import okhttp3.Authenticator
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.Route
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.PUT
import retrofit2.http.Path
import retrofit2.http.Query
import java.util.concurrent.TimeUnit
import javax.inject.Inject
import javax.inject.Singleton

@Serializable
data class LoginRequestDto(
    val email: String,
    val password: String,
    @SerialName("remember_me") val rememberMe: Boolean = false,
    @SerialName("totp_code") val totpCode: String? = null,
)

@Serializable
data class RefreshRequestDto(
    @SerialName("refresh_token") val refreshToken: String,
)

@Serializable
data class ChangePasswordRequestDto(
    @SerialName("current_password") val currentPassword: String,
    @SerialName("new_password") val newPassword: String,
)

@Serializable
data class VerifyTotpRequestDto(val code: String)

@Serializable
data class AuthUserDto(
    val id: String,
    val email: String,
    val role: String? = null,
    @SerialName("totp_enabled") val totpEnabled: Boolean = false,
    @SerialName("must_change_password") val mustChangePassword: Boolean = false,
    @SerialName("totp_required") val totpRequired: Boolean = false,
)

@Serializable
data class MembershipDto(
    val merchantId: String,
    val role: String,
    val merchantName: String,
)

@Serializable
data class LoginResponseDto(
    @SerialName("access_token") val accessToken: String = "",
    @SerialName("refresh_token") val refreshToken: String = "",
    @SerialName("remember_me") val rememberMe: Boolean = false,
    val user: AuthUserDto,
    @SerialName("requires_security_setup") val requiresSecuritySetup: Boolean = false,
    val memberships: List<MembershipDto> = emptyList(),
)

@Serializable
data class AuthMeDto(
    val user: AuthUserDto,
    @SerialName("requires_security_setup") val requiresSecuritySetup: Boolean = false,
    val memberships: List<MembershipDto> = emptyList(),
    @SerialName("tenancy_mode") val tenancyMode: String = "multi",
)

@Serializable
data class TotpSetupDto(
    val secret: String = "",
    @SerialName("otpauth_url") val otpAuthUrl: String = "",
)

@Serializable
data class OrdersSummaryDto(
    @SerialName("today_paid_total_rial") val todayPaidTotalRial: Long = 0,
    @SerialName("today_paid_count") val todayPaidCount: Int = 0,
    @SerialName("paid_total_rial") val paidTotalRial: Long = 0,
    @SerialName("paid_count") val paidCount: Int = 0,
    @SerialName("match_rate_pct") val matchRatePct: Double = 0.0,
    @SerialName("pending_count") val pendingCount: Int = 0,
    @SerialName("unmatched_count") val unmatchedCount: Int = 0,
    @SerialName("failed_webhooks_count") val failedWebhooksCount: Int = 0,
    @SerialName("online_devices_count") val onlineDevicesCount: Int = 0,
    @SerialName("total_devices_count") val totalDevicesCount: Int = 0,
    @SerialName("revenue_series_30d") val revenueSeries30d: List<RevenuePointDto> = emptyList(),
)

@Serializable
data class RevenuePointDto(
    @SerialName("date_iso") val dateIso: String,
    @SerialName("paid_total_rial") val paidTotalRial: Long = 0,
    @SerialName("paid_count") val paidCount: Int = 0,
)

@Serializable
data class MerchantDto(
    val id: String,
    val name: String,
    val slug: String,
    val status: String = "active",
    @SerialName("plan_id") val planId: String? = null,
    @SerialName("webhook_url") val webhookUrl: String? = null,
    @SerialName("has_webhook_secret") val hasWebhookSecret: Boolean = false,
    @SerialName("webhook_secret") val webhookSecret: String? = null,
    @SerialName("created_at") val createdAt: String = "",
    @SerialName("updated_at") val updatedAt: String = "",
)

@Serializable
data class PaginatedMerchantsDto(
    val items: List<MerchantDto> = emptyList(),
    val total: Int = 0,
)

@Serializable
data class CreateMerchantRequestDto(
    val name: String,
    val slug: String,
    @SerialName("webhook_url") val webhookUrl: String? = null,
)

@Serializable
data class UpdateMerchantRequestDto(
    val name: String? = null,
    val status: String? = null,
    @SerialName("webhook_url") val webhookUrl: String? = null,
    @SerialName("rotate_webhook_secret") val rotateWebhookSecret: Boolean? = null,
)

@Serializable
data class ParsedInboundDto(
    val amountRial: Long? = null,
    val bankCode: String? = null,
    val cardLast4: String? = null,
    val accountNumber: String? = null,
    val reference: String? = null,
    val transactionKind: String? = null,
)

@Serializable
data class InboundMessageDto(
    val id: String,
    @SerialName("merchant_id") val merchantId: String = "",
    @SerialName("device_id") val deviceId: String = "",
    @SerialName("card_id") val cardId: String? = null,
    val source: String = "sms",
    @SerialName("dedupe_hash") val dedupeHash: String = "",
    val sender: String = "",
    @SerialName("package_name") val packageName: String? = null,
    val body: String = "",
    @SerialName("bank_ts") val bankTs: String = "",
    @SerialName("received_at") val receivedAt: String = "",
    val parsed: ParsedInboundDto? = null,
    @SerialName("match_status") val matchStatus: String = "new",
    @SerialName("matched_order_id") val matchedOrderId: String? = null,
    @SerialName("failure_reason") val failureReason: String? = null,
)

@Serializable
data class PaginatedInboundDto(
    val items: List<InboundMessageDto> = emptyList(),
    val total: Int = 0,
)

@Serializable
data class UnmatchedOrderConfirmDto(
    @SerialName("order_id") val orderId: String,
)

@Serializable
data class UnmatchedIgnoreDto(val reason: String? = null)

@Serializable
data class AdminCardDto(
    val id: String,
    @SerialName("merchant_id") val merchantId: String,
    @SerialName("bank_code") val bankCode: String,
    @SerialName("card_number_masked") val cardNumberMasked: String,
    val sheba: String = "",
    @SerialName("account_number") val accountNumber: String? = null,
    @SerialName("owner_name") val ownerName: String = "",
    val status: String = "active",
    @SerialName("created_at") val createdAt: String = "",
    @SerialName("updated_at") val updatedAt: String = "",
    @SerialName("shared_with") val sharedWith: List<SharedStoreDto> = emptyList(),
)

@Serializable
data class SharedStoreDto(
    @SerialName("merchant_id") val merchantId: String,
    val name: String,
)

@Serializable
data class PaginatedCardsDto(val items: List<AdminCardDto> = emptyList(), val total: Int = 0)

@Serializable
data class CreateCardRequestDto(
    @SerialName("bank_code") val bankCode: String,
    @SerialName("card_number") val cardNumber: String,
    val sheba: String,
    @SerialName("account_number") val accountNumber: String? = null,
    @SerialName("owner_name") val ownerName: String,
)

@Serializable
data class UpdateCardRequestDto(
    @SerialName("owner_name") val ownerName: String? = null,
    val sheba: String? = null,
    @SerialName("account_number") val accountNumber: String? = null,
    val status: String? = null,
)

@Serializable
data class UpdateCardSharesRequestDto(@SerialName("merchant_ids") val merchantIds: List<String>)

@Serializable
data class AdminDeviceDto(
    val id: String,
    @SerialName("merchant_id") val merchantId: String,
    @SerialName("merchant_name") val merchantName: String? = null,
    @SerialName("device_uuid") val deviceUuid: String? = null,
    val label: String,
    @SerialName("sim_label") val simLabel: String? = null,
    @SerialName("card_number_masked") val cardNumberMasked: String? = null,
    @SerialName("bank_code") val bankCode: String? = null,
    val status: String = "pending",
    @SerialName("health_status") val healthStatus: String = "pending",
    @SerialName("pairing_code") val pairingCode: String? = null,
    val battery: Int? = null,
    val network: String? = null,
    @SerialName("notif_access") val notifAccess: Boolean = false,
    @SerialName("app_version") val appVersion: String? = null,
    @SerialName("android_version") val androidVersion: String? = null,
    @SerialName("battery_optimized") val batteryOptimized: Boolean? = null,
    @SerialName("queue_depth") val queueDepth: Int? = null,
    @SerialName("last_sms_at") val lastSmsAt: String? = null,
    @SerialName("last_heartbeat_at") val lastHeartbeatAt: String? = null,
)

@Serializable
data class PaginatedDevicesDto(val items: List<AdminDeviceDto> = emptyList(), val total: Int = 0)

@Serializable
data class CreateDeviceRequestDto(
    @SerialName("card_id") val cardId: String,
    val label: String,
    @SerialName("sim_label") val simLabel: String? = null,
)

@Serializable
data class AdminOrderDto(
    val id: String,
    @SerialName("merchant_id") val merchantId: String = "",
    @SerialName("merchant_name") val merchantName: String? = null,
    @SerialName("merchant_order_ref") val merchantOrderRef: String = "",
    @SerialName("base_amount_rial") val baseAmountRial: Long = 0,
    val code: Int = 0,
    @SerialName("total_amount_rial") val totalAmountRial: Long = 0,
    val status: String = "pending",
    @SerialName("bank_code") val bankCode: String? = null,
    @SerialName("card_number_masked") val cardNumberMasked: String? = null,
    @SerialName("reserved_at") val reservedAt: String = "",
    @SerialName("expires_at") val expiresAt: String? = null,
    @SerialName("paid_at") val paidAt: String? = null,
)

@Serializable
data class PaginatedOrdersDto(val items: List<AdminOrderDto> = emptyList(), val total: Int = 0)

@Serializable
data class SalesCompareResponseDto(
    val shops: List<ShopSalesDto> = emptyList(),
    val totals: SalesTotalsDto = SalesTotalsDto(),
)

@Serializable
data class ShopSalesDto(
    @SerialName("merchant_id") val merchantId: String,
    @SerialName("merchant_name") val merchantName: String,
    @SerialName("paid_count") val paidCount: Int = 0,
    @SerialName("gross_rial") val grossRial: Long = 0,
    @SerialName("fee_rial") val feeRial: Long = 0,
    @SerialName("average_rial") val averageRial: Long = 0,
    @SerialName("reversed_count") val reversedCount: Int = 0,
    @SerialName("reversed_rial") val reversedRial: Long = 0,
    @SerialName("last_paid_at") val lastPaidAt: String? = null,
    @SerialName("by_day") val byDay: List<ShopDaySalesDto> = emptyList(),
    @SerialName("by_card") val byCard: List<ShopCardSalesDto> = emptyList(),
)

@Serializable
data class ShopDaySalesDto(
    val day: String,
    @SerialName("paid_count") val paidCount: Int = 0,
    @SerialName("gross_rial") val grossRial: Long = 0,
)

@Serializable
data class ShopCardSalesDto(
    @SerialName("bank_code") val bankCode: String = "",
    @SerialName("card_number_masked") val cardNumberMasked: String = "",
    @SerialName("paid_count") val paidCount: Int = 0,
    @SerialName("gross_rial") val grossRial: Long = 0,
)

@Serializable
data class SalesTotalsDto(
    @SerialName("paid_count") val paidCount: Int = 0,
    @SerialName("gross_rial") val grossRial: Long = 0,
    @SerialName("reversed_count") val reversedCount: Int = 0,
    @SerialName("reversed_rial") val reversedRial: Long = 0,
)

@Serializable
data class SettlementResponseDto(
    val items: List<SettlementRowDto> = emptyList(),
    val totals: SettlementTotalsDto = SettlementTotalsDto(),
)

@Serializable
data class SettlementRowDto(
    @SerialName("merchant_id") val merchantId: String,
    @SerialName("merchant_name") val merchantName: String,
    @SerialName("merchant_slug") val merchantSlug: String = "",
    @SerialName("plan_display_name_fa") val planDisplayNameFa: String = "",
    @SerialName("fee_percent") val feePercent: String = "0",
    @SerialName("paid_count") val paidCount: Int = 0,
    @SerialName("gross_rial") val grossRial: Long = 0,
    @SerialName("fee_rial") val feeRial: Long = 0,
    @SerialName("net_rial") val netRial: Long = 0,
    @SerialName("paid_review_count") val paidReviewCount: Int = 0,
    @SerialName("paid_review_rial") val paidReviewRial: Long = 0,
)

@Serializable
data class SettlementTotalsDto(
    @SerialName("paid_count") val paidCount: Int = 0,
    @SerialName("gross_rial") val grossRial: Long = 0,
    @SerialName("fee_rial") val feeRial: Long = 0,
    @SerialName("net_rial") val netRial: Long = 0,
    @SerialName("paid_review_count") val paidReviewCount: Int = 0,
)

@Serializable
data class AlertDto(
    val id: String,
    @SerialName("merchant_id") val merchantId: String? = null,
    val rule: String,
    val severity: String,
    @SerialName("entity_id") val entityId: String? = null,
    val title: String,
    val message: String,
    @SerialName("read_at") val readAt: String? = null,
    @SerialName("created_at") val createdAt: String,
)

@Serializable
data class PaginatedAlertsDto(
    val items: List<AlertDto> = emptyList(),
    val total: Int = 0,
    @SerialName("unread_count") val unreadCount: Int = 0,
)

@Serializable
data class AuditLogDto(
    val id: String,
    val actorUserId: String? = null,
    val merchantId: String? = null,
    val action: String,
    val entity: String,
    val entityId: String,
    val ip: String? = null,
    val createdAt: String,
)

@Serializable
data class PaginatedAuditDto(val items: List<AuditLogDto> = emptyList(), val total: Int = 0)

@Serializable
data class WebhookEndpointDto(
    val id: String,
    @SerialName("merchant_id") val merchantId: String = "",
    val url: String,
    val events: List<String> = emptyList(),
    val description: String? = null,
    val active: Boolean = true,
    @SerialName("created_at") val createdAt: String = "",
)

@Serializable
data class WebhookEndpointsListDto(val items: List<WebhookEndpointDto> = emptyList())

@Serializable
data class WebhookDeliveryDto(
    val id: String,
    @SerialName("merchant_id") val merchantId: String = "",
    val event: String,
    @SerialName("target_url") val targetUrl: String? = null,
    val status: String,
    val attempts: Int = 0,
    @SerialName("response_code") val responseCode: Int? = null,
    @SerialName("last_error") val lastError: String? = null,
    @SerialName("sent_at") val sentAt: String? = null,
    @SerialName("created_at") val createdAt: String = "",
)

@Serializable
data class PaginatedWebhooksDto(val items: List<WebhookDeliveryDto> = emptyList(), val total: Int = 0)

@Serializable
data class ApiKeyDto(
    val id: String,
    @SerialName("key_id") val keyId: String,
    val scopes: List<String> = emptyList(),
    @SerialName("last_used_at") val lastUsedAt: String? = null,
    @SerialName("revoked_at") val revokedAt: String? = null,
    @SerialName("created_at") val createdAt: String = "",
    @SerialName("key_secret") val keySecret: String? = null,
)

@Serializable
data class ApiKeysListDto(val items: List<ApiKeyDto> = emptyList())

@Serializable
data class MerchantUserDto(
    val id: String,
    val email: String,
    val role: String,
    val status: String = "active",
    @SerialName("totp_enabled") val totpEnabled: Boolean = false,
    @SerialName("created_at") val createdAt: String = "",
)

@Serializable
data class MerchantUsersListDto(val items: List<MerchantUserDto> = emptyList())

@Serializable
data class MerchantSummaryDto(
    @SerialName("today_paid_total_rial") val todayPaidTotalRial: Long = 0,
    @SerialName("today_paid_count") val todayPaidCount: Int = 0,
    @SerialName("paid_total_rial") val paidTotalRial: Long = 0,
    @SerialName("pending_count") val pendingCount: Int = 0,
    @SerialName("unmatched_count") val unmatchedCount: Int = 0,
    @SerialName("failed_webhooks_count") val failedWebhooksCount: Int = 0,
    @SerialName("online_devices_count") val onlineDevicesCount: Int = 0,
    @SerialName("total_devices_count") val totalDevicesCount: Int = 0,
    @SerialName("revenue_series_30d") val revenueSeries30d: List<RevenuePointDto> = emptyList(),
)

interface CoreAuthApiService {
    @POST("v1/admin/auth/login")
    suspend fun login(@Body body: LoginRequestDto): retrofit2.Response<LoginResponseDto>

    @POST("v1/admin/auth/refresh")
    suspend fun refresh(@Body body: RefreshRequestDto): retrofit2.Response<LoginResponseDto>

    @GET("v1/admin/auth/me")
    suspend fun me(): retrofit2.Response<AuthMeDto>

    @POST("v1/admin/auth/logout")
    suspend fun logout(@Body body: RefreshRequestDto): retrofit2.Response<Unit>

    @POST("v1/admin/auth/logout-all")
    suspend fun logoutAll(): retrofit2.Response<Unit>

    @POST("v1/admin/auth/change-password")
    suspend fun changePassword(@Body body: ChangePasswordRequestDto): retrofit2.Response<Unit>

    @POST("v1/admin/auth/totp/setup")
    suspend fun setupTotp(): retrofit2.Response<TotpSetupDto>

    @POST("v1/admin/auth/totp/verify")
    suspend fun verifyTotp(@Body body: VerifyTotpRequestDto): retrofit2.Response<Unit>
}

interface OwnerApiService {
    @GET("v1/admin/orders/summary")
    suspend fun getOrdersSummary(@Query("merchant_id") merchantId: String? = null): retrofit2.Response<OrdersSummaryDto>

    @GET("v1/admin/merchants")
    suspend fun listMerchants(
        @Query("status") status: String? = null,
        @Query("search") search: String? = null,
        @Query("limit") limit: Int = 50,
    ): retrofit2.Response<PaginatedMerchantsDto>

    @POST("v1/admin/merchants")
    suspend fun createMerchant(@Body body: CreateMerchantRequestDto): retrofit2.Response<MerchantDto>

    @PATCH("v1/admin/merchants/{merchantId}")
    suspend fun updateMerchant(
        @Path("merchantId") merchantId: String,
        @Body body: UpdateMerchantRequestDto,
    ): retrofit2.Response<MerchantDto>

    @POST("v1/admin/merchants/{merchantId}/suspend")
    suspend fun suspendMerchant(@Path("merchantId") merchantId: String): retrofit2.Response<MerchantDto>

    @POST("v1/admin/merchants/{merchantId}/activate")
    suspend fun activateMerchant(@Path("merchantId") merchantId: String): retrofit2.Response<MerchantDto>

    @DELETE("v1/admin/merchants/{merchantId}")
    suspend fun softDeleteMerchant(@Path("merchantId") merchantId: String): retrofit2.Response<Unit>

    @GET("v1/admin/inbound")
    suspend fun listInbound(
        @Query("merchant_id") merchantId: String? = null,
        @Query("match_status") matchStatus: String? = null,
        @Query("source") source: String? = null,
        @Query("search") search: String? = null,
        @Query("from") fromIso: String? = null,
        @Query("to") toIso: String? = null,
        @Query("limit") limit: Int = 50,
    ): retrofit2.Response<PaginatedInboundDto>

    @GET("v1/admin/inbound/{id}/raw")
    suspend fun getInboundRaw(@Path("id") id: String): retrofit2.Response<InboundMessageDto>

    @POST("v1/admin/inbound/{id}/replay")
    suspend fun replayInbound(@Path("id") id: String): retrofit2.Response<Unit>

    @POST("v1/admin/unmatched/{id}/confirm")
    suspend fun confirmUnmatched(
        @Path("id") id: String,
        @Body body: UnmatchedOrderConfirmDto,
    ): retrofit2.Response<Unit>

    @POST("v1/admin/unmatched/{id}/ignore")
    suspend fun ignoreUnmatched(
        @Path("id") id: String,
        @Body body: UnmatchedIgnoreDto,
    ): retrofit2.Response<Unit>

    @GET("v1/admin/merchants/{merchantId}/cards")
    suspend fun listMerchantCards(
        @Path("merchantId") merchantId: String,
        @Query("limit") limit: Int = 50,
    ): retrofit2.Response<PaginatedCardsDto>

    @POST("v1/admin/merchants/{merchantId}/cards")
    suspend fun createMerchantCard(
        @Path("merchantId") merchantId: String,
        @Body body: CreateCardRequestDto,
    ): retrofit2.Response<AdminCardDto>

    @PATCH("v1/admin/merchants/{merchantId}/cards/{id}")
    suspend fun updateMerchantCard(
        @Path("merchantId") merchantId: String,
        @Path("id") cardId: String,
        @Body body: UpdateCardRequestDto,
    ): retrofit2.Response<AdminCardDto>

    @PUT("v1/admin/merchants/{merchantId}/cards/{id}/shares")
    suspend fun updateCardShares(
        @Path("merchantId") merchantId: String,
        @Path("id") cardId: String,
        @Body body: UpdateCardSharesRequestDto,
    ): retrofit2.Response<AdminCardDto>

    @DELETE("v1/admin/merchants/{merchantId}/cards/{id}")
    suspend fun deleteMerchantCard(
        @Path("merchantId") merchantId: String,
        @Path("id") cardId: String,
    ): retrofit2.Response<Unit>

    @GET("v1/admin/devices")
    suspend fun listDevices(
        @Query("merchant_id") merchantId: String? = null,
        @Query("status") status: String? = null,
        @Query("limit") limit: Int = 50,
    ): retrofit2.Response<PaginatedDevicesDto>

    @POST("v1/admin/merchants/{merchantId}/devices")
    suspend fun createDevice(
        @Path("merchantId") merchantId: String,
        @Body body: CreateDeviceRequestDto,
    ): retrofit2.Response<AdminDeviceDto>

    @POST("v1/admin/devices/{id}/disable")
    suspend fun disableDevice(@Path("id") id: String): retrofit2.Response<Unit>

    @POST("v1/admin/devices/{id}/enable")
    suspend fun enableDevice(@Path("id") id: String): retrofit2.Response<Unit>

    @POST("v1/admin/devices/{id}/re-pair")
    suspend fun rePairDevice(@Path("id") id: String): retrofit2.Response<AdminDeviceDto>

    @GET("v1/admin/orders")
    suspend fun listOrders(
        @Query("merchant_id") merchantId: String? = null,
        @Query("status") status: String? = null,
        @Query("search") search: String? = null,
        @Query("limit") limit: Int = 50,
    ): retrofit2.Response<PaginatedOrdersDto>

    @POST("v1/admin/orders/{id}/confirm-review")
    suspend fun confirmReviewOrder(@Path("id") id: String): retrofit2.Response<Unit>

    @POST("v1/admin/orders/{id}/cancel")
    suspend fun cancelOrder(@Path("id") id: String): retrofit2.Response<Unit>

    @GET("v1/admin/sales")
    suspend fun compareSales(
        @Query("days") days: Int? = null,
        @Query("from") fromIso: String? = null,
        @Query("to") toIso: String? = null,
        @Query("merchant_id") merchantId: String? = null,
    ): retrofit2.Response<SalesCompareResponseDto>

    @GET("v1/admin/settlement")
    suspend fun getSettlement(
        @Query("from") fromIso: String? = null,
        @Query("to") toIso: String? = null,
    ): retrofit2.Response<SettlementResponseDto>

    @GET("v1/admin/alerts")
    suspend fun listAlerts(
        @Query("merchant_id") merchantId: String? = null,
        @Query("limit") limit: Int = 50,
    ): retrofit2.Response<PaginatedAlertsDto>

    @POST("v1/admin/alerts/{id}/read")
    suspend fun markAlertRead(@Path("id") id: String): retrofit2.Response<Unit>

    @GET("v1/admin/audit")
    suspend fun listAudit(
        @Query("merchant_id") merchantId: String? = null,
        @Query("limit") limit: Int = 50,
    ): retrofit2.Response<PaginatedAuditDto>

    @GET("v1/admin/webhook-endpoints")
    suspend fun listWebhookEndpoints(@Query("merchant_id") merchantId: String? = null): retrofit2.Response<WebhookEndpointsListDto>

    @GET("v1/admin/webhooks")
    suspend fun listWebhookDeliveries(@Query("merchant_id") merchantId: String? = null): retrofit2.Response<PaginatedWebhooksDto>

    @POST("v1/admin/webhooks/{id}/replay")
    suspend fun replayWebhookDelivery(@Path("id") id: String): retrofit2.Response<Unit>

    @GET("v1/admin/merchants/{merchantId}/users")
    suspend fun listMerchantUsers(@Path("merchantId") merchantId: String): retrofit2.Response<MerchantUsersListDto>

    @GET("v1/admin/merchants/{merchantId}/api-keys")
    suspend fun listMerchantApiKeys(@Path("merchantId") merchantId: String): retrofit2.Response<ApiKeysListDto>

    @GET("healthz")
    suspend fun healthz(): retrofit2.Response<Unit>
}

interface MerchantApiService {
    @GET("v1/merchant/summary")
    suspend fun getSummary(): retrofit2.Response<MerchantSummaryDto>

    @GET("v1/merchant/sales")
    suspend fun getSales(@Query("days") days: Int = 30): retrofit2.Response<SalesCompareResponseDto>

    @GET("v1/merchant/orders")
    suspend fun listOrders(@Query("status") status: String? = null, @Query("limit") limit: Int = 50): retrofit2.Response<PaginatedOrdersDto>

    @GET("v1/merchant/cards")
    suspend fun listCards(): retrofit2.Response<PaginatedCardsDto>

    @GET("v1/merchant/devices")
    suspend fun listDevices(): retrofit2.Response<PaginatedDevicesDto>

    @GET("v1/merchant/inbound")
    suspend fun listInbound(@Query("limit") limit: Int = 50): retrofit2.Response<PaginatedInboundDto>

    @GET("v1/merchant/unmatched")
    suspend fun listUnmatched(): retrofit2.Response<PaginatedInboundDto>

    @POST("v1/merchant/unmatched/{id}/confirm")
    suspend fun confirmUnmatched(
        @Path("id") id: String,
        @Body body: UnmatchedOrderConfirmDto,
    ): retrofit2.Response<Unit>

    @GET("v1/merchant/webhooks/endpoints")
    suspend fun listWebhookEndpoints(): retrofit2.Response<WebhookEndpointsListDto>

    @GET("v1/merchant/webhooks/deliveries")
    suspend fun listWebhookDeliveries(): retrofit2.Response<PaginatedWebhooksDto>

    @GET("v1/merchant/api-keys")
    suspend fun listApiKeys(): retrofit2.Response<ApiKeysListDto>
}

@Singleton
class DynamicBaseUrlStore @Inject constructor() {
    @Volatile
    var baseUrl: String = "https://api.tazhadpay.example"
}

class DynamicUrlAndBearerInterceptor(
    private val baseUrlStore: DynamicBaseUrlStore,
    private val sessionStore: SecureSessionStore,
) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val original = chain.request()
        val targetBase = baseUrlStore.baseUrl.trim().trimEnd('/').toHttpUrlOrNull()
        val updatedUrl = if (targetBase != null) {
            original.url.newBuilder()
                .scheme(targetBase.scheme)
                .host(targetBase.host)
                .port(targetBase.port)
                .build()
        } else {
            original.url
        }

        val session = sessionStore.readSession()
        val builder = original.newBuilder().url(updatedUrl)
        val path = updatedUrl.encodedPath
        if (session.accessToken.isNotBlank() && !path.endsWith("/auth/login") && !path.endsWith("/auth/refresh")) {
            builder.header("Authorization", "Bearer ${session.accessToken}")
        }
        return chain.proceed(builder.build())
    }
}

/**
 * Performs synchronized refresh-token rotation using POST /v1/admin/auth/refresh when an API
 * endpoint responds with HTTP 401. Never re-attempts indefinitely; clears session on refresh rejection.
 */
class RefreshTokenAuthenticator(
    private val baseUrlStore: DynamicBaseUrlStore,
    private val sessionStore: SecureSessionStore,
    private val json: Json,
) : Authenticator {
    override fun authenticate(route: Route?, response: Response): Request? {
        if (response.priorResponse != null) return null
        val path = response.request.url.encodedPath
        if (path.endsWith("/auth/login") || path.endsWith("/auth/refresh")) return null

        synchronized(this) {
            val current = sessionStore.readSession()
            if (current.refreshToken.isBlank()) return null

            val rawClient = OkHttpClient.Builder()
                .connectTimeout(10, TimeUnit.SECONDS)
                .readTimeout(15, TimeUnit.SECONDS)
                .build()
            val refreshUrl = "${baseUrlStore.baseUrl.trim().trimEnd('/')}/v1/admin/auth/refresh"
            val payload = json.encodeToString(RefreshRequestDto(current.refreshToken))
                .toRequestBody("application/json".toMediaType())
            val req = Request.Builder().url(refreshUrl).post(payload).build()
            val refreshRes = runCatching { rawClient.newCall(req).execute() }.getOrNull()
            if (refreshRes == null || !refreshRes.isSuccessful) {
                refreshRes?.close()
                sessionStore.clearSession()
                return null
            }
            val parsed = refreshRes.use { bodyRes ->
                val text = bodyRes.body?.string().orEmpty()
                runCatching { json.decodeFromString<LoginResponseDto>(text) }.getOrNull()
            } ?: run {
                sessionStore.clearSession()
                return null
            }
            sessionStore.saveTokens(
                accessToken = parsed.accessToken,
                refreshToken = parsed.refreshToken,
                userId = parsed.user.id,
                email = parsed.user.email,
                userRole = parsed.user.role ?: current.userRole,
            )
            return response.request.newBuilder()
                .header("Authorization", "Bearer ${parsed.accessToken}")
                .build()
        }
    }
}

object CoreNetworkFactory {
    fun buildJson(): Json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
        explicitNulls = false
    }

    fun buildClient(
        baseUrlStore: DynamicBaseUrlStore,
        sessionStore: SecureSessionStore,
        json: Json,
    ): OkHttpClient {
        return OkHttpClient.Builder()
            .addInterceptor(DynamicUrlAndBearerInterceptor(baseUrlStore, sessionStore))
            .authenticator(RefreshTokenAuthenticator(baseUrlStore, sessionStore, json))
            .connectTimeout(12, TimeUnit.SECONDS)
            .readTimeout(20, TimeUnit.SECONDS)
            .writeTimeout(20, TimeUnit.SECONDS)
            .build()
    }

    fun buildRetrofit(client: OkHttpClient, json: Json): Retrofit {
        return Retrofit.Builder()
            .baseUrl("https://api.tazhadpay.example/")
            .client(client)
            .addConverterFactory(json.asConverterFactory("application/json".toMediaType()))
            .build()
    }
}
