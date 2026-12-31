package ir.tazhadpay.core.data

import ir.tazhadpay.core.domain.AccountingOverviewModel
import ir.tazhadpay.core.domain.AlertModel
import ir.tazhadpay.core.domain.ApiIntegrationStatusModel
import ir.tazhadpay.core.domain.AppRole
import ir.tazhadpay.core.domain.AuditRecordModel
import ir.tazhadpay.core.domain.AuthUserModel
import ir.tazhadpay.core.domain.BankAccountItem
import ir.tazhadpay.core.domain.BankMessageItem
import ir.tazhadpay.core.domain.BankSalesBreakdown
import ir.tazhadpay.core.domain.DeviceItemModel
import ir.tazhadpay.core.domain.MerchantApiKeyModel
import ir.tazhadpay.core.domain.MerchantMembershipModel
import ir.tazhadpay.core.domain.MerchantPortalDashboardModel
import ir.tazhadpay.core.domain.MerchantUserModel
import ir.tazhadpay.core.domain.MessageFilterQuery
import ir.tazhadpay.core.domain.MessageProcessingStatus
import ir.tazhadpay.core.domain.OperationalHealthSummary
import ir.tazhadpay.core.domain.OrderSummaryItem
import ir.tazhadpay.core.domain.OwnerOverviewModel
import ir.tazhadpay.core.domain.PaymentLinkSummaryItem
import ir.tazhadpay.core.domain.PaymentMethodBreakdown
import ir.tazhadpay.core.domain.SettlementRowModel
import ir.tazhadpay.core.domain.StoreDetailBundle
import ir.tazhadpay.core.domain.StoreSummaryItem
import ir.tazhadpay.core.domain.TotpSetupModel
import ir.tazhadpay.core.domain.WalletNetworkItem
import ir.tazhadpay.core.domain.WalletsOverviewModel
import ir.tazhadpay.core.domain.WebhookDeliveryModel
import ir.tazhadpay.core.domain.WebhookEndpointModel
import ir.tazhadpay.core.format.PersianFormatters
import ir.tazhadpay.core.net.AdminDeviceDto
import ir.tazhadpay.core.net.ChangePasswordRequestDto
import ir.tazhadpay.core.net.CoreAuthApiService
import ir.tazhadpay.core.net.CreateCardRequestDto
import ir.tazhadpay.core.net.CreateDeviceRequestDto
import ir.tazhadpay.core.net.CreateMerchantRequestDto
import ir.tazhadpay.core.net.DynamicBaseUrlStore
import ir.tazhadpay.core.net.InboundMessageDto
import ir.tazhadpay.core.net.LoginRequestDto
import ir.tazhadpay.core.net.MerchantApiService
import ir.tazhadpay.core.net.OwnerApiService
import ir.tazhadpay.core.net.RefreshRequestDto
import ir.tazhadpay.core.net.UnmatchedIgnoreDto
import ir.tazhadpay.core.net.UnmatchedOrderConfirmDto
import ir.tazhadpay.core.net.UpdateCardRequestDto
import ir.tazhadpay.core.net.UpdateCardSharesRequestDto
import ir.tazhadpay.core.net.UpdateMerchantRequestDto
import ir.tazhadpay.core.net.VerifyTotpRequestDto
import ir.tazhadpay.core.security.SecureSessionStore
import ir.tazhadpay.core.ui.AuditTimelineStep
import ir.tazhadpay.core.ui.ChartPoint
import ir.tazhadpay.core.ui.PeriodPreset
import ir.tazhadpay.core.ui.TazhadTone
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.io.IOException
import javax.inject.Inject
import javax.inject.Singleton

sealed interface RepoResult<out T> {
    data class Success<T>(val value: T, val partialNotice: String? = null) : RepoResult<T>
    data class Error(
        val message: String,
        val isOffline: Boolean = false,
        val isSessionExpired: Boolean = false,
        val isPermissionDenied: Boolean = false,
        val code: Int? = null,
    ) : RepoResult<Nothing>
}

enum class AppMode {
    LIVE,
    DESIGN_PREVIEW,
}

@Singleton
class AppSessionCoordinator @Inject constructor(
    private val sessionStore: SecureSessionStore,
    private val baseUrlStore: DynamicBaseUrlStore,
) {
    private val mutableMode = MutableStateFlow(AppMode.LIVE)
    val mode: StateFlow<AppMode> = mutableMode.asStateFlow()

    private val mutablePreviewRole = MutableStateFlow(AppRole.OWNER)
    val previewRole: StateFlow<AppRole> = mutablePreviewRole.asStateFlow()

    private val mutablePreviewUser = MutableStateFlow<AuthUserModel?>(null)
    val previewUser: StateFlow<AuthUserModel?> = mutablePreviewUser.asStateFlow()

    fun setLiveMode(serverUrl: String) {
        if (serverUrl.isNotBlank()) {
            baseUrlStore.baseUrl = serverUrl.trim().trimEnd('/')
        }
        mutableMode.value = AppMode.LIVE
        mutablePreviewUser.value = null
    }

    fun enterDesignPreview(role: AppRole, email: String = "preview@tazhadpay.ir") {
        mutablePreviewRole.value = role
        mutablePreviewUser.value = AuthUserModel(
            id = "preview-user-${role.wire}",
            email = email,
            role = role,
            totpEnabled = true,
            mustChangePassword = false,
            totpRequired = false,
            requiresSecuritySetup = false,
            memberships = listOf(
                MerchantMembershipModel("m-ava", "فروشگاه نمونه آوا", role),
                MerchantMembershipModel("m-pars", "دیجیتال استور پارس", role),
            ),
            tenancyMode = "multi",
        )
        mutableMode.value = AppMode.DESIGN_PREVIEW
    }

    fun exitToLogin() {
        sessionStore.clearSession()
        mutablePreviewUser.value = null
        mutableMode.value = AppMode.LIVE
    }
}

interface AuthRepository {
    suspend fun login(email: String, password: String, totpCode: String?, rememberMe: Boolean): RepoResult<AuthUserModel>
    suspend fun loadMe(): RepoResult<AuthUserModel>
    suspend fun changePassword(currentPassword: String, newPassword: String): RepoResult<Unit>
    suspend fun setupTotp(): RepoResult<TotpSetupModel>
    suspend fun verifyTotp(code: String): RepoResult<Unit>
    suspend fun logout(): RepoResult<Unit>
    suspend fun logoutAll(): RepoResult<Unit>
}

