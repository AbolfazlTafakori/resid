package ir.resid.app.merchant

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import ir.tazhadpay.core.data.AppMode
import ir.tazhadpay.core.data.AppSessionCoordinator
import ir.tazhadpay.core.data.AuthRepository
import ir.tazhadpay.core.data.MerchantPortalRepository
import ir.tazhadpay.core.data.PreviewFixtures
import ir.tazhadpay.core.data.RepoResult
import ir.tazhadpay.core.domain.AppRole
import ir.tazhadpay.core.domain.AuthUserModel
import ir.tazhadpay.core.domain.BankAccountItem
import ir.tazhadpay.core.domain.BankMessageItem
import ir.tazhadpay.core.domain.DeviceItemModel
import ir.tazhadpay.core.domain.LoadableState
import ir.tazhadpay.core.domain.MerchantApiKeyModel
import ir.tazhadpay.core.domain.MerchantMembershipModel
import ir.tazhadpay.core.domain.MerchantPortalDashboardModel
import ir.tazhadpay.core.domain.OrderSummaryItem
import ir.tazhadpay.core.domain.WebhookDeliveryModel
import ir.tazhadpay.core.domain.WebhookEndpointModel
import ir.tazhadpay.core.format.CurrencyDisplayMode
import ir.tazhadpay.core.format.PersianFormatters
import ir.tazhadpay.core.net.DynamicBaseUrlStore
import ir.tazhadpay.core.security.SecureSessionStore
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

enum class MerchantSection(val labelFa: String) {
    OVERVIEW("نمای کلی"),
    SALES_AND_SETTLEMENT("فروش و تسویه"),
    ORDERS_AND_LINKS("سفارش‌ها و لینک‌ها"),
    MESSAGES_AND_UNMATCHED("پیامک‌ها و مغایرت‌ها"),
    LOCAL_RELAY("رله محلی دستگاه"),
    BANK_ACCOUNTS("حساب‌های بانکی فروشگاه"),
    DEVICES("دستگاه‌های فروشگاه"),
    WEBHOOKS("وب‌هوک‌های فروشگاه"),
    API_KEYS("کلیدهای API"),
    SETTINGS("تنظیمات و امنیت"),
}

data class MerchantPortalUiState(
    val authenticated: Boolean = false,
    val appMode: AppMode = AppMode.LIVE,
    val user: AuthUserModel? = null,
    val isLocked: Boolean = false,
    val hasPinLock: Boolean = false,
    val sessionTimeoutMinutes: Int = 15,
    val serverUrl: String = "https://api.tazhadpay.example",
    val loginEmail: String = "",
    val loginPassword: String = "",
    val loginTotp: String = "",
    val authBusy: Boolean = false,
    val authError: String? = null,
    val currencyMode: CurrencyDisplayMode = CurrencyDisplayMode.TOMAN,
    val salesDays: Int = 30,
    val section: MerchantSection = MerchantSection.OVERVIEW,
    val dashboardState: LoadableState<MerchantPortalDashboardModel> = LoadableState.Loading,
    val ordersState: LoadableState<List<OrderSummaryItem>> = LoadableState.Loading,
    val cardsState: LoadableState<List<BankAccountItem>> = LoadableState.Loading,
    val devicesState: LoadableState<List<DeviceItemModel>> = LoadableState.Loading,
    val messagesState: LoadableState<List<BankMessageItem>> = LoadableState.Loading,
    val unmatchedState: LoadableState<List<BankMessageItem>> = LoadableState.Loading,
    val webhooksState: LoadableState<Pair<List<WebhookEndpointModel>, List<WebhookDeliveryModel>>> = LoadableState.Loading,
    val apiKeysState: LoadableState<List<MerchantApiKeyModel>> = LoadableState.Loading,
    val feedbackMessage: String? = null,
) {
    val storeName: String
        get() = user?.memberships?.firstOrNull()?.merchantName ?: "فروشگاه پذیرنده"
}

