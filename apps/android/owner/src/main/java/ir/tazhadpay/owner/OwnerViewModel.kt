package ir.tazhadpay.owner

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import ir.tazhadpay.core.data.AppMode
import ir.tazhadpay.core.data.AppSessionCoordinator
import ir.tazhadpay.core.data.AuthRepository
import ir.tazhadpay.core.data.OwnerOperationsRepository
import ir.tazhadpay.core.data.RepoResult
import ir.tazhadpay.core.domain.AccountingOverviewModel
import ir.tazhadpay.core.domain.AlertModel
import ir.tazhadpay.core.domain.ApiIntegrationStatusModel
import ir.tazhadpay.core.domain.AppRole
import ir.tazhadpay.core.domain.AuditRecordModel
import ir.tazhadpay.core.domain.AuthUserModel
import ir.tazhadpay.core.domain.BankAccountItem
import ir.tazhadpay.core.domain.BankMessageItem
import ir.tazhadpay.core.domain.DeviceItemModel
import ir.tazhadpay.core.domain.LoadableState
import ir.tazhadpay.core.domain.MessageFilterQuery
import ir.tazhadpay.core.domain.OrderSummaryItem
import ir.tazhadpay.core.domain.OwnerOverviewModel
import ir.tazhadpay.core.domain.StoreDetailBundle
import ir.tazhadpay.core.domain.StoreFilterKind
import ir.tazhadpay.core.domain.StoreSummaryItem
import ir.tazhadpay.core.domain.TotpSetupModel
import ir.tazhadpay.core.domain.WalletsOverviewModel
import ir.tazhadpay.core.format.CurrencyDisplayMode
import ir.tazhadpay.core.format.PersianFormatters
import ir.tazhadpay.core.net.DynamicBaseUrlStore
import ir.tazhadpay.core.security.SecureSessionStore
import ir.tazhadpay.core.ui.PeriodPreset
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

enum class AuthStage {
    LOGIN,
    SECURITY_SETUP,
    AUTHENTICATED,
}

enum class PreviewStateOverride(val labelFa: String) {
    NONE("عادی"),
    LOADING("اسکلتون بارگذاری"),
    EMPTY("حالت خالی"),
    ERROR("حالت خطا"),
    OFFLINE("حالت آفلاین"),
    PERMISSION_DENIED("محدودیت دسترسی"),
}

data class OwnerUiState(
    val authStage: AuthStage = AuthStage.LOGIN,
    val appMode: AppMode = AppMode.LIVE,
    val user: AuthUserModel? = null,
    val isAppLocked: Boolean = false,
    val serverUrl: String = "https://api.tazhadpay.example",
    val loginEmail: String = "",
    val loginPassword: String = "",
    val loginTotp: String = "",
    val rememberMe: Boolean = true,
    val authBusy: Boolean = false,
    val authError: String? = null,
    val biometricEnabled: Boolean = false,
    val hasPinLock: Boolean = false,
    val sessionTimeoutMinutes: Int = 15,
    val totpSetup: TotpSetupModel? = null,
    val currencyMode: CurrencyDisplayMode = CurrencyDisplayMode.TOMAN,
    val darkModeOverride: Boolean? = null,
    val simulateOffline: Boolean = false,
    val simulateStale: Boolean = false,
    val previewStateOverride: PreviewStateOverride = PreviewStateOverride.NONE,
    val currentDestination: OwnerDestination = OwnerDestination.OVERVIEW,
    val selectedStoreId: String? = null,
    val selectedStoreTab: StoreDetailTab = StoreDetailTab.OVERVIEW,
    val openCreateStoreRequested: Boolean = false,
    val selectedMessage: BankMessageItem? = null,
    val revealedRawMessage: BankMessageItem? = null,
    val periodPreset: PeriodPreset = PeriodPreset.THIRTY_DAYS,
    val customFromJalali: String = "1405/10/01",
    val customToJalali: String = "1405/10/10",
    val storeFilter: StoreFilterKind = StoreFilterKind.ALL,
    val storeSearchQuery: String = "",
    val messageFilter: MessageFilterQuery = MessageFilterQuery(),
    val overviewState: LoadableState<OwnerOverviewModel> = LoadableState.Loading,
    val messagesState: LoadableState<List<BankMessageItem>> = LoadableState.Loading,
    val storesState: LoadableState<List<StoreSummaryItem>> = LoadableState.Loading,
    val storeDetailState: LoadableState<StoreDetailBundle>? = null,
    val bankAccountsState: LoadableState<List<BankAccountItem>> = LoadableState.Loading,
    val walletsState: LoadableState<WalletsOverviewModel> = LoadableState.Loading,
    val devicesState: LoadableState<List<DeviceItemModel>> = LoadableState.Loading,
    val accountingState: LoadableState<AccountingOverviewModel> = LoadableState.Loading,
    val ordersState: LoadableState<List<OrderSummaryItem>> = LoadableState.Loading,
    val alertsState: LoadableState<List<AlertModel>> = LoadableState.Loading,
    val auditLogsState: LoadableState<List<AuditRecordModel>> = LoadableState.Loading,
    val integrationStatusState: LoadableState<ApiIntegrationStatusModel> = LoadableState.Loading,
    val oneTimeSecretTitle: String? = null,
    val oneTimeSecretValue: String? = null,
    val actionBusy: Boolean = false,
    val feedbackMessage: String? = null,
    val feedbackIsError: Boolean = false,
) {
    val activeRole: AppRole
        get() = user?.role ?: AppRole.UNKNOWN

    val filteredStores: List<StoreSummaryItem>
        get() {
            val ready = (storesState as? LoadableState.Ready)?.data ?: return emptyList()
            return OwnerAccessPolicy.filterStores(ready, storeFilter, storeSearchQuery)
        }

    val unreadAlertsCount: Int
        get() = (alertsState as? LoadableState.Ready)?.data?.count { !it.acknowledged } ?: 0
}