interface OwnerOperationsRepository {
    suspend fun getOverview(preset: PeriodPreset, fromIso: String? = null, toIso: String? = null): RepoResult<OwnerOverviewModel>
    suspend fun listMessages(filter: MessageFilterQuery): RepoResult<List<BankMessageItem>>
    suspend fun getRawMessage(id: String): RepoResult<BankMessageItem>
    suspend fun replayMessage(id: String): RepoResult<Unit>
    suspend fun confirmMessageToOrder(inboundId: String, orderId: String): RepoResult<Unit>
    suspend fun ignoreMessage(inboundId: String, reason: String?): RepoResult<Unit>
    suspend fun listStores(search: String? = null): RepoResult<List<StoreSummaryItem>>
    suspend fun createStore(name: String, slug: String, webhookUrl: String?): RepoResult<StoreSummaryItem>
    suspend fun updateStore(merchantId: String, name: String, webhookUrl: String?, active: Boolean): RepoResult<Unit>
    suspend fun setStoreStatus(merchantId: String, active: Boolean): RepoResult<Unit>
    suspend fun softDeleteStore(merchantId: String): RepoResult<Unit>
    suspend fun configureWebhook(merchantId: String, webhookUrl: String, rotateSecret: Boolean): RepoResult<String?>
    suspend fun rotateWebhookSecret(merchantId: String): RepoResult<String>
    suspend fun getStoreDetail(merchantId: String): RepoResult<StoreDetailBundle>
    suspend fun listBankAccounts(): RepoResult<List<BankAccountItem>>
    suspend fun createBankAccount(merchantId: String, bankCode: String, cardNumber: String, sheba: String, accountNumber: String?, ownerName: String): RepoResult<BankAccountItem>
    suspend fun updateBankAccount(merchantId: String, cardId: String, ownerName: String?, sheba: String?, accountNumber: String?, active: Boolean?): RepoResult<BankAccountItem>
    suspend fun updateCardShares(merchantId: String, cardId: String, targetMerchantIds: List<String>): RepoResult<Unit>
    suspend fun softDeleteBankAccount(merchantId: String, cardId: String): RepoResult<Unit>
    suspend fun listDevices(merchantId: String? = null): RepoResult<List<DeviceItemModel>>
    suspend fun generatePairingCode(merchantId: String, cardId: String, label: String, simLabel: String?): RepoResult<String>
    suspend fun rePairDevice(deviceId: String): RepoResult<String>
    suspend fun toggleDevice(deviceId: String, enable: Boolean): RepoResult<Unit>
    suspend fun listWallets(): RepoResult<WalletsOverviewModel>
    suspend fun addWallet(assetSymbol: String, networkName: String, networkCode: String, fullAddress: String, assignedStoreName: String?, confirmations: Int, notes: String?): RepoResult<WalletNetworkItem>
    suspend fun toggleWallet(walletId: String, active: Boolean): RepoResult<Unit>
    suspend fun getAccountingOverview(preset: PeriodPreset, fromIso: String? = null, toIso: String? = null): RepoResult<AccountingOverviewModel>
    suspend fun approveSettlementReview(merchantId: String): RepoResult<Unit>
    suspend fun listOrders(merchantId: String? = null): RepoResult<List<OrderSummaryItem>>
    suspend fun confirmOrderReview(orderId: String): RepoResult<Unit>
    suspend fun cancelOrder(orderId: String): RepoResult<Unit>
    suspend fun listAlerts(): RepoResult<List<AlertModel>>
    suspend fun acknowledgeAlert(alertId: String): RepoResult<Unit>
    suspend fun listAuditLogs(merchantId: String? = null): RepoResult<List<AuditRecordModel>>
    suspend fun getIntegrationStatus(): RepoResult<ApiIntegrationStatusModel>
}

interface MerchantPortalRepository {
    suspend fun getDashboard(days: Int = 30): RepoResult<MerchantPortalDashboardModel>
    suspend fun listOwnOrders(status: String? = null): RepoResult<List<OrderSummaryItem>>
    suspend fun listOwnCards(): RepoResult<List<BankAccountItem>>
    suspend fun listOwnDevices(): RepoResult<List<DeviceItemModel>>
    suspend fun listOwnMessages(): RepoResult<List<BankMessageItem>>
    suspend fun listOwnUnmatched(): RepoResult<List<BankMessageItem>>
    suspend fun confirmOwnUnmatched(inboundId: String, orderId: String): RepoResult<Unit>
    suspend fun listOwnWebhooks(): RepoResult<Pair<List<WebhookEndpointModel>, List<WebhookDeliveryModel>>>
    suspend fun listOwnApiKeys(): RepoResult<List<MerchantApiKeyModel>>
}

@Singleton
class HybridAuthRepository @Inject constructor(
    private val authApi: CoreAuthApiService,
    private val sessionStore: SecureSessionStore,
    private val coordinator: AppSessionCoordinator,
) : AuthRepository {
    override suspend fun login(
        email: String,
        password: String,
        totpCode: String?,
        rememberMe: Boolean,
    ): RepoResult<AuthUserModel> {
        if (coordinator.mode.value == AppMode.DESIGN_PREVIEW) {
            return RepoResult.Success(coordinator.previewUser.value ?: PreviewFixtures.ownerUser)
        }
        return safeCall {
            val res = authApi.login(LoginRequestDto(email.trim(), password, rememberMe, totpCode?.takeIf { it.isNotBlank() }))
            val body = res.body()
            if (!res.isSuccessful || body == null) {
                return@safeCall mapHttpError<AuthUserModel>(res.code(), res.errorBody()?.string())
            }
            sessionStore.saveTokens(
                accessToken = body.accessToken,
                refreshToken = body.refreshToken,
                userId = body.user.id,
                email = body.user.email,
                userRole = body.user.role ?: body.memberships.firstOrNull()?.role ?: "support",
            )
            RepoResult.Success(
                AuthUserModel(
                    id = body.user.id,
                    email = body.user.email,
                    role = resolveRole(body.user.role, body.memberships.map { AppRole.fromWire(it.role) }),
                    totpEnabled = body.user.totpEnabled,
                    mustChangePassword = body.user.mustChangePassword,
                    totpRequired = body.user.totpRequired,
                    requiresSecuritySetup = body.requiresSecuritySetup,
                    memberships = body.memberships.map { MerchantMembershipModel(it.merchantId, it.merchantName, AppRole.fromWire(it.role)) },
                    tenancyMode = "multi",
                ),
            )
        }
    }

    override suspend fun loadMe(): RepoResult<AuthUserModel> {
        if (coordinator.mode.value == AppMode.DESIGN_PREVIEW) {
            return RepoResult.Success(coordinator.previewUser.value ?: PreviewFixtures.ownerUser)
        }
        return safeCall {
            val res = authApi.me()
            val body = res.body()
            if (!res.isSuccessful || body == null) {
                return@safeCall mapHttpError<AuthUserModel>(res.code(), res.errorBody()?.string())
            }
            RepoResult.Success(
                AuthUserModel(
                    id = body.user.id,
                    email = body.user.email,
                    role = resolveRole(body.user.role, body.memberships.map { AppRole.fromWire(it.role) }),
                    totpEnabled = body.user.totpEnabled,
                    mustChangePassword = body.user.mustChangePassword,
                    totpRequired = body.user.totpRequired,
                    requiresSecuritySetup = body.requiresSecuritySetup,
                    memberships = body.memberships.map { MerchantMembershipModel(it.merchantId, it.merchantName, AppRole.fromWire(it.role)) },
                    tenancyMode = body.tenancyMode,
                ),
            )
        }
    }

    override suspend fun changePassword(currentPassword: String, newPassword: String): RepoResult<Unit> {
        if (coordinator.mode.value == AppMode.DESIGN_PREVIEW) return RepoResult.Success(Unit)
        return safeCall {
            val res = authApi.changePassword(ChangePasswordRequestDto(currentPassword, newPassword))
            if (res.isSuccessful) RepoResult.Success(Unit) else mapHttpError(res.code(), res.errorBody()?.string())
        }
    }

    override suspend fun setupTotp(): RepoResult<TotpSetupModel> {
        if (coordinator.mode.value == AppMode.DESIGN_PREVIEW) {
            return RepoResult.Success(
                TotpSetupModel(
                    secretMasked = "JBSW••••P3XP",
                    secretRaw = "JBSWY3DPEHPK3PXP",
                    otpAuthUri = "otpauth://totp/TazhadPAY:preview@tazhadpay.ir?secret=JBSWY3DPEHPK3PXP",
                ),
            )
        }
        return safeCall {
            val res = authApi.setupTotp()
            val body = res.body()
            if (res.isSuccessful && body != null) {
                RepoResult.Success(TotpSetupModel(PersianFormatters.maskSecret(body.secret), body.secret, body.otpAuthUrl))
            } else {
                mapHttpError(res.code(), res.errorBody()?.string())
            }
        }
    }

    override suspend fun verifyTotp(code: String): RepoResult<Unit> {
        if (coordinator.mode.value == AppMode.DESIGN_PREVIEW) return RepoResult.Success(Unit)
        return safeCall {
            val res = authApi.verifyTotp(VerifyTotpRequestDto(code))
            if (res.isSuccessful) RepoResult.Success(Unit) else mapHttpError(res.code(), res.errorBody()?.string())
        }
    }

    override suspend fun logout(): RepoResult<Unit> {
        val refresh = sessionStore.readSession().refreshToken
        if (coordinator.mode.value == AppMode.LIVE && refresh.isNotBlank()) {
            runCatching { authApi.logout(RefreshRequestDto(refresh)) }
        }
        coordinator.exitToLogin()
        return RepoResult.Success(Unit)
    }

    override suspend fun logoutAll(): RepoResult<Unit> {
        if (coordinator.mode.value == AppMode.LIVE) {
            runCatching { authApi.logoutAll() }
        }
        coordinator.exitToLogin()
        return RepoResult.Success(Unit)
    }

    private fun resolveRole(userRole: String?, membershipRoles: List<AppRole>): AppRole {
        if (userRole == "merchant") return AppRole.MERCHANT
        return when {
            membershipRoles.contains(AppRole.OWNER) -> AppRole.OWNER
            membershipRoles.contains(AppRole.ADMIN) -> AppRole.ADMIN
            membershipRoles.contains(AppRole.SUPPORT) -> AppRole.SUPPORT
            userRole == "owner" -> AppRole.OWNER
            else -> AppRole.UNKNOWN
        }
    }
}