@HiltViewModel
class MerchantPortalViewModel @Inject constructor(
    private val authRepository: AuthRepository,
    private val portalRepository: MerchantPortalRepository,
    private val sessionStore: SecureSessionStore,
    private val coordinator: AppSessionCoordinator,
    private val baseUrlStore: DynamicBaseUrlStore,
) : ViewModel() {

    private val _state = MutableStateFlow(MerchantPortalUiState(serverUrl = baseUrlStore.baseUrl))
    val state: StateFlow<MerchantPortalUiState> = _state.asStateFlow()

    init {
        val snap = sessionStore.readSession()
        _state.update {
            it.copy(
                loginEmail = snap.email,
                hasPinLock = snap.hasPinLock,
                sessionTimeoutMinutes = snap.sessionTimeoutMinutes,
            )
        }
        if (snap.isAuthenticated && snap.userRole == AppRole.MERCHANT.wire) {
            viewModelScope.launch {
                val me = authRepository.loadMe()
                if (me is RepoResult.Success && MerchantIsolationPolicy.canEnterMerchantApp(me.value)) {
                    _state.update {
                        it.copy(
                            authenticated = true,
                            user = me.value,
                            isLocked = snap.hasPinLock && sessionStore.isSessionTimedOut(),
                        )
                    }
                    refreshMerchantData()
                }
            }
        }
    }

    fun updateLogin(
        serverUrl: String = _state.value.serverUrl,
        email: String = _state.value.loginEmail,
        password: String = _state.value.loginPassword,
        totp: String = _state.value.loginTotp,
    ) {
        _state.update {
            it.copy(
                serverUrl = serverUrl,
                loginEmail = email,
                loginPassword = password,
                loginTotp = PersianFormatters.normalizeDigits(totp).filter { c -> c.isDigit() }.take(6),
                authError = null,
            )
        }
    }

    fun signInLive() {
        val cur = _state.value
        if (cur.loginEmail.isBlank() || cur.loginPassword.isBlank()) {
            _state.update { it.copy(authError = "ایمیل و رمز عبور پذیرنده را وارد کنید.") }
            return
        }
        coordinator.setLiveMode(cur.serverUrl)
        _state.update { it.copy(authBusy = true, authError = null, appMode = AppMode.LIVE) }
        viewModelScope.launch {
            when (val res = authRepository.login(cur.loginEmail, cur.loginPassword, cur.loginTotp, rememberMe = true)) {
                is RepoResult.Success -> {
                    val user = res.value
                    if (!MerchantIsolationPolicy.canEnterMerchantApp(user)) {
                        authRepository.logout()
                        _state.update {
                            it.copy(
                                authBusy = false,
                                authError = "این اپلیکیشن منحصراً برای پذیرندگان است. حساب‌های مالک/عملیات باید از اپ «تژاد پی عملیات مالک» استفاده کنند.",
                            )
                        }
                        return@launch
                    }
                    _state.update {
                        it.copy(
                            authBusy = false,
                            authenticated = true,
                            user = user,
                            loginPassword = "",
                            loginTotp = "",
                        )
                    }
                    refreshMerchantData()
                }
                is RepoResult.Error -> _state.update { it.copy(authBusy = false, authError = res.message) }
            }
        }
    }

    fun enterMerchantDesignPreview() {
        val store = PreviewFixtures.stores.first()
        val merchantPreviewUser = AuthUserModel(
            id = "usr-merchant-preview",
            email = "merchant@${store.slug}.ir",
            role = AppRole.MERCHANT,
            totpEnabled = true,
            mustChangePassword = false,
            totpRequired = false,
            requiresSecuritySetup = false,
            memberships = listOf(MerchantMembershipModel(store.id, store.name, AppRole.MERCHANT)),
            tenancyMode = "single",
        )
        coordinator.enterDesignPreview(AppRole.MERCHANT, merchantPreviewUser.email)
        _state.update {
            it.copy(
                appMode = AppMode.DESIGN_PREVIEW,
                authenticated = true,
                user = merchantPreviewUser,
                isLocked = false,
                authError = null,
            )
        }
        refreshMerchantData()
    }

    fun selectSection(section: MerchantSection) {
        sessionStore.touchActivity()
        _state.update { it.copy(section = section) }
        when (section) {
            MerchantSection.OVERVIEW, MerchantSection.SALES_AND_SETTLEMENT -> loadDashboard()
            MerchantSection.ORDERS_AND_LINKS -> loadOrders()
            MerchantSection.MESSAGES_AND_UNMATCHED -> {
                loadMessages()
                loadUnmatched()
            }
            MerchantSection.BANK_ACCOUNTS -> loadCards()
            MerchantSection.DEVICES -> loadDevices()
            MerchantSection.WEBHOOKS -> loadWebhooks()
            MerchantSection.API_KEYS -> loadApiKeys()
            MerchantSection.LOCAL_RELAY, MerchantSection.SETTINGS -> Unit
        }
    }

    fun setCurrencyMode(mode: CurrencyDisplayMode) {
        _state.update { it.copy(currencyMode = mode) }
    }

    fun setSalesDays(days: Int) {
        _state.update { it.copy(salesDays = days) }
        loadDashboard()
    }

    fun setPin(pin: String) {
        if (pin.length < 4) {
            _state.update { it.copy(feedbackMessage = "پین باید حداقل ۴ رقم باشد.") }
            return
        }
        sessionStore.setPin(pin)
        _state.update { it.copy(hasPinLock = true, feedbackMessage = "قفل پین پذیرنده ذخیره شد.") }
    }

    fun unlockWithPin(pin: String): Boolean {
        val ok = sessionStore.verifyPin(pin)
        if (ok) {
            sessionStore.touchActivity()
            _state.update { it.copy(isLocked = false) }
        }
        return ok
    }

    fun lockNow() {
        if (_state.value.hasPinLock) _state.update { it.copy(isLocked = true) }
    }

    fun checkTimeoutOnResume() {
        if (_state.value.authenticated && _state.value.hasPinLock && sessionStore.isSessionTimedOut()) {
            _state.update { it.copy(isLocked = true) }
        }
    }

    fun signOut() {
        viewModelScope.launch {
            authRepository.logout()
            _state.update { MerchantPortalUiState(serverUrl = baseUrlStore.baseUrl) }
        }
    }

    fun refreshMerchantData() {
        loadDashboard()
        loadOrders()
        loadMessages()
        loadUnmatched()
    }

    fun loadDashboard() = loadInto(
        applyState = { s -> _state.update { it.copy(dashboardState = s) } },
        call = { portalRepository.getDashboard(_state.value.salesDays) },
    )

    fun loadOrders() = loadInto(
        applyState = { s -> _state.update { it.copy(ordersState = s) } },
        call = { portalRepository.listOwnOrders(null) },
    )

    fun loadCards() = loadInto(
        applyState = { s -> _state.update { it.copy(cardsState = s) } },
        call = { portalRepository.listOwnCards() },
    )

    fun loadDevices() = loadInto(
        applyState = { s -> _state.update { it.copy(devicesState = s) } },
        call = { portalRepository.listOwnDevices() },
    )

    fun loadMessages() = loadInto(
        applyState = { s -> _state.update { it.copy(messagesState = s) } },
        call = { portalRepository.listOwnMessages() },
    )

    fun loadUnmatched() = loadInto(
        applyState = { s -> _state.update { it.copy(unmatchedState = s) } },
        call = { portalRepository.listOwnUnmatched() },
    )

    fun loadWebhooks() = loadInto(
        applyState = { s -> _state.update { it.copy(webhooksState = s) } },
        call = { portalRepository.listOwnWebhooks() },
    )

    fun loadApiKeys() = loadInto(
        applyState = { s -> _state.update { it.copy(apiKeysState = s) } },
        call = { portalRepository.listOwnApiKeys() },
    )

    fun confirmOwnUnmatched(inboundId: String, orderId: String) {
        viewModelScope.launch {
            when (val res = portalRepository.confirmOwnUnmatched(inboundId, orderId)) {
                is RepoResult.Success -> {
                    _state.update { it.copy(feedbackMessage = "واریز با سفارش فروشگاه تطبیق داده شد.") }
                    loadUnmatched()
                    loadMessages()
                    loadOrders()
                }
                is RepoResult.Error -> _state.update { it.copy(feedbackMessage = res.message) }
            }
        }
    }

    fun clearFeedback() {
        _state.update { it.copy(feedbackMessage = null) }
    }

    private fun <T> loadInto(
        applyState: (LoadableState<T>) -> Unit,
        call: suspend () -> RepoResult<T>,
    ) {
        viewModelScope.launch {
            applyState(LoadableState.Loading)
            when (val res = call()) {
                is RepoResult.Success -> applyState(LoadableState.Ready(data = res.value, partialNotice = res.partialNotice))
                is RepoResult.Error -> applyState(
                    LoadableState.Error(
                        message = res.message,
                        isOffline = res.isOffline,
                        isSessionExpired = res.isSessionExpired,
                        isPermissionDenied = res.isPermissionDenied,
                    ),
                )
            }
        }
    }
}
