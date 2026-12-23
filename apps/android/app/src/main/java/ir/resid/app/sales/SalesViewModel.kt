package ir.resid.app.sales

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import ir.resid.app.BuildConfig
import ir.resid.app.data.db.DeviceConfigDao
import ir.resid.app.data.db.ReportShopDao
import ir.resid.app.data.db.ReportShopEntity
import ir.resid.app.data.net.CryptoUtils
import ir.resid.app.data.net.ReportConnectRequest
import ir.resid.app.data.net.ResidApiService
import ir.resid.app.data.net.SalesReportResponse
import ir.resid.app.data.net.UrlPolicy
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.joinAll
import kotlinx.coroutines.launch
import javax.inject.Inject

/** One shop with its own numbers and its own error, so a failing shop never hides the others. */
data class ShopReport(
    val shop: ReportShopEntity,
    val report: SalesReportResponse? = null,
    val error: String? = null,
)

data class SalesUiState(
    val shops: List<ShopReport> = emptyList(),
    val days: Int = 30,
    val loading: Boolean = false,
    val connecting: Boolean = false,
    val connectError: String? = null,
    /** Changes every time a shop is added, so that the form can close. */
    val connectedCount: Int = 0,
    val suggestedBaseUrl: String = "https://",
    /** The phone only shows sales: it relays nothing and asks for no permission. */
    val accountantOnly: Boolean = false,
) {
    val totalRial: Long get() = shops.sumOf { it.report?.shop?.grossRial ?: 0L }
    val totalCount: Int get() = shops.sumOf { it.report?.shop?.paidCount ?: 0 }
}

private const val PREF_ACCOUNTANT_ONLY = "accountant_only"

@HiltViewModel
class SalesViewModel @Inject constructor(
    @ApplicationContext context: Context,
    private val shopDao: ReportShopDao,
    private val deviceConfigDao: DeviceConfigDao,
    private val api: ResidApiService,
) : ViewModel() {
    private val prefs = context.getSharedPreferences("resid_prefs", Context.MODE_PRIVATE)
    private val mutableState = MutableStateFlow(
        SalesUiState(accountantOnly = prefs.getBoolean(PREF_ACCOUNTANT_ONLY, false)),
    )
    private var loadJob: Job? = null

    val state: StateFlow<SalesUiState> = mutableState.asStateFlow()

    init {
        viewModelScope.launch {
            shopDao.observeAll().collect { saved ->
                val baseUrl = saved.lastOrNull()?.baseUrl ?: deviceConfigDao.get()?.baseUrl
                mutableState.update { state ->
                    state.copy(
                        shops = saved.map { shop ->
                            state.shops.find { it.shop == shop } ?: ShopReport(shop)
                        },
                        suggestedBaseUrl = baseUrl?.takeIf { it.isNotBlank() } ?: "https://",
                    )
                }
                refresh()
            }
        }
    }

    fun setAccountantOnly(enabled: Boolean) {
        prefs.edit().putBoolean(PREF_ACCOUNTANT_ONLY, enabled).apply()
        mutableState.update { it.copy(accountantOnly = enabled) }
    }

    fun selectDays(days: Int) {
        if (days == mutableState.value.days) return
        // Numbers of another period must not stay under the new title.
        mutableState.update { state ->
            state.copy(days = days, shops = state.shops.map { ShopReport(it.shop) })
        }
        refresh()
    }

    fun refresh() {
        loadJob?.cancel()
        val shops = mutableState.value.shops.map { it.shop }
        if (shops.isEmpty()) {
            mutableState.update { it.copy(loading = false) }
            return
        }
        val days = mutableState.value.days
        loadJob = viewModelScope.launch {
            mutableState.update { it.copy(loading = true) }
            shops.map { shop -> launch { loadShop(shop, days) } }.joinAll()
            mutableState.update { it.copy(loading = false) }
        }
    }

    private suspend fun loadShop(shop: ReportShopEntity, days: Int) {
        try {
            val response = api.shopSales(shop.baseUrl, "Bearer ${shop.token}", days)
            val report = response.body()
            if (response.isSuccessful && report != null) {
                updateShop(shop) { it.copy(report = report, error = null) }
            } else {
                val revoked = response.code() == 401
                updateShop(shop) {
                    it.copy(
                        report = if (revoked) null else it.report,
                        error = ReportErrors.forSales(response.code()),
                    )
                }
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            updateShop(shop) { it.copy(error = ReportErrors.OFFLINE) }
        }
    }

    private fun updateShop(shop: ReportShopEntity, change: (ShopReport) -> ShopReport) {
        mutableState.update { state ->
            state.copy(shops = state.shops.map { if (it.shop == shop) change(it) else it })
        }
    }

    fun clearConnectError() {
        mutableState.update { it.copy(connectError = null) }
    }

    fun connect(rawBaseUrl: String, rawCode: String) {
        if (mutableState.value.connecting) return
        val code = CryptoUtils.normalizeInputDigits(rawCode).filter { it.isDigit() }
        val baseUrl = rawBaseUrl.trim().trimEnd('/')
        viewModelScope.launch {
            val config = deviceConfigDao.get()
            val address = UrlPolicy.validate(
                rawUrl = baseUrl,
                allowCleartextBuild = BuildConfig.ALLOW_CLEARTEXT,
                devOverrideEnabled = config?.devOverrideEnabled == true,
                devOverrideCode = config?.devOverrideCode,
            )
            val problem = when {
                !address.allowed -> address.reasonFa ?: "آدرس سرور درست نیست"
                code.length != 8 -> "کد دسترسی 8 رقم است"
                else -> null
            }
            if (problem != null) {
                mutableState.update { it.copy(connectError = problem) }
                return@launch
            }
            mutableState.update { it.copy(connecting = true, connectError = null) }
            val error = exchangeCode(baseUrl, code)
            mutableState.update {
                it.copy(
                    connecting = false,
                    connectError = error,
                    connectedCount = if (error == null) it.connectedCount + 1 else it.connectedCount,
                )
            }
        }
    }

    /** Returns what went wrong, or null once the shop is saved. */
    private suspend fun exchangeCode(baseUrl: String, code: String): String? = try {
        val response = api.connectReport(baseUrl, ReportConnectRequest(code))
        val access = response.body()
        if (response.isSuccessful && access != null) {
            shopDao.save(
                ReportShopEntity(
                    merchantId = access.merchantId,
                    name = access.merchantName,
                    baseUrl = baseUrl,
                    token = access.token,
                ),
            )
            null
        } else {
            ReportErrors.forConnect(response.errorBody()?.string(), response.code())
        }
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        ReportErrors.OFFLINE
    }

    fun remove(shop: ReportShopEntity) {
        viewModelScope.launch { shopDao.delete(shop.merchantId) }
    }
}