@Singleton
class HybridOwnerOperationsRepository @Inject constructor(
    private val api: OwnerApiService,
    private val coordinator: AppSessionCoordinator,
) : OwnerOperationsRepository {
    private val preview: OwnerOperationsRepository = PreviewOwnerOperationsRepository()

    private fun isPreview(): Boolean = coordinator.mode.value == AppMode.DESIGN_PREVIEW

    override suspend fun getOverview(preset: PeriodPreset, fromIso: String?, toIso: String?): RepoResult<OwnerOverviewModel> {
        if (isPreview()) return preview.getOverview(preset, fromIso, toIso)
        return safeCall {
            val summaryRes = api.getOrdersSummary()
            if (!summaryRes.isSuccessful || summaryRes.body() == null) {
                return@safeCall mapHttpError(summaryRes.code(), summaryRes.errorBody()?.string())
            }
            val s = summaryRes.body()!!
            val merchantsRes = runCatching { api.listMerchants(limit = 50) }.getOrNull()?.body()
            val salesRes = runCatching {
                api.compareSales(days = if (preset == PeriodPreset.CUSTOM) null else preset.days, fromIso = fromIso, toIso = toIso)
            }.getOrNull()?.body()
            val settlementRes = runCatching { api.getSettlement(fromIso = fromIso, toIso = toIso) }.getOrNull()?.body()
            val alertsRes = runCatching { api.listAlerts(limit = 30) }.getOrNull()?.body()

            val merchants = merchantsRes?.items.orEmpty()
            val storesById = salesRes?.shops.orEmpty().associateBy { it.merchantId }
            val topStores = merchants.map { m ->
                val sp = storesById[m.id]
                StoreSummaryItem(
                    id = m.id,
                    name = m.name,
                    slug = m.slug,
                    ownerEmail = null,
                    status = m.status,
                    salesTodayRial = sp?.grossRial ?: 0L,
                    salesPeriodRial = sp?.grossRial ?: 0L,
                    successfulPaymentsCount = sp?.paidCount ?: 0,
                    averagePaymentRial = sp?.averageRial ?: 0L,
                    pendingOrderCount = 0,
                    unmatchedCount = 0,
                    cardsCount = sp?.byCard?.size ?: 0,
                    devicesCount = 0,
                    activeDevicesCount = 0,
                    lastActivityIso = sp?.lastPaidAt ?: m.updatedAt,
                    webhookUrl = m.webhookUrl,
                    webhookHealthy = m.webhookUrl != null,
                    failedWebhooks24h = 0,
                    settlementBalanceRial = settlementRes?.items?.firstOrNull { it.merchantId == m.id }?.netRial ?: 0L,
                    planNameFa = settlementRes?.items?.firstOrNull { it.merchantId == m.id }?.planDisplayNameFa ?: "پایه",
                    feePercent = settlementRes?.items?.firstOrNull { it.merchantId == m.id }?.feePercent ?: "0",
                )
            }.sortedByDescending { it.salesPeriodRial }

            val unstableDevices = (s.totalDevicesCount - s.onlineDevicesCount).coerceAtLeast(0)
            val criticalCount = alertsRes?.items?.count { it.severity == "critical" && it.readAt == null } ?: 0
            RepoResult.Success(
                OwnerOverviewModel(
                    periodPreset = preset,
                    totalSalesTodayRial = s.todayPaidTotalRial,
                    successfulPaymentsToday = s.todayPaidCount,
                    totalSalesPeriodRial = salesRes?.totals?.grossRial ?: s.paidTotalRial,
                    activeStoresCount = merchants.count { it.status == "active" },
                    activeBankAccountsCount = topStores.sumOf { it.cardsCount },
                    pendingOrdersCount = s.pendingCount,
                    unmatchedMessagesCount = s.unmatchedCount,
                    failedWebhooksCount = s.failedWebhooksCount,
                    unstableDevicesCount = unstableDevices,
                    availableSettlementRial = settlementRes?.totals?.netRial ?: 0L,
                    criticalAlertsCount = criticalCount,
                    salesTrend = s.revenueSeries30d.takeLast(14).map {
                        ChartPoint(PersianFormatters.formatJalaliDay(it.dateIso).takeLast(5), it.paidTotalRial)
                    },
                    topStores = topStores.take(5),
                    health = OperationalHealthSummary(
                        onlineDevices = s.onlineDevicesCount,
                        offlineDevices = unstableDevices,
                        delayedSyncDevices = 0,
                        failedWebhooks = s.failedWebhooksCount,
                        messagesWaitingReview = s.unmatchedCount,
                    ),
                    missingServerMetricsNote = "رقم «خالص تسویه» از گزارش محاسباتی کارمزد است؛ شمارش تفکیکی کارت‌های فعال سراسر پلتفرم در یک اندپوینت تجمیعی سرور نیاز به تکمیل دارد.",
                    recentTransactions = runCatching { api.listOrders(limit = 5).body()?.items }.getOrNull().orEmpty().map {
                        OrderSummaryItem(
                            id = it.id,
                            merchantId = it.merchantId,
                            storeName = it.merchantName ?: "فروشگاه",
                            orderRef = it.merchantOrderRef,
                            baseAmountRial = it.baseAmountRial,
                            totalAmountRial = it.totalAmountRial,
                            uniqueCode = it.code,
                            status = it.status,
                            paymentMethod = "کارت‌به‌کارت",
                            maskedCard = it.cardNumberMasked,
                            bankCode = it.bankCode,
                            createdAtIso = it.reservedAt,
                            paidAtIso = it.paidAt,
                            expiresAtIso = it.expiresAt,
                        )
                    },
                ),
            )
        }
    }

    override suspend fun listMessages(filter: MessageFilterQuery): RepoResult<List<BankMessageItem>> {
        if (isPreview()) return preview.listMessages(filter)
        return safeCall {
            val statusParam = when (filter.status) {
                MessageProcessingStatus.MATCHED -> "matched"
                MessageProcessingStatus.NEEDS_REVIEW -> "unmatched"
                MessageProcessingStatus.INVALID -> "invalid"
                MessageProcessingStatus.IGNORED -> "ignored"
                MessageProcessingStatus.REVERSED -> "reversed"
                MessageProcessingStatus.NEW -> "new"
                else -> if (filter.onlyUnmatched) "unmatched" else null
            }
            val res = api.listInbound(
                merchantId = filter.storeId,
                matchStatus = statusParam,
                search = filter.search.trim().ifBlank { null },
            )
            val body = res.body()
            if (!res.isSuccessful || body == null) {
                return@safeCall mapHttpError(res.code(), res.errorBody()?.string())
            }
            val stores = runCatching { api.listMerchants(limit = 50).body()?.items }.getOrNull().orEmpty().associateBy { it.id }
            val mapped = body.items.map { dto ->
                mapInbound(dto, stores[dto.merchantId]?.name)
            }.filter { item ->
                val matchesBank = filter.bankCode.isNullOrBlank() || item.bankCode.equals(filter.bankCode, ignoreCase = true)
                val matchesDevice = filter.deviceId.isNullOrBlank() || item.deviceId == filter.deviceId
                val matchesMin = filter.minAmountRial == null || (item.amountRial ?: 0L) >= filter.minAmountRial
                val matchesMax = filter.maxAmountRial == null || (item.amountRial ?: 0L) <= filter.maxAmountRial
                val matchesCard = filter.cardOrAccountQuery.isBlank() || item.maskedCardOrAccount.contains(filter.cardOrAccountQuery, ignoreCase = true)
                val matchesDup = !filter.onlyDuplicates || item.isDuplicate
                val matchesFailed = !filter.onlyFailed || item.status == MessageProcessingStatus.FAILED || item.status == MessageProcessingStatus.INVALID
                matchesBank && matchesDevice && matchesMin && matchesMax && matchesCard && matchesDup && matchesFailed
            }
            RepoResult.Success(mapped)
        }
    }

    override suspend fun getRawMessage(id: String): RepoResult<BankMessageItem> {
        if (isPreview()) return preview.getRawMessage(id)
        return safeCall {
            val res = api.getInboundRaw(id)
            val dto = res.body()
            if (!res.isSuccessful || dto == null) {
                return@safeCall mapHttpError(res.code(), res.errorBody()?.string())
            }
            RepoResult.Success(mapInbound(dto, null))
        }
    }

    override suspend fun replayMessage(id: String): RepoResult<Unit> {
        if (isPreview()) return RepoResult.Success(Unit)
        return safeCall {
            val res = api.replayInbound(id)
            if (res.isSuccessful) RepoResult.Success(Unit) else mapHttpError(res.code(), res.errorBody()?.string())
        }
    }

    override suspend fun confirmMessageToOrder(inboundId: String, orderId: String): RepoResult<Unit> {
        if (isPreview()) return RepoResult.Success(Unit)
        return safeCall {
            val res = api.confirmUnmatched(inboundId, UnmatchedOrderConfirmDto(orderId))
            if (res.isSuccessful) RepoResult.Success(Unit) else mapHttpError(res.code(), res.errorBody()?.string())
        }
    }

    override suspend fun ignoreMessage(inboundId: String, reason: String?): RepoResult<Unit> {
        if (isPreview()) return RepoResult.Success(Unit)
        return safeCall {
            val res = api.ignoreUnmatched(inboundId, UnmatchedIgnoreDto(reason?.takeIf { it.isNotBlank() }))
            if (res.isSuccessful) RepoResult.Success(Unit) else mapHttpError(res.code(), res.errorBody()?.string())
        }
    }

    override suspend fun listStores(search: String?): RepoResult<List<StoreSummaryItem>> {
        if (isPreview()) return preview.listStores(search)
        return safeCall {
            val res = api.listMerchants(search = search?.takeIf { it.isNotBlank() }, limit = 50)
            val body = res.body()
            if (!res.isSuccessful || body == null) return@safeCall mapHttpError(res.code(), res.errorBody()?.string())
            val sales = runCatching { api.compareSales(days = 30).body()?.shops }.getOrNull().orEmpty().associateBy { it.merchantId }
            val settlement = runCatching { api.getSettlement().body()?.items }.getOrNull().orEmpty().associateBy { it.merchantId }
            val devices = runCatching { api.listDevices(limit = 100).body()?.items }.getOrNull().orEmpty().groupBy { it.merchantId }
            val list = body.items.map { m ->
                val sp = sales[m.id]
                val st = settlement[m.id]
                val devs = devices[m.id].orEmpty()
                StoreSummaryItem(
                    id = m.id,
                    name = m.name,
                    slug = m.slug,
                    ownerEmail = null,
                    status = m.status,
                    salesTodayRial = sp?.grossRial ?: 0L,
                    salesPeriodRial = sp?.grossRial ?: 0L,
                    successfulPaymentsCount = sp?.paidCount ?: 0,
                    averagePaymentRial = sp?.averageRial ?: 0L,
                    pendingOrderCount = 0,
                    unmatchedCount = st?.paidReviewCount ?: 0,
                    cardsCount = sp?.byCard?.size ?: 0,
                    devicesCount = devs.size,
                    activeDevicesCount = devs.count { it.healthStatus == "online" },
                    lastActivityIso = sp?.lastPaidAt ?: m.updatedAt,
                    webhookUrl = m.webhookUrl,
                    webhookHealthy = m.webhookUrl != null,
                    failedWebhooks24h = 0,
                    settlementBalanceRial = st?.netRial ?: 0L,
                    planNameFa = st?.planDisplayNameFa ?: "پایه",
                    feePercent = st?.feePercent ?: "0",
                )
            }
            RepoResult.Success(list)
        }
    }

    override suspend fun createStore(name: String, slug: String, webhookUrl: String?): RepoResult<StoreSummaryItem> {
        if (isPreview()) return preview.createStore(name, slug, webhookUrl)
        return safeCall {
            val res = api.createMerchant(CreateMerchantRequestDto(name.trim(), slug.trim(), webhookUrl?.takeIf { it.isNotBlank() }))
            val m = res.body()
            if (!res.isSuccessful || m == null) return@safeCall mapHttpError(res.code(), res.errorBody()?.string())
            RepoResult.Success(
                StoreSummaryItem(
                    id = m.id,
                    name = m.name,
                    slug = m.slug,
                    ownerEmail = null,
                    status = m.status,
                    salesTodayRial = 0L,
                    salesPeriodRial = 0L,
                    successfulPaymentsCount = 0,
                    averagePaymentRial = 0L,
                    pendingOrderCount = 0,
                    unmatchedCount = 0,
                    cardsCount = 0,
                    devicesCount = 0,
                    activeDevicesCount = 0,
                    lastActivityIso = m.createdAt,
                    webhookUrl = m.webhookUrl,
                    webhookHealthy = true,
                    failedWebhooks24h = 0,
                    settlementBalanceRial = 0L,
                    planNameFa = "پایه",
                    feePercent = "0",
                ),
            )
        }
    }

    override suspend fun updateStore(merchantId: String, name: String, webhookUrl: String?, active: Boolean): RepoResult<Unit> {
        if (isPreview()) return preview.updateStore(merchantId, name, webhookUrl, active)
        return safeCall {
            val res = api.updateMerchant(
                merchantId,
                UpdateMerchantRequestDto(
                    name = name.trim(),
                    status = if (active) "active" else "suspended",
                    webhookUrl = webhookUrl?.trim(),
                ),
            )
            if (res.isSuccessful) RepoResult.Success(Unit) else mapHttpError(res.code(), res.errorBody()?.string())
        }
    }

    override suspend fun setStoreStatus(merchantId: String, active: Boolean): RepoResult<Unit> {
        if (isPreview()) return preview.setStoreStatus(merchantId, active)
        return safeCall {
            val res = if (active) api.activateMerchant(merchantId) else api.suspendMerchant(merchantId)
            if (res.isSuccessful) RepoResult.Success(Unit) else mapHttpError(res.code(), res.errorBody()?.string())
        }
    }

    override suspend fun softDeleteStore(merchantId: String): RepoResult<Unit> {
        if (isPreview()) return preview.softDeleteStore(merchantId)
        return safeCall {
            val res = api.softDeleteMerchant(merchantId)
            if (res.isSuccessful) RepoResult.Success(Unit) else mapHttpError(res.code(), res.errorBody()?.string())
        }
    }

    override suspend fun configureWebhook(merchantId: String, webhookUrl: String, rotateSecret: Boolean): RepoResult<String?> {
        if (isPreview()) return preview.configureWebhook(merchantId, webhookUrl, rotateSecret)
        return safeCall {
            val res = api.updateMerchant(
                merchantId,
                UpdateMerchantRequestDto(
                    webhookUrl = webhookUrl.trim(),
                    rotateWebhookSecret = if (rotateSecret) true else null,
                ),
            )
            val body = res.body()
            if (res.isSuccessful && body != null) {
                RepoResult.Success(if (rotateSecret) (body.webhookSecret ?: "کلید جدید صادر شد") else null)
            } else {
                mapHttpError(res.code(), res.errorBody()?.string())
            }
        }
    }

    override suspend fun rotateWebhookSecret(merchantId: String): RepoResult<String> {
        if (isPreview()) return preview.rotateWebhookSecret(merchantId)
        return safeCall {
            val res = api.updateMerchant(merchantId, UpdateMerchantRequestDto(rotateWebhookSecret = true))
            val body = res.body()
            if (res.isSuccessful && body != null) {
                RepoResult.Success(body.webhookSecret ?: "کلید جدید صادر شد (مقدار در پاسخ نبود)")
            } else {
                mapHttpError(res.code(), res.errorBody()?.string())
            }
        }
    }

    override suspend fun getStoreDetail(merchantId: String): RepoResult<StoreDetailBundle> {
        if (isPreview()) return preview.getStoreDetail(merchantId)
        return safeCall {
            val stores = (listStores().let { if (it is RepoResult.Success) it.value else emptyList() })
            val summary = stores.firstOrNull { it.id == merchantId }
                ?: return@safeCall RepoResult.Error("فروشگاه یافت نشد")
            val orders = runCatching { api.listOrders(merchantId = merchantId).body()?.items }.getOrNull().orEmpty().map {
                OrderSummaryItem(
                    id = it.id,
                    merchantId = it.merchantId,
                    storeName = summary.name,
                    orderRef = it.merchantOrderRef,
                    baseAmountRial = it.baseAmountRial,
                    totalAmountRial = it.totalAmountRial,
                    uniqueCode = it.code,
                    status = it.status,
                    paymentMethod = "کارت‌به‌کارت",
                    maskedCard = it.cardNumberMasked,
                    bankCode = it.bankCode,
                    createdAtIso = it.reservedAt,
                    paidAtIso = it.paidAt,
                    expiresAtIso = it.expiresAt,
                )
            }
            val cards = runCatching { api.listMerchantCards(merchantId).body()?.items }.getOrNull().orEmpty().map { c ->
                BankAccountItem(
                    id = c.id,
                    owningMerchantId = c.merchantId,
                    owningMerchantName = summary.name,
                    bankCode = c.bankCode,
                    bankNameFa = PersianFormatters.formatBankName(c.bankCode),
                    maskedCard = c.cardNumberMasked,
                    accountNumber = c.accountNumber,
                    maskedSheba = PersianFormatters.maskSheba(c.sheba),
                    fullSheba = c.sheba,
                    ownerName = c.ownerName,
                    active = c.status == "active",
                    sharedWithStores = c.sharedWith.map { it.merchantId to it.name },
                    associatedDevicesCount = 0,
                    latestMessageSummary = null,
                    lastActivityIso = c.updatedAt,
                )
            }
            val devices = runCatching { api.listDevices(merchantId = merchantId).body()?.items }.getOrNull().orEmpty().map { mapDevice(it, summary.name) }
            val messages = runCatching { api.listInbound(merchantId = merchantId).body()?.items }.getOrNull().orEmpty().map { mapInbound(it, summary.name) }
            val endpoints = runCatching { api.listWebhookEndpoints(merchantId = merchantId).body()?.items }.getOrNull().orEmpty().map {
                WebhookEndpointModel(it.id, it.merchantId, it.url, it.events, it.description, it.active, it.createdAt)
            }
            val deliveries = runCatching { api.listWebhookDeliveries(merchantId = merchantId).body()?.items }.getOrNull().orEmpty().map {
                WebhookDeliveryModel(it.id, it.merchantId, it.event, it.targetUrl, it.status, it.attempts, it.responseCode, it.lastError, it.createdAt, it.sentAt)
            }
            val users = runCatching { api.listMerchantUsers(merchantId).body()?.items }.getOrNull().orEmpty().map {
                MerchantUserModel(it.id, it.email, AppRole.fromWire(it.role), it.status, it.totpEnabled, it.createdAt)
            }
            val audits = runCatching { api.listAudit(merchantId = merchantId).body()?.items }.getOrNull().orEmpty().map {
                AuditRecordModel(it.id, it.actorUserId, it.merchantId, it.action, it.entity, it.entityId, "${it.entity}: ${it.action}", it.ip, it.createdAt)
            }
            RepoResult.Success(
                StoreDetailBundle(
                    summary = summary,
                    orders = orders,
                    cards = cards,
                    devices = devices,
                    messages = messages,
                    paymentLinks = emptyList(),
                    webhookEndpoints = endpoints,
                    webhookDeliveries = deliveries,
                    settlementRow = null,
                    users = users,
                    auditLogs = audits,
                ),
            )
        }
    }

    override suspend fun listBankAccounts(): RepoResult<List<BankAccountItem>> {
        if (isPreview()) return preview.listBankAccounts()
        return safeCall {
            val merchants = api.listMerchants(limit = 50).body()?.items.orEmpty()
            val allCards = mutableListOf<BankAccountItem>()
            for (m in merchants) {
                val res = runCatching { api.listMerchantCards(m.id).body()?.items }.getOrNull().orEmpty()
                res.forEach { c ->
                    allCards += BankAccountItem(
                        id = c.id,
                        owningMerchantId = c.merchantId,
                        owningMerchantName = m.name,
                        bankCode = c.bankCode,
                        bankNameFa = PersianFormatters.formatBankName(c.bankCode),
                        maskedCard = c.cardNumberMasked,
                        accountNumber = c.accountNumber,
                        maskedSheba = PersianFormatters.maskSheba(c.sheba),
                        fullSheba = c.sheba,
                        ownerName = c.ownerName,
                        active = c.status == "active",
                        sharedWithStores = c.sharedWith.map { it.merchantId to it.name },
                        associatedDevicesCount = 0,
                        latestMessageSummary = null,
                        lastActivityIso = c.updatedAt,
                    )
                }
            }
            RepoResult.Success(allCards.distinctBy { it.id })
        }
    }

    override suspend fun createBankAccount(
        merchantId: String,
        bankCode: String,
        cardNumber: String,
        sheba: String,
        accountNumber: String?,
        ownerName: String,
    ): RepoResult<BankAccountItem> {
        if (isPreview()) return preview.createBankAccount(merchantId, bankCode, cardNumber, sheba, accountNumber, ownerName)
        return safeCall {
            val res = api.createMerchantCard(
                merchantId,
                CreateCardRequestDto(bankCode, cardNumber, sheba, accountNumber, ownerName),
            )
            val c = res.body()
            if (!res.isSuccessful || c == null) return@safeCall mapHttpError(res.code(), res.errorBody()?.string())
            RepoResult.Success(
                BankAccountItem(
                    id = c.id,
                    owningMerchantId = c.merchantId,
                    owningMerchantName = "فروشگاه مالک",
                    bankCode = c.bankCode,
                    bankNameFa = PersianFormatters.formatBankName(c.bankCode),
                    maskedCard = c.cardNumberMasked,
                    accountNumber = c.accountNumber,
                    maskedSheba = PersianFormatters.maskSheba(c.sheba),
                    fullSheba = c.sheba,
                    ownerName = c.ownerName,
                    active = c.status == "active",
                    sharedWithStores = c.sharedWith.map { it.merchantId to it.name },
                    associatedDevicesCount = 0,
                    latestMessageSummary = null,
                    lastActivityIso = c.updatedAt,
                ),
            )
        }
    }

    override suspend fun updateBankAccount(
        merchantId: String,
        cardId: String,
        ownerName: String?,
        sheba: String?,
        accountNumber: String?,
        active: Boolean?,
    ): RepoResult<BankAccountItem> {
        if (isPreview()) return preview.updateBankAccount(merchantId, cardId, ownerName, sheba, accountNumber, active)
        return safeCall {
            val statusStr = active?.let { if (it) "active" else "inactive" }
            val res = api.updateMerchantCard(
                merchantId,
                cardId,
                UpdateCardRequestDto(ownerName = ownerName, sheba = sheba, accountNumber = accountNumber, status = statusStr),
            )
            val c = res.body()
            if (!res.isSuccessful || c == null) return@safeCall mapHttpError(res.code(), res.errorBody()?.string())
            RepoResult.Success(
                BankAccountItem(
                    id = c.id,
                    owningMerchantId = c.merchantId,
                    owningMerchantName = "فروشگاه مالک",
                    bankCode = c.bankCode,
                    bankNameFa = PersianFormatters.formatBankName(c.bankCode),
                    maskedCard = c.cardNumberMasked,
                    accountNumber = c.accountNumber,
                    maskedSheba = PersianFormatters.maskSheba(c.sheba),
                    fullSheba = c.sheba,
                    ownerName = c.ownerName,
                    active = c.status == "active",
                    sharedWithStores = c.sharedWith.map { it.merchantId to it.name },
                    associatedDevicesCount = 0,
                    latestMessageSummary = null,
                    lastActivityIso = c.updatedAt,
                ),
            )
        }
    }

    override suspend fun updateCardShares(merchantId: String, cardId: String, targetMerchantIds: List<String>): RepoResult<Unit> {
        if (isPreview()) return preview.updateCardShares(merchantId, cardId, targetMerchantIds)
        return safeCall {
            val res = api.updateCardShares(merchantId, cardId, UpdateCardSharesRequestDto(targetMerchantIds))
            if (res.isSuccessful) RepoResult.Success(Unit) else mapHttpError(res.code(), res.errorBody()?.string())
        }
    }

    override suspend fun softDeleteBankAccount(merchantId: String, cardId: String): RepoResult<Unit> {
        if (isPreview()) return preview.softDeleteBankAccount(merchantId, cardId)
        return safeCall {
            val res = api.deleteMerchantCard(merchantId, cardId)
            if (res.isSuccessful) RepoResult.Success(Unit) else mapHttpError(res.code(), res.errorBody()?.string())
        }
    }

    override suspend fun listDevices(merchantId: String?): RepoResult<List<DeviceItemModel>> {
        if (isPreview()) return preview.listDevices(merchantId)
        return safeCall {
            val res = api.listDevices(merchantId = merchantId)
            val body = res.body()
            if (!res.isSuccessful || body == null) return@safeCall mapHttpError(res.code(), res.errorBody()?.string())
            RepoResult.Success(body.items.map { mapDevice(it, it.merchantName ?: "فروشگاه") })
        }
    }

    override suspend fun generatePairingCode(merchantId: String, cardId: String, label: String, simLabel: String?): RepoResult<String> {
        if (isPreview()) return preview.generatePairingCode(merchantId, cardId, label, simLabel)
        return safeCall {
            val res = api.createDevice(merchantId, CreateDeviceRequestDto(cardId, label, simLabel))
            val body = res.body()
            if (res.isSuccessful && body != null) {
                RepoResult.Success(body.pairingCode ?: "کد صادر شد")
            } else {
                mapHttpError(res.code(), res.errorBody()?.string())
            }
        }
    }

    override suspend fun rePairDevice(deviceId: String): RepoResult<String> {
        if (isPreview()) return preview.rePairDevice(deviceId)
        return safeCall {
            val res = api.rePairDevice(deviceId)
            val body = res.body()
            if (res.isSuccessful && body != null) {
                RepoResult.Success(body.pairingCode ?: "کد صادر شد")
            } else {
                mapHttpError(res.code(), res.errorBody()?.string())
            }
        }
    }

    override suspend fun toggleDevice(deviceId: String, enable: Boolean): RepoResult<Unit> {
        if (isPreview()) return preview.toggleDevice(deviceId, enable)
        return safeCall {
            val res = if (enable) api.enableDevice(deviceId) else api.disableDevice(deviceId)
            if (res.isSuccessful) RepoResult.Success(Unit) else mapHttpError(res.code(), res.errorBody()?.string())
        }
    }

    override suspend fun listWallets(): RepoResult<WalletsOverviewModel> {
        if (isPreview()) return preview.listWallets()
        return RepoResult.Success(
            WalletsOverviewModel(
                totalEstimatedRial = 0L,
                activeNetworksCount = 0,
                networks = emptyList(),
                serverGapNote = "اندپوینت اختصاصی مدیریت کیف پول‌ها و شبکه‌های رمزارزی هنوز در سرویس API فعال نشده است.",
            ),
        )
    }

    override suspend fun addWallet(
        assetSymbol: String,
        networkName: String,
        networkCode: String,
        fullAddress: String,
        assignedStoreName: String?,
        confirmations: Int,
        notes: String?,
    ): RepoResult<WalletNetworkItem> {
        if (isPreview()) return preview.addWallet(assetSymbol, networkName, networkCode, fullAddress, assignedStoreName, confirmations, notes)
        return RepoResult.Error("افزودن کیف پول رمزارزی نیازمند فعال‌سازی اندپوینت اختصاصی کیف پول در بک‌اند است.")
    }

    override suspend fun toggleWallet(walletId: String, active: Boolean): RepoResult<Unit> {
        if (isPreview()) return preview.toggleWallet(walletId, active)
        return RepoResult.Error("تغییر وضعیت کیف پول نیازمند فعال‌سازی اندپوینت اختصاصی کیف پول در بک‌اند است.")
    }

    override suspend fun getAccountingOverview(preset: PeriodPreset, fromIso: String?, toIso: String?): RepoResult<AccountingOverviewModel> {
        if (isPreview()) return preview.getAccountingOverview(preset, fromIso, toIso)
        return safeCall {
            val sales = api.compareSales(days = if (preset == PeriodPreset.CUSTOM) null else preset.days, fromIso = fromIso, toIso = toIso).body()
            val settlement = api.getSettlement(fromIso = fromIso, toIso = toIso).body()
            val stores = (listStores().let { if (it is RepoResult.Success) it.value else emptyList() })
            val cardRows = sales?.shops.orEmpty().flatMap { s ->
                s.byCard.map { c ->
                    BankSalesBreakdown(c.bankCode, PersianFormatters.formatBankName(c.bankCode), c.cardNumberMasked, c.paidCount, c.grossRial)
                }
            }
            val dayRows = sales?.shops.orEmpty().flatMap { it.byDay }
                .groupBy { it.day }
                .map { (day, list) -> ChartPoint(PersianFormatters.formatJalaliDay(day).takeLast(5), list.sumOf { it.grossRial }) }

            RepoResult.Success(
                AccountingOverviewModel(
                    periodLabel = preset.labelFa,
                    grossSalesRial = sales?.totals?.grossRial ?: settlement?.totals?.grossRial ?: 0L,
                    successfulPaymentsCount = sales?.totals?.paidCount ?: settlement?.totals?.paidCount ?: 0,
                    reversedPaymentsCount = sales?.totals?.reversedCount ?: 0,
                    reversedRial = sales?.totals?.reversedRial ?: 0L,
                    failedPaymentsCount = null,
                    failedRial = null,
                    feesRial = settlement?.totals?.feeRial ?: 0L,
                    netRial = settlement?.totals?.netRial ?: 0L,
                    availableSettlementRial = settlement?.totals?.netRial ?: 0L,
                    pendingSettlementRial = settlement?.items?.sumOf { it.paidReviewRial } ?: 0L,
                    byStore = stores,
                    byBankAccount = cardRows,
                    byPaymentMethod = listOf(
                        PaymentMethodBreakdown("انتقال کارت‌به‌کارت تاییدشده", sales?.totals?.paidCount ?: 0, sales?.totals?.grossRial ?: 0L),
                    ),
                    byDay = dayRows,
                    csvExportAllowed = true,
                ),
            )
        }
    }

    override suspend fun approveSettlementReview(merchantId: String): RepoResult<Unit> {
        if (isPreview()) return preview.approveSettlementReview(merchantId)
        return safeCall {
            val res = api.listOrders(merchantId = merchantId, status = "paid_review")
            val reviewOrders = res.body()?.items.orEmpty()
            if (reviewOrders.isEmpty()) {
                return@safeCall RepoResult.Error("درخواست تسویه مستقیم در سرور وجود ندارد و هیچ سفارش نیازمند بازبینی برای این فروشگاه باز نیست.")
            }
            for (o in reviewOrders) {
                api.confirmReviewOrder(o.id)
            }
            RepoResult.Success(Unit)
        }
    }

    override suspend fun listOrders(merchantId: String?): RepoResult<List<OrderSummaryItem>> {
        if (isPreview()) return preview.listOrders(merchantId)
        return safeCall {
            val res = api.listOrders(merchantId = merchantId)
            val body = res.body()
            if (!res.isSuccessful || body == null) return@safeCall mapHttpError(res.code(), res.errorBody()?.string())
            RepoResult.Success(
                body.items.map {
                    OrderSummaryItem(
                        id = it.id,
                        merchantId = it.merchantId,
                        storeName = it.merchantName ?: "فروشگاه",
                        orderRef = it.merchantOrderRef,
                        baseAmountRial = it.baseAmountRial,
                        totalAmountRial = it.totalAmountRial,
                        uniqueCode = it.code,
                        status = it.status,
                        paymentMethod = "کارت‌به‌کارت",
                        maskedCard = it.cardNumberMasked,
                        bankCode = it.bankCode,
                        createdAtIso = it.reservedAt,
                        paidAtIso = it.paidAt,
                        expiresAtIso = it.expiresAt,
                    )
                },
            )
        }
    }

    override suspend fun confirmOrderReview(orderId: String): RepoResult<Unit> {
        if (isPreview()) return preview.confirmOrderReview(orderId)
        return safeCall {
            val res = api.confirmReviewOrder(orderId)
            if (res.isSuccessful) RepoResult.Success(Unit) else mapHttpError(res.code(), res.errorBody()?.string())
        }
    }

    override suspend fun cancelOrder(orderId: String): RepoResult<Unit> {
        if (isPreview()) return preview.cancelOrder(orderId)
        return safeCall {
            val res = api.cancelOrder(orderId)
            if (res.isSuccessful) RepoResult.Success(Unit) else mapHttpError(res.code(), res.errorBody()?.string())
        }
    }

    override suspend fun listAlerts(): RepoResult<List<AlertModel>> {
        if (isPreview()) return preview.listAlerts()
        return safeCall {
            val res = api.listAlerts()
            val body = res.body()
            if (!res.isSuccessful || body == null) return@safeCall mapHttpError(res.code(), res.errorBody()?.string())
            RepoResult.Success(
                body.items.map {
                    AlertModel(
                        id = it.id,
                        merchantId = it.merchantId,
                        storeName = null,
                        rule = it.rule,
                        severity = it.severity,
                        entityId = it.entityId,
                        title = it.title,
                        message = it.message,
                        acknowledged = it.readAt != null,
                        readAtIso = it.readAt,
                        createdAtIso = it.createdAt,
                        auditNote = null,
                    )
                },
            )
        }
    }

    override suspend fun acknowledgeAlert(alertId: String): RepoResult<Unit> {
        if (isPreview()) return preview.acknowledgeAlert(alertId)
        return safeCall {
            val res = api.markAlertRead(alertId)
            if (res.isSuccessful) RepoResult.Success(Unit) else mapHttpError(res.code(), res.errorBody()?.string())
        }
    }

    override suspend fun listAuditLogs(merchantId: String?): RepoResult<List<AuditRecordModel>> {
        if (isPreview()) return preview.listAuditLogs(merchantId)
        return safeCall {
            val res = api.listAudit(merchantId = merchantId)
            val body = res.body()
            if (!res.isSuccessful || body == null) return@safeCall mapHttpError(res.code(), res.errorBody()?.string())
            RepoResult.Success(
                body.items.map {
                    AuditRecordModel(it.id, it.actorUserId, it.merchantId, it.action, it.entity, it.entityId, "${it.entity}: ${it.action}", it.ip, it.createdAt)
                },
            )
        }
    }

    override suspend fun getIntegrationStatus(): RepoResult<ApiIntegrationStatusModel> {
        if (isPreview()) return preview.getIntegrationStatus()
        return safeCall {
            val ok = runCatching { api.healthz().isSuccessful }.getOrDefault(false)
            val endpoints = runCatching { api.listWebhookEndpoints().body()?.items }.getOrNull().orEmpty()
            val deliveries = runCatching { api.listWebhookDeliveries().body()?.items }.getOrNull().orEmpty()
            RepoResult.Success(
                ApiIntegrationStatusModel(
                    apiHealthy = ok,
                    apiReachableLabel = if (ok) "متصل و پاسخ‌گو" else "عدم پاسخ / خطا",
                    activePlansCount = 0,
                    loadedBankPatternsCount = 0,
                    pendingSenderProposalsCount = 0,
                    activeEndpointsCount = endpoints.count { it.active },
                    failedDeliveriesCount = deliveries.count { it.status == "failed" },
                ),
            )
        }
    }
}