@HiltViewModel
class OwnerViewModel @Inject constructor(
    private val authRepository: AuthRepository,
    private val ownerRepository: OwnerOperationsRepository,
    private val sessionStore: SecureSessionStore,
    private val coordinator: AppSessionCoordinator,
    private val baseUrlStore: DynamicBaseUrlStore,
) : ViewModel() {

    private val _state = MutableStateFlow(OwnerUiState(serverUrl = baseUrlStore.baseUrl))
    val state: StateFlow<OwnerUiState> = _state.asStateFlow()

    init {
        restoreSessionIfAvailable()
    }

    private fun restoreSessionIfAvailable() {
        val snap = sessionStore.readSession()
        val hasSecurityLock = snap.biometricEnabled || snap.hasPinLock
        _state.update {
            it.copy(
                loginEmail = snap.email,
                biometricEnabled = snap.biometricEnabled,
                hasPinLock = snap.hasPinLock,
                sessionTimeoutMinutes = snap.sessionTimeoutMinutes,
            )
        }
        if (snap.isAuthenticated) {
            val timedOut = sessionStore.isSessionTimedOut()
            viewModelScope.launch {
                when (val me = authRepository.loadMe()) {
                    is RepoResult.Success -> {
                        val user = me.value
                        val nextStage = if (user.requiresSecuritySetup) AuthStage.SECURITY_SETUP else AuthStage.AUTHENTICATED
                        _state.update {
                            it.copy(
                                user = user,
                                authStage = nextStage,
                                isAppLocked = timedOut || hasSecurityLock,
                            )
                        }
                        if (nextStage == AuthStage.AUTHENTICATED && !timedOut) {
                            refreshAllCoreData()
                        }
                    }
                    is RepoResult.Error -> {
                        if (me.isSessionExpired) {
                            coordinator.exitToLogin()
                            _state.update {
                                it.copy(
                                    authStage = AuthStage.LOGIN,
                                    authError = "نشست قبلی منقضی شده است؛ لطفاً دوباره وارد شوید.",
                                )
                            }
                        } else {
                            _state.update { it.copy(authStage = AuthStage.LOGIN, authError = me.message) }
                        }
                    }
                }
            }
        }
    }

    fun updateLoginFields(
        serverUrl: String = _state.value.serverUrl,
        email: String = _state.value.loginEmail,
        password: String = _state.value.loginPassword,
        totp: String = _state.value.loginTotp,
        rememberMe: Boolean = _state.value.rememberMe,
    ) {
        _state.update {
            it.copy(
                serverUrl = serverUrl,
                loginEmail = email,
                loginPassword = password,
                loginTotp = PersianFormatters.normalizeDigits(totp).filter { ch -> ch.isDigit() }.take(6),
                rememberMe = rememberMe,
                authError = null,
            )
        }
    }

    fun signInLive() {
        val current = _state.value
        if (current.loginEmail.isBlank() || current.loginPassword.isBlank()) {
            _state.update { it.copy(authError = "لطفاً ایمیل و رمز عبور را وارد کنید.") }
            return
        }
        coordinator.setLiveMode(current.serverUrl)
        _state.update { it.copy(authBusy = true, authError = null, appMode = AppMode.LIVE, previewStateOverride = PreviewStateOverride.NONE) }
        viewModelScope.launch {
            when (
                val res = authRepository.login(
                    email = current.loginEmail,
                    password = current.loginPassword,
                    totpCode = current.loginTotp,
                    rememberMe = current.rememberMe,
                )
            ) {
                is RepoResult.Success -> {
                    val user = res.value
                    if (user.role == AppRole.MERCHANT) {
                        authRepository.logout()
                        _state.update {
                            it.copy(
                                authBusy = false,
                                authStage = AuthStage.LOGIN,
                                authError = "حساب پذیرنده مجاز به ورود به اپلیکیشن عملیات مالک نیست؛ از اپلیکیشن «تژاد پی پذیرنده» استفاده کنید.",
                            )
                        }
                        return@launch
                    }
                    val stage = if (user.requiresSecuritySetup) AuthStage.SECURITY_SETUP else AuthStage.AUTHENTICATED
                    _state.update {
                        it.copy(
                            authBusy = false,
                            user = user,
                            authStage = stage,
                            loginPassword = "",
                            loginTotp = "",
                            isAppLocked = false,
                            simulateOffline = false,
                            simulateStale = false,
                        )
                    }
                    if (stage == AuthStage.AUTHENTICATED) {
                        refreshAllCoreData()
                    }
                }
                is RepoResult.Error -> {
                    _state.update {
                        it.copy(
                            authBusy = false,
                            authError = res.message,
                        )
                    }
                }
            }
        }
    }

    fun enterDesignPreview(role: AppRole) {
        coordinator.enterDesignPreview(role, "${role.wire}@tazhadpay.ir")
        val previewUser = coordinator.previewUser.value
        _state.update {
            it.copy(
                appMode = AppMode.DESIGN_PREVIEW,
                user = previewUser,
                authStage = AuthStage.AUTHENTICATED,
                isAppLocked = false,
                authError = null,
                simulateOffline = false,
                simulateStale = false,
                previewStateOverride = PreviewStateOverride.NONE,
            )
        }
        refreshAllCoreData()
    }

    fun handleDeepLink(uriString: String?) {
        val target = OwnerDeepLinkRouter.parseUri(uriString) ?: return
        _state.update {
            it.copy(
                currentDestination = target.destination,
                selectedStoreId = target.storeId ?: it.selectedStoreId,
            )
        }
        if (_state.value.authStage == AuthStage.AUTHENTICATED) {
            if (!target.storeId.isNullOrBlank()) {
                loadStoreDetail(target.storeId)
            }
            refreshDestinationData(target.destination)
        }
    }

    fun navigateTo(destination: OwnerDestination, openCreateStore: Boolean = false) {
        sessionStore.touchActivity()
        _state.update {
            it.copy(
                currentDestination = destination,
                selectedStoreId = if (destination == OwnerDestination.STORES) null else it.selectedStoreId,
                storeDetailState = if (destination == OwnerDestination.STORES) null else it.storeDetailState,
                openCreateStoreRequested = openCreateStore && destination == OwnerDestination.STORES,
                messageFilter = if (destination == OwnerDestination.UNMATCHED) {
                    it.messageFilter.copy(onlyUnmatched = true)
                } else {
                    it.messageFilter
                },
            )
        }
        refreshDestinationData(destination)
    }

    fun consumeCreateStoreRequest() {
        _state.update { it.copy(openCreateStoreRequested = false) }
    }

    fun openStoreDetail(merchantId: String) {
        sessionStore.touchActivity()
        _state.update {
            it.copy(
                currentDestination = OwnerDestination.STORES,
                selectedStoreId = merchantId,
                selectedStoreTab = StoreDetailTab.OVERVIEW,
                storeDetailState = LoadableState.Loading,
            )
        }
        loadStoreDetail(merchantId)
    }

    fun closeStoreDetail() {
        _state.update { it.copy(selectedStoreId = null, storeDetailState = null) }
    }

    fun selectStoreTab(tab: StoreDetailTab) {
        _state.update { it.copy(selectedStoreTab = tab) }
    }

    fun selectMessage(message: BankMessageItem?) {
        _state.update { it.copy(selectedMessage = message, revealedRawMessage = null) }
    }

    fun setCurrencyMode(mode: CurrencyDisplayMode) {
        _state.update { it.copy(currencyMode = mode) }
    }

    fun setDarkModeOverride(override: Boolean?) {
        _state.update { it.copy(darkModeOverride = override) }
    }

    fun setPreviewStateOverride(override: PreviewStateOverride) {
        if (_state.value.appMode != AppMode.DESIGN_PREVIEW) return
        _state.update {
            it.copy(
                previewStateOverride = override,
                simulateOffline = override == PreviewStateOverride.OFFLINE,
            )
        }
        refreshDestinationData(_state.value.currentDestination)
        if (_state.value.currentDestination == OwnerDestination.OVERVIEW) {
            refreshAllCoreData()
        }
    }

    fun setPeriod(preset: PeriodPreset, fromJalali: String = _state.value.customFromJalali, toJalali: String = _state.value.customToJalali) {
        _state.update {
            it.copy(
                periodPreset = preset,
                customFromJalali = fromJalali,
                customToJalali = toJalali,
            )
        }
        loadOverview()
        loadAccounting()
    }

    fun setStoreFilter(filter: StoreFilterKind, query: String = _state.value.storeSearchQuery) {
        _state.update { it.copy(storeFilter = filter, storeSearchQuery = query) }
    }

    fun setMessageFilter(filter: MessageFilterQuery) {
        _state.update { it.copy(messageFilter = filter) }
        loadMessages()
    }

    fun unlockWithPin(pin: String): Boolean {
        val ok = sessionStore.verifyPin(pin)
        if (ok) {
            sessionStore.touchActivity()
            _state.update { it.copy(isAppLocked = false) }
            if (_state.value.authStage == AuthStage.AUTHENTICATED) {
                refreshAllCoreData()
            }
        }
        return ok
    }

    fun unlockWithBiometricSuccess() {
        sessionStore.touchActivity()
        _state.update { it.copy(isAppLocked = false) }
        if (_state.value.authStage == AuthStage.AUTHENTICATED) {
            refreshAllCoreData()
        }
    }

    fun checkTimeoutOnResume() {
        val s = _state.value
        if (s.authStage == AuthStage.AUTHENTICATED && s.appMode == AppMode.LIVE && sessionStore.isSessionTimedOut()) {
            _state.update { it.copy(isAppLocked = true) }
        }
    }

    fun lockManually() {
        if (_state.value.hasPinLock || _state.value.biometricEnabled) {
            _state.update { it.copy(isAppLocked = true) }
        }
    }

    fun verifyPinForReauth(pin: String): Boolean = sessionStore.verifyPin(pin)

    fun setBiometricLock(enabled: Boolean) {
        sessionStore.setBiometricEnabled(enabled)
        _state.update {
            it.copy(
                biometricEnabled = enabled,
                feedbackMessage = if (enabled) "قفل بیومتریک فعال شد." else "قفل بیومتریک غیرفعال شد.",
                feedbackIsError = false,
            )
        }
    }

    fun setPinCode(pin: String) {
        if (pin.length < 4) {
            _state.update { it.copy(feedbackMessage = "پین باید حداقل ۴ رقم باشد.", feedbackIsError = true) }
            return
        }
        sessionStore.setPin(pin)
        _state.update {
            it.copy(
                hasPinLock = true,
                feedbackMessage = "پین امنیتی دستگاه با موفقیت ذخیره شد.",
                feedbackIsError = false,
            )
        }
    }

    fun clearPinCode() {
        sessionStore.clearPin()
        _state.update {
            it.copy(
                hasPinLock = false,
                feedbackMessage = "پین امنیتی حذف شد.",
                feedbackIsError = false,
            )
        }
    }

    fun setSessionTimeoutMinutes(minutes: Int) {
        sessionStore.setSessionTimeoutMinutes(minutes)
        _state.update {
            it.copy(
                sessionTimeoutMinutes = minutes.coerceIn(1, 240),
                feedbackMessage = "مهلت قفل خودکار نشست به ${PersianFormatters.toPersianDigits(minutes)} دقیقه تغییر یافت.",
                feedbackIsError = false,
            )
        }
    }

    fun changePassword(currentPassword: String, newPassword: String) {
        viewModelScope.launch {
            _state.update { it.copy(actionBusy = true) }
            when (val res = authRepository.changePassword(currentPassword, newPassword)) {
                is RepoResult.Success -> {
                    val refreshed = (authRepository.loadMe() as? RepoResult.Success)?.value
                    _state.update {
                        it.copy(
                            actionBusy = false,
                            user = refreshed ?: it.user?.copy(mustChangePassword = false),
                            authStage = if (refreshed?.requiresSecuritySetup == false || it.user?.totpRequired == false) AuthStage.AUTHENTICATED else it.authStage,
                            feedbackMessage = "رمز عبور با موفقیت تغییر یافت.",
                            feedbackIsError = false,
                        )
                    }
                    if (_state.value.authStage == AuthStage.AUTHENTICATED) refreshAllCoreData()
                }
                is RepoResult.Error -> _state.update {
                    it.copy(actionBusy = false, feedbackMessage = res.message, feedbackIsError = true)
                }
            }
        }
    }

    fun beginTotpSetup() {
        viewModelScope.launch {
            _state.update { it.copy(actionBusy = true) }
            when (val res = authRepository.setupTotp()) {
                is RepoResult.Success -> _state.update { it.copy(actionBusy = false, totpSetup = res.value) }
                is RepoResult.Error -> _state.update { it.copy(actionBusy = false, feedbackMessage = res.message, feedbackIsError = true) }
            }
        }
    }

    fun confirmTotpSetup(code: String) {
        viewModelScope.launch {
            _state.update { it.copy(actionBusy = true) }
            when (val res = authRepository.verifyTotp(code)) {
                is RepoResult.Success -> {
                    val refreshed = (authRepository.loadMe() as? RepoResult.Success)?.value
                    val done = refreshed?.requiresSecuritySetup == false || !(_state.value.user?.mustChangePassword ?: false)
                    _state.update {
                        it.copy(
                            actionBusy = false,
                            totpSetup = null,
                            user = refreshed ?: it.user?.copy(totpEnabled = true, requiresSecuritySetup = !done),
                            authStage = if (done) AuthStage.AUTHENTICATED else it.authStage,
                            feedbackMessage = "احراز هویت دو مرحله‌ای (TOTP) فعال شد.",
                            feedbackIsError = false,
                        )
                    }
                    if (_state.value.authStage == AuthStage.AUTHENTICATED) refreshAllCoreData()
                }
                is RepoResult.Error -> _state.update {
                    it.copy(actionBusy = false, feedbackMessage = res.message, feedbackIsError = true)
                }
            }
        }
    }

    fun signOut(revokeAllSessions: Boolean = false) {
        viewModelScope.launch {
            if (revokeAllSessions) authRepository.logoutAll() else authRepository.logout()
            _state.update {
                OwnerUiState(
                    serverUrl = baseUrlStore.baseUrl,
                    hasPinLock = sessionStore.readSession().hasPinLock,
                    biometricEnabled = sessionStore.readSession().biometricEnabled,
                    sessionTimeoutMinutes = sessionStore.readSession().sessionTimeoutMinutes,
                )
            }
        }
    }

    fun refreshAllCoreData() {
        loadOverview()
        loadMessages()
        loadStores()
        loadDevices()
        loadAlerts()
        loadBankAccounts()
        loadAccounting()
    }

    private fun refreshDestinationData(destination: OwnerDestination) {
        when (destination) {
            OwnerDestination.OVERVIEW -> loadOverview()
            OwnerDestination.MESSAGES, OwnerDestination.UNMATCHED -> loadMessages()
            OwnerDestination.STORES -> loadStores()
            OwnerDestination.DEVICES -> loadDevices()
            OwnerDestination.BANK_ACCOUNTS -> loadBankAccounts()
            OwnerDestination.WALLETS -> loadWallets()
            OwnerDestination.ORDERS, OwnerDestination.PAYMENT_LINKS -> loadOrders()
            OwnerDestination.ACCOUNTING, OwnerDestination.SETTLEMENT -> loadAccounting()
            OwnerDestination.WEBHOOKS, OwnerDestination.API_STATUS -> {
                loadStores()
                loadIntegrationStatus()
            }
            OwnerDestination.ALERTS -> loadAlerts()
            OwnerDestination.AUDIT_LOG -> loadAuditLogs()
            OwnerDestination.MORE, OwnerDestination.SECURITY_SETTINGS -> Unit
        }
    }

    fun loadOverview() = loadInto(
        applyState = { s -> _state.update { it.copy(overviewState = s) } },
        call = { ownerRepository.getOverview(_state.value.periodPreset) },
    )

    fun loadMessages() = loadInto(
        applyState = { s -> _state.update { it.copy(messagesState = s) } },
        call = { ownerRepository.listMessages(_state.value.messageFilter) },
    )

    fun loadStores() = loadInto(
        applyState = { s -> _state.update { it.copy(storesState = s) } },
        call = { ownerRepository.listStores(_state.value.storeSearchQuery.takeIf { it.isNotBlank() }) },
    )

    fun loadStoreDetail(merchantId: String) = loadInto(
        applyState = { s -> _state.update { it.copy(storeDetailState = s) } },
        call = { ownerRepository.getStoreDetail(merchantId) },
    )

    fun loadBankAccounts() = loadInto(
        applyState = { s -> _state.update { it.copy(bankAccountsState = s) } },
        call = { ownerRepository.listBankAccounts() },
    )

    fun loadWallets() = loadInto(
        applyState = { s -> _state.update { it.copy(walletsState = s) } },
        call = { ownerRepository.listWallets() },
    )

    fun loadDevices() = loadInto(
        applyState = { s -> _state.update { it.copy(devicesState = s) } },
        call = { ownerRepository.listDevices(null) },
    )

    fun loadAccounting() = loadInto(
        applyState = { s -> _state.update { it.copy(accountingState = s) } },
        call = { ownerRepository.getAccountingOverview(_state.value.periodPreset) },
    )

    fun loadOrders() = loadInto(
        applyState = { s -> _state.update { it.copy(ordersState = s) } },
        call = { ownerRepository.listOrders(null) },
    )

    fun loadAlerts() = loadInto(
        applyState = { s -> _state.update { it.copy(alertsState = s) } },
        call = { ownerRepository.listAlerts() },
    )

    fun loadAuditLogs() = loadInto(
        applyState = { s -> _state.update { it.copy(auditLogsState = s) } },
        call = { ownerRepository.listAuditLogs(null) },
    )

    fun loadIntegrationStatus() = loadInto(
        applyState = { s -> _state.update { it.copy(integrationStatusState = s) } },
        call = { ownerRepository.getIntegrationStatus() },
    )

    fun revealRawMessage(id: String) {
        if (!OwnerAccessPolicy.isAllowed(_state.value.activeRole, OwnerSensitiveAction.REVEAL_RAW_MESSAGE)) {
            _state.update { it.copy(feedbackMessage = "نقش فعلی اجازه مشاهده متن خام را ندارد.", feedbackIsError = true) }
            return
        }
        viewModelScope.launch {
            _state.update { it.copy(actionBusy = true) }
            when (val res = ownerRepository.getRawMessage(id)) {
                is RepoResult.Success -> _state.update { it.copy(actionBusy = false, revealedRawMessage = res.value) }
                is RepoResult.Error -> _state.update { it.copy(actionBusy = false, feedbackMessage = res.message, feedbackIsError = true) }
            }
        }
    }

    fun confirmMessageOrder(inboundId: String, orderId: String) {
        if (!OwnerAccessPolicy.isAllowed(_state.value.activeRole, OwnerSensitiveAction.CONFIRM_ORDER_MATCH)) {
            _state.update { it.copy(feedbackMessage = "نقش فعلی فقط خواندنی است.", feedbackIsError = true) }
            return
        }
        runMutation("واریز با سفارش تطبیق داده شد.") {
            val res = ownerRepository.confirmMessageToOrder(inboundId, orderId)
            if (res is RepoResult.Success) {
                loadMessages()
                loadOverview()
                _state.update { it.copy(selectedMessage = null) }
            }
            res
        }
    }

    fun ignoreMessage(inboundId: String, reason: String) {
        if (!OwnerAccessPolicy.isAllowed(_state.value.activeRole, OwnerSensitiveAction.IGNORE_MESSAGE)) {
            _state.update { it.copy(feedbackMessage = "نقش فعلی فقط خواندنی است.", feedbackIsError = true) }
            return
        }
        runMutation("پیام به وضعیت نادیده‌گرفته‌شده منتقل شد.") {
            val res = ownerRepository.ignoreMessage(inboundId, reason.ifBlank { null })
            if (res is RepoResult.Success) {
                loadMessages()
                _state.update { it.copy(selectedMessage = null) }
            }
            res
        }
    }

    fun replayMessage(id: String) {
        if (!OwnerAccessPolicy.isAllowed(_state.value.activeRole, OwnerSensitiveAction.REPLAY_MESSAGE)) {
            _state.update { it.copy(feedbackMessage = "نقش فعلی فقط خواندنی است.", feedbackIsError = true) }
            return
        }
        runMutation("درخواست بازپردازش پیام ارسال شد.") {
            val res = ownerRepository.replayMessage(id)
            if (res is RepoResult.Success) loadMessages()
            res
        }
    }

    fun createStore(name: String, slug: String, webhookUrl: String?) {
        if (!OwnerAccessPolicy.isAllowed(_state.value.activeRole, OwnerSensitiveAction.CREATE_OR_MODIFY_STORE)) {
            _state.update { it.copy(feedbackMessage = "نقش فعلی مجاز به ساخت فروشگاه نیست.", feedbackIsError = true) }
            return
        }
        runMutation("فروشگاه جدید با موفقیت ثبت شد.") {
            val res = ownerRepository.createStore(name.trim(), slug.trim(), webhookUrl?.trim()?.takeIf { it.isNotBlank() })
            if (res is RepoResult.Success) {
                loadStores()
                loadOverview()
            }
            res
        }
    }

    fun updateStore(merchantId: String, name: String, webhookUrl: String?, active: Boolean) {
        if (!OwnerAccessPolicy.isAllowed(_state.value.activeRole, OwnerSensitiveAction.CREATE_OR_MODIFY_STORE)) {
            _state.update { it.copy(feedbackMessage = "نقش فعلی مجاز به ویرایش فروشگاه نیست.", feedbackIsError = true) }
            return
        }
        runMutation("تغییرات فروشگاه ذخیره شد.") {
            val res = ownerRepository.updateStore(merchantId, name.trim(), webhookUrl?.trim(), active)
            if (res is RepoResult.Success) {
                loadStores()
                loadOverview()
                loadIntegrationStatus()
                if (_state.value.selectedStoreId == merchantId) {
                    loadStoreDetail(merchantId)
                }
            }
            res
        }
    }

    fun configureWebhook(merchantId: String, webhookUrl: String, rotateSecret: Boolean) {
        if (!OwnerAccessPolicy.isAllowed(_state.value.activeRole, OwnerSensitiveAction.CREATE_OR_MODIFY_STORE)) {
            _state.update { it.copy(feedbackMessage = "تنظیم وب‌هوک نیازمند نقش مدیر یا مالک است.", feedbackIsError = true) }
            return
        }
        viewModelScope.launch {
            _state.update { it.copy(actionBusy = true) }
            when (val res = ownerRepository.configureWebhook(merchantId, webhookUrl, rotateSecret)) {
                is RepoResult.Success -> {
                    loadStores()
                    loadIntegrationStatus()
                    if (_state.value.selectedStoreId == merchantId) {
                        loadStoreDetail(merchantId)
                    }
                    _state.update {
                        it.copy(
                            actionBusy = false,
                            oneTimeSecretTitle = if (res.value != null) "کلید جدید امضای وب‌هوک (نمایش یک‌باره)" else null,
                            oneTimeSecretValue = res.value,
                            feedbackMessage = "تنظیمات وب‌هوک فروشگاه ذخیره شد.",
                            feedbackIsError = false,
                        )
                    }
                }
                is RepoResult.Error -> _state.update {
                    it.copy(actionBusy = false, feedbackMessage = res.message, feedbackIsError = true)
                }
            }
        }
    }

    fun setStoreActive(merchantId: String, active: Boolean) {
        if (!OwnerAccessPolicy.isAllowed(_state.value.activeRole, OwnerSensitiveAction.CREATE_OR_MODIFY_STORE)) {
            _state.update { it.copy(feedbackMessage = "دسترسی تغییر وضعیت فروشگاه را ندارید.", feedbackIsError = true) }
            return
        }
        runMutation(if (active) "فروشگاه فعال شد." else "فروشگاه تعلیق شد.") {
            val res = ownerRepository.setStoreStatus(merchantId, active)
            if (res is RepoResult.Success) {
                loadStores()
                loadOverview()
                _state.value.selectedStoreId?.let { loadStoreDetail(it) }
            }
            res
        }
    }

    fun softDeleteStore(merchantId: String) {
        if (!OwnerAccessPolicy.isAllowed(_state.value.activeRole, OwnerSensitiveAction.SOFT_DELETE_STORE)) {
            _state.update { it.copy(feedbackMessage = "حذف نرم فروشگاه فقط با نقش مالک امکان‌پذیر است.", feedbackIsError = true) }
            return
        }
        runMutation("فروشگاه به‌صورت نرم حذف شد (سوابق مالی حفظ شدند).") {
            val res = ownerRepository.softDeleteStore(merchantId)
            if (res is RepoResult.Success) {
                closeStoreDetail()
                loadStores()
                loadOverview()
            }
            res
        }
    }

    fun rotateWebhookSecret(merchantId: String) {
        if (!OwnerAccessPolicy.isAllowed(_state.value.activeRole, OwnerSensitiveAction.ROTATE_WEBHOOK_SECRET)) {
            _state.update { it.copy(feedbackMessage = "بازتولید کلید وب‌هوک فقط برای مالک مجاز است.", feedbackIsError = true) }
            return
        }
        viewModelScope.launch {
            _state.update { it.copy(actionBusy = true) }
            when (val res = ownerRepository.rotateWebhookSecret(merchantId)) {
                is RepoResult.Success -> _state.update {
                    it.copy(
                        actionBusy = false,
                        oneTimeSecretTitle = "کلید جدید امضای وب‌هوک (نمایش یک‌باره)",
                        oneTimeSecretValue = res.value,
                    )
                }
                is RepoResult.Error -> _state.update {
                    it.copy(actionBusy = false, feedbackMessage = res.message, feedbackIsError = true)
                }
            }
        }
    }

    fun createBankAccount(merchantId: String, bankCode: String, cardNumber: String, sheba: String, accountNumber: String?, ownerName: String) {
        if (!OwnerAccessPolicy.isAllowed(_state.value.activeRole, OwnerSensitiveAction.MANAGE_BANK_ACCOUNT)) {
            _state.update { it.copy(feedbackMessage = "مدیریت حساب‌های بانکی نیازمند نقش مالک است.", feedbackIsError = true) }
            return
        }
        runMutation("حساب/کارت بانکی جدید با شماره ماسک‌شده ثبت شد.") {
            val res = ownerRepository.createBankAccount(merchantId, bankCode, cardNumber, sheba, accountNumber, ownerName)
            if (res is RepoResult.Success) loadBankAccounts()
            res
        }
    }

    fun updateBankAccount(
        merchantId: String,
        cardId: String,
        ownerName: String?,
        sheba: String?,
        accountNumber: String?,
        active: Boolean?,
    ) {
        if (!OwnerAccessPolicy.isAllowed(_state.value.activeRole, OwnerSensitiveAction.MANAGE_BANK_ACCOUNT)) {
            _state.update { it.copy(feedbackMessage = "ویرایش حساب بانکی نیازمند نقش مالک است.", feedbackIsError = true) }
            return
        }
        runMutation("اطلاعات حساب بانکی به‌روزرسانی شد.") {
            val res = ownerRepository.updateBankAccount(merchantId, cardId, ownerName, sheba, accountNumber, active)
            if (res is RepoResult.Success) loadBankAccounts()
            res
        }
    }

    fun updateCardShares(owningMerchantId: String, cardId: String, targetMerchantIds: List<String>) {
        if (!OwnerAccessPolicy.isAllowed(_state.value.activeRole, OwnerSensitiveAction.MANAGE_BANK_ACCOUNT)) {
            _state.update { it.copy(feedbackMessage = "تخصیص حساب بین فروشگاه‌ها نیازمند نقش مالک است.", feedbackIsError = true) }
            return
        }
        runMutation("تخصیص فروشگاه‌های مجاز برای حساب مشترک به‌روزرسانی شد.") {
            val res = ownerRepository.updateCardShares(owningMerchantId, cardId, targetMerchantIds)
            if (res is RepoResult.Success) loadBankAccounts()
            res
        }
    }

    fun softDeleteBankAccount(merchantId: String, cardId: String) {
        if (!OwnerAccessPolicy.isAllowed(_state.value.activeRole, OwnerSensitiveAction.MANAGE_BANK_ACCOUNT)) {
            _state.update { it.copy(feedbackMessage = "حذف نرم حساب نیازمند نقش مالک است.", feedbackIsError = true) }
            return
        }
        runMutation("حساب بانکی غیرفعال و به‌صورت نرم حذف شد.") {
            val res = ownerRepository.softDeleteBankAccount(merchantId, cardId)
            if (res is RepoResult.Success) loadBankAccounts()
            res
        }
    }

    fun generateDevicePairingCode(merchantId: String, cardId: String, label: String, simLabel: String?) {
        if (!OwnerAccessPolicy.isAllowed(_state.value.activeRole, OwnerSensitiveAction.GENERATE_PAIRING_CODE)) {
            _state.update { it.copy(feedbackMessage = "صدور کد اتصال نیازمند نقش عملیات یا مالک است.", feedbackIsError = true) }
            return
        }
        viewModelScope.launch {
            _state.update { it.copy(actionBusy = true) }
            when (val res = ownerRepository.generatePairingCode(merchantId, cardId, label, simLabel)) {
                is RepoResult.Success -> {
                    loadDevices()
                    _state.update {
                        it.copy(
                            actionBusy = false,
                            oneTimeSecretTitle = "کد یک‌بارمصرف اتصال دستگاه رله",
                            oneTimeSecretValue = res.value,
                        )
                    }
                }
                is RepoResult.Error -> _state.update {
                    it.copy(actionBusy = false, feedbackMessage = res.message, feedbackIsError = true)
                }
            }
        }
    }

    fun rePairDevice(deviceId: String) {
        if (!OwnerAccessPolicy.isAllowed(_state.value.activeRole, OwnerSensitiveAction.CHANGE_DEVICE_STATE)) {
            _state.update { it.copy(feedbackMessage = "دسترسی صدور مجدد کد دستگاه را ندارید.", feedbackIsError = true) }
            return
        }
        viewModelScope.launch {
            _state.update { it.copy(actionBusy = true) }
            when (val res = ownerRepository.rePairDevice(deviceId)) {
                is RepoResult.Success -> {
                    loadDevices()
                    _state.update {
                        it.copy(
                            actionBusy = false,
                            oneTimeSecretTitle = "کد جدید اتصال مجدد دستگاه",
                            oneTimeSecretValue = res.value,
                        )
                    }
                }
                is RepoResult.Error -> _state.update {
                    it.copy(actionBusy = false, feedbackMessage = res.message, feedbackIsError = true)
                }
            }
        }
    }

    fun toggleDevice(deviceId: String, enable: Boolean) {
        if (!OwnerAccessPolicy.isAllowed(_state.value.activeRole, OwnerSensitiveAction.CHANGE_DEVICE_STATE)) {
            _state.update { it.copy(feedbackMessage = "دسترسی تغییر وضعیت دستگاه را ندارید.", feedbackIsError = true) }
            return
        }
        runMutation(if (enable) "دستگاه فعال شد." else "دستگاه غیرفعال و دسترسی رله مسدود شد.") {
            val res = ownerRepository.toggleDevice(deviceId, enable)
            if (res is RepoResult.Success) {
                loadDevices()
                loadOverview()
            }
            res
        }
    }

    fun confirmOrderReview(orderId: String) {
        if (!OwnerAccessPolicy.isAllowed(_state.value.activeRole, OwnerSensitiveAction.CONFIRM_ORDER_MATCH)) {
            _state.update { it.copy(feedbackMessage = "نقش فعلی فقط خواندنی است.", feedbackIsError = true) }
            return
        }
        runMutation("سفارش در صف بازبینی تایید شد.") {
            val res = ownerRepository.confirmOrderReview(orderId)
            if (res is RepoResult.Success) {
                loadOrders()
                loadOverview()
            }
            res
        }
    }

    fun cancelOrder(orderId: String) {
        if (!OwnerAccessPolicy.isAllowed(_state.value.activeRole, OwnerSensitiveAction.CONFIRM_ORDER_MATCH)) {
            _state.update { it.copy(feedbackMessage = "نقش فعلی فقط خواندنی است.", feedbackIsError = true) }
            return
        }
        runMutation("سفارش لغو شد.") {
            val res = ownerRepository.cancelOrder(orderId)
            if (res is RepoResult.Success) loadOrders()
            res
        }
    }

    fun acknowledgeAlert(alertId: String) {
        if (!OwnerAccessPolicy.isAllowed(_state.value.activeRole, OwnerSensitiveAction.CHANGE_DEVICE_STATE)) {
            _state.update { it.copy(feedbackMessage = "نقش فعلی مجاز به تغییر وضعیت هشدار نیست.", feedbackIsError = true) }
            return
        }
        runMutation("هشدار به عنوان دیده‌شده ثبت شد.") {
            val res = ownerRepository.acknowledgeAlert(alertId)
            if (res is RepoResult.Success) {
                loadAlerts()
                loadOverview()
            }
            res
        }
    }

    fun addWallet(
        assetSymbol: String,
        networkName: String,
        networkCode: String,
        fullAddress: String,
        assignedStoreName: String?,
        confirmations: Int,
        notes: String?,
    ) {
        if (!OwnerAccessPolicy.isAllowed(_state.value.activeRole, OwnerSensitiveAction.MANAGE_BANK_ACCOUNT)) {
            _state.update { it.copy(feedbackMessage = "افزودن کیف پول نیازمند نقش مالک است.", feedbackIsError = true) }
            return
        }
        runMutation("کیف پول رمزارزی جدید اضافه شد.") {
            val res = ownerRepository.addWallet(assetSymbol, networkName, networkCode, fullAddress, assignedStoreName, confirmations, notes)
            if (res is RepoResult.Success) loadWallets()
            res
        }
    }

    fun toggleWallet(walletId: String, active: Boolean) {
        if (!OwnerAccessPolicy.isAllowed(_state.value.activeRole, OwnerSensitiveAction.MANAGE_BANK_ACCOUNT)) {
            _state.update { it.copy(feedbackMessage = "تغییر وضعیت کیف پول نیازمند نقش مالک است.", feedbackIsError = true) }
            return
        }
        runMutation(if (active) "شبکه کیف پول فعال شد." else "شبکه کیف پول غیرفعال شد.") {
            val res = ownerRepository.toggleWallet(walletId, active)
            if (res is RepoResult.Success) loadWallets()
            res
        }
    }

    fun approveSettlementReview(merchantId: String) {
        if (!OwnerAccessPolicy.isAllowed(_state.value.activeRole, OwnerSensitiveAction.CONFIRM_ORDER_MATCH)) {
            _state.update { it.copy(feedbackMessage = "بررسی تسویه نیازمند نقش عملیات یا مالک است.", feedbackIsError = true) }
            return
        }
        runMutation("بررسی تسویه فروشگاه تایید و به‌روزرسانی شد.") {
            val res = ownerRepository.approveSettlementReview(merchantId)
            if (res is RepoResult.Success) {
                loadAccounting()
                loadOverview()
                loadOrders()
                if (_state.value.selectedStoreId == merchantId) {
                    loadStoreDetail(merchantId)
                }
            }
            res
        }
    }

    fun clearOneTimeSecret() {
        _state.update { it.copy(oneTimeSecretTitle = null, oneTimeSecretValue = null) }
    }

    fun clearFeedback() {
        _state.update { it.copy(feedbackMessage = null) }
    }

    @Suppress("UNCHECKED_CAST")
    private fun <T> loadInto(
        applyState: (LoadableState<T>) -> Unit,
        call: suspend () -> RepoResult<T>,
    ) {
        val snap = _state.value
        if (snap.appMode == AppMode.DESIGN_PREVIEW) {
            when (snap.previewStateOverride) {
                PreviewStateOverride.LOADING -> {
                    applyState(LoadableState.Loading)
                    return
                }
                PreviewStateOverride.ERROR -> {
                    applyState(
                        LoadableState.Error(
                            message = "خطای شبیه‌سازی‌شده برقراری ارتباط با سرویس داده‌ها (کد 503).",
                            isOffline = false,
                        ),
                    )
                    return
                }
                PreviewStateOverride.PERMISSION_DENIED -> {
                    applyState(
                        LoadableState.Error(
                            message = "محدودیت دسترسی نقش",
                            isPermissionDenied = true,
                            requiredRoleLabel = "مالک سامانه",
                        ),
                    )
                    return
                }
                else -> Unit
            }
        }
        viewModelScope.launch {
            applyState(LoadableState.Loading)
            when (val res = call()) {
                is RepoResult.Success -> applyState(
                    LoadableState.Ready(
                        data = res.value,
                        isOffline = snap.simulateOffline,
                        isStale = snap.simulateStale,
                        lastUpdatedIso = "2026-12-30T08:15:00Z",
                        partialNotice = res.partialNotice,
                    ),
                )
                is RepoResult.Error -> {
                    if (res.isSessionExpired) {
                        _state.update { it.copy(authStage = AuthStage.LOGIN, authError = res.message) }
                    }
                    applyState(
                        LoadableState.Error(
                            message = res.message,
                            isOffline = res.isOffline || snap.simulateOffline,
                            isSessionExpired = res.isSessionExpired,
                            isPermissionDenied = res.isPermissionDenied,
                        ),
                    )
                }
            }
        }
    }

    private fun <T> runMutation(successMessage: String, block: suspend () -> RepoResult<T>) {
        viewModelScope.launch {
            sessionStore.touchActivity()
            _state.update { it.copy(actionBusy = true) }
            when (val res = block()) {
                is RepoResult.Success -> _state.update {
                    it.copy(
                        actionBusy = false,
                        feedbackMessage = successMessage,
                        feedbackIsError = false,
                    )
                }
                is RepoResult.Error -> _state.update {
                    it.copy(
                        actionBusy = false,
                        feedbackMessage = res.message,
                        feedbackIsError = true,
                    )
                }
            }
        }
    }
}