@Singleton
class HybridMerchantPortalRepository @Inject constructor(
    private val api: MerchantApiService,
    private val coordinator: AppSessionCoordinator,
) : MerchantPortalRepository {
    private val preview: MerchantPortalRepository = PreviewMerchantPortalRepository()

    private fun isPreview(): Boolean = coordinator.mode.value == AppMode.DESIGN_PREVIEW

    override suspend fun getDashboard(days: Int): RepoResult<MerchantPortalDashboardModel> {
        if (isPreview()) return preview.getDashboard(days)
        return safeCall {
            val res = api.getSummary()
            val s = res.body()
            if (!res.isSuccessful || s == null) return@safeCall mapHttpError(res.code(), res.errorBody()?.string())
            val sales = runCatching { api.getSales(days).body() }.getOrNull()
            val shop = sales?.shops?.firstOrNull()
            RepoResult.Success(
                MerchantPortalDashboardModel(
                    storeName = shop?.merchantName ?: "فروشگاه شما",
                    salesTodayRial = s.todayPaidTotalRial,
                    paidCountToday = s.todayPaidCount,
                    periodSalesRial = shop?.grossRial ?: s.paidTotalRial,
                    pendingOrdersCount = s.pendingCount,
                    unmatchedCount = s.unmatchedCount,
                    paidReviewCount = 0,
                    activeCardsCount = shop?.byCard?.size ?: 0,
                    onlineDevicesCount = s.onlineDevicesCount,
                    totalDevicesCount = s.totalDevicesCount,
                    failedWebhooksCount = s.failedWebhooksCount,
                    availableSettlementEstimateRial = ((shop?.grossRial ?: s.paidTotalRial) - (shop?.feeRial ?: 0L)).coerceAtLeast(0L),
                    planNameFa = "پلن فعال پذیرنده",
                    feePercent = "مطابق قرارداد",
                    salesTrend = s.revenueSeries30d.takeLast(14).map {
                        ChartPoint(PersianFormatters.formatJalaliDay(it.dateIso).takeLast(5), it.paidTotalRial)
                    },
                ),
            )
        }
    }

    override suspend fun listOwnOrders(status: String?): RepoResult<List<OrderSummaryItem>> {
        if (isPreview()) return preview.listOwnOrders(status)
        return safeCall {
            val res = api.listOrders(status = status)
            val body = res.body()
            if (!res.isSuccessful || body == null) return@safeCall mapHttpError(res.code(), res.errorBody()?.string())
            RepoResult.Success(
                body.items.map {
                    OrderSummaryItem(
                        id = it.id,
                        merchantId = it.merchantId,
                        storeName = it.merchantName ?: "فروشگاه شما",
                        orderRef = it.merchantOrderRef,
                        baseAmountRial = it.baseAmountRial,
                        totalAmountRial = it.totalAmountRial,
                        uniqueCode = it.code,
                        status = it.status,
                        paymentMethod = "کارت‌به‌کارت",
                        maskedCard = it.cardNumberMasked,
                        bankCode = it.bankCode,
                        createdAtIso = it.reservedAt,
                        paidAtIso = it.paidAt,
                        expiresAtIso = it.expiresAt,
                    )
                },
            )
        }
    }

    override suspend fun listOwnCards(): RepoResult<List<BankAccountItem>> {
        if (isPreview()) return preview.listOwnCards()
        return safeCall {
            val res = api.listCards()
            val body = res.body()
            if (!res.isSuccessful || body == null) return@safeCall mapHttpError(res.code(), res.errorBody()?.string())
            RepoResult.Success(
                body.items.map { c ->
                    BankAccountItem(
                        id = c.id,
                        owningMerchantId = c.merchantId,
                        owningMerchantName = "فروشگاه شما",
                        bankCode = c.bankCode,
                        bankNameFa = PersianFormatters.formatBankName(c.bankCode),
                        maskedCard = c.cardNumberMasked,
                        accountNumber = c.accountNumber,
                        maskedSheba = PersianFormatters.maskSheba(c.sheba),
                        fullSheba = c.sheba,
                        ownerName = c.ownerName,
                        active = c.status == "active",
                        sharedWithStores = emptyList(),
                        associatedDevicesCount = 0,
                        latestMessageSummary = null,
                        lastActivityIso = c.updatedAt,
                    )
                },
            )
        }
    }

    override suspend fun listOwnDevices(): RepoResult<List<DeviceItemModel>> {
        if (isPreview()) return preview.listOwnDevices()
        return safeCall {
            val res = api.listDevices()
            val body = res.body()
            if (!res.isSuccessful || body == null) return@safeCall mapHttpError(res.code(), res.errorBody()?.string())
            RepoResult.Success(body.items.map { mapDevice(it, "فروشگاه شما") })
        }
    }

    override suspend fun listOwnMessages(): RepoResult<List<BankMessageItem>> {
        if (isPreview()) return preview.listOwnMessages()
        return safeCall {
            val res = api.listInbound()
            val body = res.body()
            if (!res.isSuccessful || body == null) return@safeCall mapHttpError(res.code(), res.errorBody()?.string())
            RepoResult.Success(body.items.map { mapInbound(it, "فروشگاه شما") })
        }
    }

    override suspend fun listOwnUnmatched(): RepoResult<List<BankMessageItem>> {
        if (isPreview()) return preview.listOwnUnmatched()
        return safeCall {
            val res = api.listUnmatched()
            val body = res.body()
            if (!res.isSuccessful || body == null) return@safeCall mapHttpError(res.code(), res.errorBody()?.string())
            RepoResult.Success(body.items.map { mapInbound(it, "فروشگاه شما") })
        }
    }

    override suspend fun confirmOwnUnmatched(inboundId: String, orderId: String): RepoResult<Unit> {
        if (isPreview()) return RepoResult.Success(Unit)
        return safeCall {
            val res = api.confirmUnmatched(inboundId, UnmatchedOrderConfirmDto(orderId))
            if (res.isSuccessful) RepoResult.Success(Unit) else mapHttpError(res.code(), res.errorBody()?.string())
        }
    }

    override suspend fun listOwnWebhooks(): RepoResult<Pair<List<WebhookEndpointModel>, List<WebhookDeliveryModel>>> {
        if (isPreview()) return preview.listOwnWebhooks()
        return safeCall {
            val endpoints = runCatching { api.listWebhookEndpoints().body()?.items }.getOrNull().orEmpty().map {
                WebhookEndpointModel(it.id, it.merchantId, it.url, it.events, it.description, it.active, it.createdAt)
            }
            val deliveries = runCatching { api.listWebhookDeliveries().body()?.items }.getOrNull().orEmpty().map {
                WebhookDeliveryModel(it.id, it.merchantId, it.event, it.targetUrl, it.status, it.attempts, it.responseCode, it.lastError, it.createdAt, it.sentAt)
            }
            RepoResult.Success(endpoints to deliveries)
        }
    }

    override suspend fun listOwnApiKeys(): RepoResult<List<MerchantApiKeyModel>> {
        if (isPreview()) return preview.listOwnApiKeys()
        return safeCall {
            val res = api.listApiKeys()
            val body = res.body()
            if (!res.isSuccessful || body == null) return@safeCall mapHttpError(res.code(), res.errorBody()?.string())
            RepoResult.Success(
                body.items.map {
                    MerchantApiKeyModel(it.id, PersianFormatters.maskSecret(it.keyId), it.scopes, it.lastUsedAt, it.revokedAt != null, it.createdAt)
                },
            )
        }
    }
}

private fun mapInbound(dto: InboundMessageDto, storeName: String?): BankMessageItem {
    val status = MessageProcessingStatus.fromBackend(dto.matchStatus, dto.failureReason)
    val bankCode = dto.parsed?.bankCode
    val maskedCard = dto.parsed?.cardLast4?.let { "****-****-****-$it" }
        ?: dto.parsed?.accountNumber?.let { "حساب ${PersianFormatters.maskSecret(it)}" }
        ?: "—"
    return BankMessageItem(
        id = dto.id,
        dedupeHash = dto.dedupeHash,
        merchantId = dto.merchantId,
        storeCandidateName = storeName ?: "فروشگاه هدف",
        source = dto.source,
        deviceId = dto.deviceId,
        sourceDeviceName = if (dto.deviceId.isNotBlank()) "دستگاه ${dto.deviceId.take(6)}" else "ناشناس",
        bankCode = bankCode,
        bankNameFa = PersianFormatters.formatBankName(bankCode),
        maskedSender = PersianFormatters.maskSender(dto.sender),
        maskedCardOrAccount = maskedCard,
        amountRial = dto.parsed?.amountRial,
        bankTsIso = dto.bankTs,
        receivedAtIso = dto.receivedAt,
        status = status,
        processingConfidenceText = if (dto.parsed?.amountRial != null) "پارس الگوی بانکی" else "پارس ناقص",
        isDuplicate = false,
        duplicateStatusText = null,
        matchedOrderId = dto.matchedOrderId,
        matchedOrderRef = dto.matchedOrderId?.let { "ORD-${it.take(6)}" },
        failureReason = dto.failureReason,
        transactionKind = dto.parsed?.transactionKind,
        previewSnippet = dto.body,
        timeline = listOf(
            AuditTimelineStep("دریافت روی دستگاه", "منبع: ${dto.source}", PersianFormatters.formatJalaliDateTime(dto.bankTs), TazhadTone.Primary),
            AuditTimelineStep("ارسال و ثبت در سرور", "شناسه یکتا: ${dto.dedupeHash.take(10)}…", PersianFormatters.formatJalaliDateTime(dto.receivedAt), TazhadTone.Primary),
            AuditTimelineStep("پارس پیام بانکی", if (dto.parsed?.amountRial != null) "استخراج موفق مبلغ" else "نیازمند بررسی الگو", PersianFormatters.formatJalaliDateTime(dto.receivedAt), if (dto.parsed?.amountRial != null) TazhadTone.Success else TazhadTone.Warning),
            AuditTimelineStep("بررسی تکراری (Dedupe)", "رویداد یکتا روی سرور", PersianFormatters.formatJalaliDateTime(dto.receivedAt), TazhadTone.Success),
            AuditTimelineStep("وضعیت اتصال به سفارش", status.labelFa, PersianFormatters.formatJalaliDateTime(dto.receivedAt), status.tone, completed = dto.matchedOrderId != null),
        ),
    )
}

private fun mapDevice(dto: AdminDeviceDto, fallbackStore: String): DeviceItemModel = DeviceItemModel(
    id = dto.id,
    deviceUuid = dto.deviceUuid,
    merchantId = dto.merchantId,
    storeName = dto.merchantName ?: fallbackStore,
    label = dto.label,
    status = dto.status,
    healthStatus = dto.healthStatus,
    lastHeartbeatIso = dto.lastHeartbeatAt,
    battery = dto.battery,
    network = dto.network,
    simLabel = dto.simLabel,
    androidVersion = dto.androidVersion,
    appVersion = dto.appVersion,
    notifAccess = dto.notifAccess,
    backgroundUnrestricted = dto.batteryOptimized?.let { !it },
    pendingQueueCount = dto.queueDepth ?: 0,
    lastSuccessfulSyncIso = dto.lastSmsAt ?: dto.lastHeartbeatAt,
    lastFailedSyncMessage = null,
    maskedCard = dto.cardNumberMasked,
    bankCode = dto.bankCode,
)

private suspend fun <T> safeCall(block: suspend () -> RepoResult<T>): RepoResult<T> {
    return try {
        block()
    } catch (_: IOException) {
        RepoResult.Error(
            message = "ارتباط با سرور برقرار نشد؛ اتصال شبکه یا آدرس سرور را بررسی کنید.",
            isOffline = true,
        )
    } catch (e: Exception) {
        RepoResult.Error(
            message = PersianFormatters.redactSecretsForLog(e.message ?: "خطای غیرمنتظره رخ داد."),
        )
    }
}

private fun <T> mapHttpError(code: Int, rawBody: String?): RepoResult<T> {
    val cleanNote = rawBody?.takeIf { !it.startsWith("<") && it.length < 180 }
    return when (code) {
        401 -> RepoResult.Error("نشست منقضی یا نامعتبر است؛ دوباره وارد شوید.", isSessionExpired = true, code = 401)
        403 -> RepoResult.Error("دسترسی لازم برای این بخش را ندارید.", isPermissionDenied = true, code = 403)
        404 -> RepoResult.Error("اطلاعات درخواستی یافت نشد.", code = 404)
        409 -> RepoResult.Error("تغییر هم‌زمان رخ داده است؛ صفحه را تازه کنید.", code = 409)
        429 -> RepoResult.Error("تعداد درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کنید.", code = 429)
        else -> RepoResult.Error(cleanNote ?: "خطای سرور (کد $code)", code = code)
    }
}
