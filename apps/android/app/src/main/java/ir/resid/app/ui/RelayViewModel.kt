package ir.resid.app.ui

import android.app.AlarmManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.PowerManager
import android.telephony.TelephonyManager
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import ir.resid.app.BuildConfig
import ir.resid.app.data.db.AllowedPackageDao
import ir.resid.app.data.db.AllowedPackageEntity
import ir.resid.app.data.db.AllowedSmsSenderDao
import ir.resid.app.data.db.AllowedSmsSenderEntity
import ir.resid.app.data.db.DeviceConfigDao
import ir.resid.app.data.db.DeviceConfigEntity
import ir.resid.app.data.db.EventLogDao
import ir.resid.app.data.db.EventLogEntity
import ir.resid.app.data.db.EventLogger
import ir.resid.app.data.db.PendingMessageDao
import ir.resid.app.data.db.PendingMessageEntity
import ir.resid.app.data.db.SeenSmsSenderDao
import ir.resid.app.data.db.SeenSmsSenderEntity
import ir.resid.app.data.net.AppLatestResponse
import ir.resid.app.data.net.CryptoUtils
import ir.resid.app.data.net.PairDeviceRequest
import ir.resid.app.data.net.PairingErrorMapper
import ir.resid.app.data.net.ResidApiService
import ir.resid.app.data.net.UrlPolicy
import ir.resid.app.data.sms.BankSmsPreset
import ir.resid.app.data.sms.SmsSenderMatcher
import ir.resid.app.oem.OemGuidance
import ir.resid.app.oem.OemHelper
import ir.resid.app.service.RelayForegroundService
import ir.resid.app.sync.WorkScheduler
import ir.resid.app.update.AppUpdateManager
import ir.resid.app.update.UpdateDecision
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.time.ZoneId
import java.time.ZonedDateTime
import java.util.UUID
import javax.inject.Inject

data class DiagnosticsState(
    val receiveSmsGranted: Boolean = false,
    val postNotifsGranted: Boolean = true,
    val notificationListenerEnabled: Boolean = false,
    val ignoringBatteryOptimizations: Boolean = false,
    val exactAlarmAllowed: Boolean = true,
)

data class ConnectionTestStatus(
    val testing: Boolean = false,
    val ok: Boolean? = null,
    val message: String? = null,
)

sealed interface UpdateUiState {
    data object Idle : UpdateUiState
    data object Checking : UpdateUiState
    data class UpToDate(val manualNotice: Boolean = false) : UpdateUiState
    data class Available(
        val latest: AppLatestResponse,
        val blocking: Boolean,
        val belowMinimumSupported: Boolean,
    ) : UpdateUiState
    data class Downloading(
        val latest: AppLatestResponse,
        val blocking: Boolean,
    ) : UpdateUiState
    data class NeedsInstallPermission(
        val latest: AppLatestResponse,
        val apkFile: File,
        val blocking: Boolean,
    ) : UpdateUiState
    data class Error(
        val message: String,
        val blocking: Boolean = false,
        val latest: AppLatestResponse? = null,
    ) : UpdateUiState
}

data class RelayUiState(
    val config: DeviceConfigEntity? = null,
    val deviceLabel: String = "",
    val onboardingWizardStep: Int = 1,
    val onboardingActive: Boolean = false,
    val pendingCount: Int = 0,
    val deadLetterCount: Int = 0,
    val deviceRejected: Boolean = false,
    val todayRelayedCount: Int = 0,
    val lastCaptureMs: Long? = null,
    val recentMessages: List<PendingMessageEntity> = emptyList(),
    val allowedPackages: List<String> = emptyList(),
    val allowedSmsSenders: List<AllowedSmsSenderEntity> = emptyList(),
    val seenSmsSenders: List<SeenSmsSenderEntity> = emptyList(),
    val eventLogs: List<EventLogEntity> = emptyList(),
    val isPairing: Boolean = false,
    val pairingError: String? = null,
    val connectionTest: ConnectionTestStatus = ConnectionTestStatus(),
    val updateUiState: UpdateUiState = UpdateUiState.Idle,
    val oemGuidance: OemGuidance = OemHelper.getGuidance(),
    val simCount: Int = 1,
)

private fun tehranStartOfDayMs(): Long {
    val zone = ZoneId.of("Asia/Tehran")
    return ZonedDateTime.now(zone).toLocalDate().atStartOfDay(zone).toInstant().toEpochMilli()
}

@HiltViewModel
class RelayViewModel @Inject constructor(
    @ApplicationContext private val context: Context,
    private val deviceConfigDao: DeviceConfigDao,
    private val pendingMessageDao: PendingMessageDao,
    private val allowedPackageDao: AllowedPackageDao,
    private val allowedSmsSenderDao: AllowedSmsSenderDao,
    private val seenSmsSenderDao: SeenSmsSenderDao,
    private val eventLogDao: EventLogDao,
    private val eventLogger: EventLogger,
    private val appUpdateManager: AppUpdateManager,
    private val apiService: ResidApiService,
) : ViewModel() {

    private val prefs = context.getSharedPreferences("resid_prefs", Context.MODE_PRIVATE)

    private val pairingProgress = MutableStateFlow(false)
    private val pairingError = MutableStateFlow<String?>(null)
    private val diagnosticsState = MutableStateFlow(readDiagnostics())
    private val deviceLabelState = MutableStateFlow(prefs.getString("device_label", "") ?: "")
    private val onboardingWizardStepState = MutableStateFlow(1)
    private val onboardingActiveState = MutableStateFlow(false)
    private val connectionTestState = MutableStateFlow(ConnectionTestStatus())
    private val updateState = MutableStateFlow<UpdateUiState>(UpdateUiState.Idle)
    private val simCountValue = readSimCount()

    val diagnostics: StateFlow<DiagnosticsState> = diagnosticsState.asStateFlow()

    init {
        viewModelScope.launch {
            val cfg = deviceConfigDao.get()
            if (cfg != null && cfg.isPaired) {
                WorkScheduler.ensurePeriodicSafetyNet(context)
                checkForUpdates(manual = false)
            }
        }
    }

    private val filterFlows = combine(
        allowedPackageDao.observeAll(),
        allowedSmsSenderDao.observeAll(),
        seenSmsSenderDao.observeRecent(),
        eventLogDao.observeRecent(500),
    ) { packages, senders, seen, logs ->
        FilterDbSnapshot(
            allowedPackages = packages,
            allowedSmsSenders = senders,
            seenSmsSenders = seen,
            eventLogs = logs,
        )
    }

    private val pendingStatsFlow = combine(
        deviceConfigDao.observe(),
        pendingMessageDao.observePendingCount(),
        pendingMessageDao.observeDeadLetterCount(),
        pendingMessageDao.observeCountSince(tehranStartOfDayMs()),
    ) { config, pendingCount, deadLetterCount, todayRelayedCount ->
        PendingStatsSnapshot(
            config = config,
            pendingCount = pendingCount,
            deadLetterCount = deadLetterCount,
            todayRelayedCount = todayRelayedCount,
        )
    }

    private val recentMessagesFlow = combine(
        pendingMessageDao.observeLastCaptureMs(),
        pendingMessageDao.observeRecent(20),
        pendingMessageDao.observeDeviceRejectedCount(),
    ) { lastCaptureMs, recentMessages, deviceRejectedCount ->
        Triple(lastCaptureMs, recentMessages, deviceRejectedCount > 0)
    }

    private val baseDataFlow = combine(
        pendingStatsFlow,
        recentMessagesFlow,
        filterFlows,
    ) { stats, recent, filters ->
        BaseDbSnapshot(
            config = stats.config,
            pendingCount = stats.pendingCount,
            deadLetterCount = stats.deadLetterCount,
            todayRelayedCount = stats.todayRelayedCount,
            lastCaptureMs = recent.first,
            recentMessages = recent.second,
            deviceRejected = recent.third,
            allowedPackages = filters.allowedPackages,
            allowedSmsSenders = filters.allowedSmsSenders,
            seenSmsSenders = filters.seenSmsSenders,
            eventLogs = filters.eventLogs,
        )
    }

    private val metaPairFlow = combine(
        pairingProgress,
        pairingError,
        deviceLabelState,
        onboardingWizardStepState,
    ) { isPairing, error, label, step ->
        PairingCoreSnapshot(
            isPairing = isPairing,
            pairingError = error,
            deviceLabel = label,
            onboardingWizardStep = step,
        )
    }

    private val metaExtraFlow = combine(
        onboardingActiveState,
        connectionTestState,
        updateState,
    ) { active, connTest, updState ->
        Triple(active, connTest, updState)
    }

    private val metaUiFlow = combine(
        metaPairFlow,
        metaExtraFlow,
    ) { core, extra ->
        MetaUiSnapshot(
            isPairing = core.isPairing,
            pairingError = core.pairingError,
            deviceLabel = core.deviceLabel,
            onboardingWizardStep = core.onboardingWizardStep,
            onboardingActive = extra.first,
            connectionTest = extra.second,
            updateUiState = extra.third,
        )
    }

    val uiState: StateFlow<RelayUiState> = combine(baseDataFlow, metaUiFlow) { db, ui ->
        RelayUiState(
            config = db.config,
            deviceLabel = ui.deviceLabel,
            onboardingWizardStep = ui.onboardingWizardStep,
            onboardingActive = ui.onboardingActive,
            pendingCount = db.pendingCount,
            deadLetterCount = db.deadLetterCount,
            deviceRejected = db.deviceRejected,
            todayRelayedCount = db.todayRelayedCount,
            lastCaptureMs = db.lastCaptureMs,
            recentMessages = db.recentMessages,
            allowedPackages = db.allowedPackages,
            allowedSmsSenders = db.allowedSmsSenders,
            seenSmsSenders = db.seenSmsSenders,
            eventLogs = db.eventLogs,
            isPairing = ui.isPairing,
            pairingError = ui.pairingError,
            connectionTest = ui.connectionTest,
            updateUiState = ui.updateUiState,
            oemGuidance = OemHelper.getGuidance(),
            simCount = simCountValue,
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = RelayUiState(simCount = simCountValue),
    )

    fun refreshDiagnostics() {
        diagnosticsState.value = readDiagnostics()
    }

    fun setOnboardingStep(step: Int) {
        onboardingWizardStepState.value = step.coerceIn(1, 4)
    }

    fun finishOnboarding() {
        onboardingActiveState.value = false
        onboardingWizardStepState.value = 1
        refreshDiagnostics()
        RelayForegroundService.start(context)
        WorkScheduler.ensurePeriodicSafetyNet(context)
        WorkScheduler.enqueueHeartbeat(context)
        WorkScheduler.enqueueSync(context)
        checkForUpdates(manual = false)
    }

    fun pairDevice(
        baseUrl: String,
        rawCode: String,
        label: String,
        devOverrideEnabled: Boolean = false,
        devOverrideCode: String = "",
    ) {
        val cleanCode = CryptoUtils.normalizeInputDigits(rawCode).filter { it.isDigit() }
        if (cleanCode.length != 8) {
            pairingError.value = "کد جفت‌سازی باید دقیقاً 8 رقم باشد"
            return
        }

        val normalizedUrl = baseUrl.trim().trimEnd('/')
        val cleanOverrideCode = devOverrideCode.trim()
        val urlCheck = UrlPolicy.validate(
            rawUrl = normalizedUrl,
            allowCleartextBuild = BuildConfig.ALLOW_CLEARTEXT,
            devOverrideEnabled = devOverrideEnabled,
            devOverrideCode = cleanOverrideCode,
        )
        if (!urlCheck.allowed) {
            pairingError.value = urlCheck.reasonFa ?: "نشانی سرور نامعتبر است"
            return
        }

        viewModelScope.launch {
            pairingProgress.value = true
            pairingError.value = null
            onboardingActiveState.value = true
            try {
                val cleanLabel = label.trim()
                val existing = deviceConfigDao.get()
                val deviceUuid = existing?.deviceUuid ?: UUID.randomUUID().toString()
                val effectiveOverride = devOverrideEnabled && urlCheck.isDevOverrideHttp

                val response = apiService.pair(
                    overrideBaseUrl = normalizedUrl,
                    devOverride = if (effectiveOverride) "true" else null,
                    devOverrideCode = if (effectiveOverride) cleanOverrideCode else null,
                    body = PairDeviceRequest(
                        pairingCode = cleanCode,
                        deviceUuid = deviceUuid,
                        label = cleanLabel.ifEmpty { null },
                        appVersion = BuildConfig.VERSION_NAME,
                        versionCode = BuildConfig.VERSION_CODE,
                        model = Build.MODEL,
                        manufacturer = Build.MANUFACTURER,
                        androidVersion = Build.VERSION.RELEASE,
                        devOverride = if (effectiveOverride) true else null,
                        devOverrideCode = if (effectiveOverride) cleanOverrideCode else null,
                    ),
                )

                if (!response.isSuccessful || response.body() == null) {
                    val code = response.code()
                    val errText = response.errorBody()?.string()
                    val mapped = PairingErrorMapper.fromErrorBody(errText, code)
                    pairingError.value = mapped
                    eventLogger.warn("PAIRING", "جفت‌سازی ناموفق بود", "HTTP $code | $mapped")
                    onboardingActiveState.value = false
                    return@launch
                }

                val body = response.body()!!
                prefs.edit().putString("device_label", cleanLabel.ifEmpty { "گوشی صندوق" }).apply()
                deviceLabelState.value = cleanLabel.ifEmpty { "گوشی صندوق" }

                deviceConfigDao.upsert(
                    DeviceConfigEntity(
                        id = 1,
                        baseUrl = normalizedUrl,
                        deviceUuid = deviceUuid,
                        deviceId = body.deviceId,
                        deviceSecret = body.deviceSecret,
                        merchantId = body.merchantId,
                        cardId = body.cardId,
                        pairedAtMs = System.currentTimeMillis(),
                        devOverrideEnabled = effectiveOverride && body.devOverride,
                        devOverrideCode = if (effectiveOverride && body.devOverride) cleanOverrideCode else null,
                    ),
                )

                allowedPackageDao.deleteAll()
                allowedPackageDao.insertAll(
                    body.allowedPackages.map { AllowedPackageEntity(it) },
                )

                eventLogger.info(
                    "PAIRING",
                    "گوشی با موفقیت به سرور متصل شد",
                    "deviceId=${body.deviceId} devOverride=${body.devOverride}",
                )
                RelayForegroundService.start(context)
                WorkScheduler.ensurePeriodicSafetyNet(context)
                WorkScheduler.enqueueHeartbeat(context)
                WorkScheduler.enqueueSync(context)
                onboardingWizardStepState.value = 2
            } catch (e: Exception) {
                pairingError.value = e.message ?: "خطا در ارتباط با سرور"
                eventLogger.error("PAIRING", "خطای شبکه هنگام جفت‌سازی", e.message)
                onboardingActiveState.value = false
            } finally {
                pairingProgress.value = false
            }
        }
    }

    fun updateSettings(
        baseUrl: String,
        label: String,
        devOverrideEnabled: Boolean = false,
        devOverrideCode: String = "",
    ) {
        viewModelScope.launch {
            val normalizedUrl = baseUrl.trim().trimEnd('/')
            val cleanLabel = label.trim()
            val cleanOverrideCode = devOverrideCode.trim()

            if (normalizedUrl.isNotEmpty()) {
                val urlCheck = UrlPolicy.validate(
                    rawUrl = normalizedUrl,
                    allowCleartextBuild = BuildConfig.ALLOW_CLEARTEXT,
                    devOverrideEnabled = devOverrideEnabled,
                    devOverrideCode = cleanOverrideCode,
                )
                if (!urlCheck.allowed) {
                    connectionTestState.value = ConnectionTestStatus(
                        ok = false,
                        message = urlCheck.reasonFa ?: "نشانی سرور نامعتبر است.",
                    )
                    return@launch
                }
            }

            prefs.edit().putString("device_label", cleanLabel).apply()
            deviceLabelState.value = cleanLabel

            val existing = deviceConfigDao.get()
            if (existing != null) {
                val nextUrl = normalizedUrl.ifEmpty { existing.baseUrl }
                val keepOverride = devOverrideEnabled && nextUrl.startsWith("http://")
                deviceConfigDao.upsert(
                    existing.copy(
                        baseUrl = nextUrl,
                        devOverrideEnabled = keepOverride,
                        devOverrideCode = if (keepOverride) cleanOverrideCode else null,
                    ),
                )
                if (existing.isPaired) {
                    WorkScheduler.enqueueHeartbeat(context)
                }
            }
            eventLogger.info("SETTINGS", "تنظیمات اتصال ذخیره شد", normalizedUrl)
            connectionTestState.value = ConnectionTestStatus(
                ok = true,
                message = "تنظیمات ذخیره شد",
            )
        }
    }

    fun setWatchedSimSlot(slot: Int) {
        viewModelScope.launch {
            deviceConfigDao.updateWatchedSimSlot(slot)
            eventLogger.info("SETTINGS", "فیلتر سیم‌کارت تغییر کرد", "watchedSimSlot=$slot")
        }
    }

    fun setRestrictSmsToSelected(enabled: Boolean) {
        viewModelScope.launch {
            deviceConfigDao.updateRestrictSmsToSelected(enabled)
            eventLogger.info(
                "PRIVACY",
                if (enabled) "فیلتر انحصاری گفتگوهای انتخاب‌شده فعال شد" else "فیلتر همه پیامک‌های ورودی جدید فعال شد",
                "restrictSmsToSelected=$enabled",
            )
        }
    }

    fun addAllowedSmsSender(rawPattern: String, rawDisplayName: String = "") {
        val pattern = rawPattern.trim()
        val key = SmsSenderMatcher.buildStorageKey(pattern)
        if (key.length < 3) return
        val label = rawDisplayName.trim().ifEmpty { pattern }
        viewModelScope.launch {
            allowedSmsSenderDao.upsert(
                AllowedSmsSenderEntity(
                    normalizedKey = key,
                    displayName = label,
                    senderPattern = pattern,
                ),
            )
            deviceConfigDao.updateRestrictSmsToSelected(true)
            eventLogger.info("PRIVACY", "گفتگوی مجاز جدید افزوده شد", "label=$label pattern=$pattern")
        }
    }

    fun addBankSmsPreset(preset: BankSmsPreset) {
        viewModelScope.launch {
            val now = System.currentTimeMillis()
            val entities = preset.patterns.mapNotNull { pat ->
                val key = SmsSenderMatcher.buildStorageKey(pat)
                if (key.length < 3) null
                else {
                    AllowedSmsSenderEntity(
                        normalizedKey = key,
                        displayName = "${preset.titleFa} ($pat)",
                        senderPattern = pat,
                        addedAtMs = now,
                    )
                }
            }
            if (entities.isNotEmpty()) {
                allowedSmsSenderDao.upsertAll(entities)
                deviceConfigDao.updateRestrictSmsToSelected(true)
                eventLogger.info("PRIVACY", "الگوهای فرستنده بانکی افزوده شد", "bank=${preset.id} count=${entities.size}")
            }
        }
    }

    fun removeAllowedSmsSender(normalizedKey: String) {
        viewModelScope.launch {
            allowedSmsSenderDao.deleteByKey(normalizedKey)
            eventLogger.info("PRIVACY", "فرستنده از فهرست گفتگوهای مجاز حذف شد", "key=$normalizedKey")
        }
    }

    fun clearSeenSmsSenders() {
        viewModelScope.launch {
            seenSmsSenderDao.clearAll()
        }
    }

    fun testConnection(
        overrideBaseUrl: String? = null,
        devOverrideEnabled: Boolean = false,
        devOverrideCode: String = "",
    ) {
        viewModelScope.launch {
            connectionTestState.value = ConnectionTestStatus(testing = true)
            val start = System.currentTimeMillis()
            try {
                val url = overrideBaseUrl?.trim()?.trimEnd('/')?.ifEmpty { null }
                val cleanOverrideCode = devOverrideCode.trim()
                if (url != null) {
                    val urlCheck = UrlPolicy.validate(
                        rawUrl = url,
                        allowCleartextBuild = BuildConfig.ALLOW_CLEARTEXT,
                        devOverrideEnabled = devOverrideEnabled,
                        devOverrideCode = cleanOverrideCode,
                    )
                    if (!urlCheck.allowed) {
                        connectionTestState.value = ConnectionTestStatus(
                            testing = false,
                            ok = false,
                            message = urlCheck.reasonFa ?: "نشانی سرور نامعتبر است",
                        )
                        return@launch
                    }
                }
                val res = apiService.healthz(
                    overrideBaseUrl = url,
                    devOverride = if (devOverrideEnabled) "true" else null,
                    devOverrideCode = if (devOverrideEnabled) cleanOverrideCode else null,
                )
                val latency = (System.currentTimeMillis() - start).coerceAtLeast(1L)
                if (res.isSuccessful) {
                    connectionTestState.value = ConnectionTestStatus(
                        testing = false,
                        ok = true,
                        message = "ارتباط برقرار است ($latency میلی‌ثانیه)",
                    )
                } else {
                    connectionTestState.value = ConnectionTestStatus(
                        testing = false,
                        ok = false,
                        message = "پاسخ ناموفق سرور (کد ${res.code()})",
                    )
                }
            } catch (e: Exception) {
                connectionTestState.value = ConnectionTestStatus(
                    testing = false,
                    ok = false,
                    message = "عدم دسترسی به سرور: ${e.message ?: "خطای شبکه"}",
                )
            }
        }
    }

    fun checkForUpdates(manual: Boolean = false) {
        viewModelScope.launch {
            if (manual) {
                updateState.value = UpdateUiState.Checking
            }
            when (val decision = appUpdateManager.checkForUpdates()) {
                is UpdateDecision.UpdateAvailable -> {
                    updateState.value = UpdateUiState.Available(
                        latest = decision.latest,
                        blocking = decision.blocking,
                        belowMinimumSupported = decision.belowMinimumSupported,
                    )
                }
                UpdateDecision.UpToDate -> {
                    updateState.value = if (manual) UpdateUiState.UpToDate(manualNotice = true) else UpdateUiState.Idle
                }
            }
        }
    }

    fun downloadAndInstallUpdate(latest: AppLatestResponse, blocking: Boolean) {
        viewModelScope.launch {
            updateState.value = UpdateUiState.Downloading(latest = latest, blocking = blocking)
            val result = appUpdateManager.downloadAndVerifyApk(latest)
            result.onSuccess { file ->
                if (!appUpdateManager.canRequestPackageInstalls()) {
                    updateState.value = UpdateUiState.NeedsInstallPermission(
                        latest = latest,
                        apkFile = file,
                        blocking = blocking,
                    )
                } else {
                    val launched = appUpdateManager.launchInstaller(file)
                    if (launched) {
                        if (!blocking) updateState.value = UpdateUiState.Idle
                    } else {
                        updateState.value = UpdateUiState.Error(
                            message = "اجرای نصب‌کننده سیستم ناموفق بود.",
                            blocking = blocking,
                            latest = latest,
                        )
                    }
                }
            }.onFailure { err ->
                updateState.value = UpdateUiState.Error(
                    message = err.message ?: "خطا در دریافت یا تایید فایل بروزرسانی",
                    blocking = blocking,
                    latest = latest,
                )
            }
        }
    }

    fun retryInstallIfPermitted() {
        val current = updateState.value
        if (current is UpdateUiState.NeedsInstallPermission && appUpdateManager.canRequestPackageInstalls()) {
            val launched = appUpdateManager.launchInstaller(current.apkFile)
            if (launched && !current.blocking) {
                updateState.value = UpdateUiState.Idle
            } else if (!launched) {
                updateState.value = UpdateUiState.Error(
                    message = "اجرای نصب‌کننده سیستم ناموفق بود.",
                    blocking = current.blocking,
                    latest = current.latest,
                )
            }
        }
    }

    fun dismissUpdateDialog() {
        val current = updateState.value
        val isBlocking = when (current) {
            is UpdateUiState.Available -> current.blocking
            is UpdateUiState.Downloading -> current.blocking
            is UpdateUiState.NeedsInstallPermission -> current.blocking
            is UpdateUiState.Error -> current.blocking
            else -> false
        }
        if (!isBlocking) {
            updateState.value = UpdateUiState.Idle
        }
    }

    fun openInstallUnknownAppsSettings() {
        context.startActivity(appUpdateManager.createUnknownSourcesSettingsIntent())
    }

    fun retryAllDeadLetters() {
        viewModelScope.launch {
            val resetCount = pendingMessageDao.retryAllDeadLetters()
            if (resetCount > 0) {
                eventLogger.info(
                    "SYNC",
                    "بازنشانی دستی پیام‌های ناموفق انجام شد",
                    "resetCount=$resetCount",
                )
                WorkScheduler.enqueueSync(context)
            }
        }
    }

    suspend fun buildExportLogsShareIntent(levelFilter: String?): Intent? = withContext(Dispatchers.IO) {
        val cfg = deviceConfigDao.get()
        val entries = eventLogDao.getAllDesc(500).filter { entry ->
            levelFilter == null || entry.level == levelFilter
        }
        val sb = StringBuilder()
        sb.appendLine("Resid Relay Diagnostics Log")
        sb.appendLine("Version: ${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE}) allowCleartext=${BuildConfig.ALLOW_CLEARTEXT}")
        sb.appendLine("Device: ${Build.MANUFACTURER} ${Build.MODEL} / Android ${Build.VERSION.RELEASE}")
        sb.appendLine("DeviceId: ${cfg?.deviceId ?: "unpaired"} | WatchedSim: ${cfg?.watchedSimSlot ?: -1}")
        sb.appendLine("Filter: ${levelFilter ?: "ALL"} | Entries: ${entries.size}")
        sb.appendLine("--------------------------------------------------")
        for (item in entries) {
            val ts = CryptoUtils.formatUtcIsoMillis(item.tsMs)
            sb.appendLine("[$ts] [${item.level}] [${item.category}] ${item.message}${item.detail?.let { " | $it" } ?: ""}")
        }
        val safeVersion = BuildConfig.VERSION_NAME.replace(Regex("[^a-zA-Z0-9._-]"), "_")
        val safeDeviceId = (cfg?.deviceId ?: "unpaired").take(12).replace(Regex("[^a-zA-Z0-9._-]"), "_")
        val exportDir = File(context.filesDir, "exports").apply { mkdirs() }
        val exportFile = File(exportDir, "resid-logs-v$safeVersion-$safeDeviceId.txt")
        exportFile.writeText(sb.toString(), Charsets.UTF_8)
        val uri = FileProvider.getUriForFile(
            context,
            "${BuildConfig.APPLICATION_ID}.fileprovider",
            exportFile,
        )
        Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_SUBJECT, "گزارش رویدادهای رله رسید")
            putExtra(Intent.EXTRA_STREAM, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
    }

    fun triggerManualSync() {
        WorkScheduler.enqueueSync(context)
    }

    fun triggerHeartbeat() {
        WorkScheduler.enqueueHeartbeat(context)
    }

    fun refreshAll() {
        refreshDiagnostics()
        triggerHeartbeat()
        triggerManualSync()
    }

    fun startRelayService() {
        RelayForegroundService.start(context)
    }

    fun unpair() {
        viewModelScope.launch {
            deviceConfigDao.clear()
            allowedPackageDao.deleteAll()
            seenSmsSenderDao.clearAll()
            eventLogger.warn("PAIRING", "اتصال دستگاه توسط کاربر لغو شد")
            onboardingActiveState.value = false
            onboardingWizardStepState.value = 1
        }
    }

    private fun readSimCount(): Int {
        val tm = context.getSystemService(Context.TELEPHONY_SERVICE) as? TelephonyManager ?: return 1
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            tm.activeModemCount.coerceAtLeast(1)
        } else {
            @Suppress("DEPRECATION")
            tm.phoneCount.coerceAtLeast(1)
        }
    }

    private fun readDiagnostics(): DiagnosticsState {
        val smsGranted = ContextCompat.checkSelfPermission(
            context,
            android.Manifest.permission.RECEIVE_SMS,
        ) == PackageManager.PERMISSION_GRANTED

        val notifGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(
                context,
                android.Manifest.permission.POST_NOTIFICATIONS,
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }

        val listenerEnabled = NotificationManagerCompat
            .getEnabledListenerPackages(context)
            .contains(context.packageName)

        val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
        val ignoringBattery = pm?.isIgnoringBatteryOptimizations(context.packageName) == true

        val exactAlarm = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager
            am?.canScheduleExactAlarms() == true
        } else {
            true
        }

        return DiagnosticsState(
            receiveSmsGranted = smsGranted,
            postNotifsGranted = notifGranted,
            notificationListenerEnabled = listenerEnabled,
            ignoringBatteryOptimizations = ignoringBattery,
            exactAlarmAllowed = exactAlarm,
        )
    }
}

private data class PendingStatsSnapshot(
    val config: DeviceConfigEntity?,
    val pendingCount: Int,
    val deadLetterCount: Int,
    val todayRelayedCount: Int,
)

private data class PairingCoreSnapshot(
    val isPairing: Boolean,
    val pairingError: String?,
    val deviceLabel: String,
    val onboardingWizardStep: Int,
)

private data class FilterDbSnapshot(
    val allowedPackages: List<String>,
    val allowedSmsSenders: List<AllowedSmsSenderEntity>,
    val seenSmsSenders: List<SeenSmsSenderEntity>,
    val eventLogs: List<EventLogEntity>,
)

private data class BaseDbSnapshot(
    val config: DeviceConfigEntity?,
    val pendingCount: Int,
    val deadLetterCount: Int,
    val todayRelayedCount: Int,
    val lastCaptureMs: Long?,
    val recentMessages: List<PendingMessageEntity>,
    val deviceRejected: Boolean,
    val allowedPackages: List<String>,
    val allowedSmsSenders: List<AllowedSmsSenderEntity>,
    val seenSmsSenders: List<SeenSmsSenderEntity>,
    val eventLogs: List<EventLogEntity>,
)

private data class MetaUiSnapshot(
    val isPairing: Boolean,
    val pairingError: String?,
    val deviceLabel: String,
    val onboardingWizardStep: Int,
    val onboardingActive: Boolean,
    val connectionTest: ConnectionTestStatus,
    val updateUiState: UpdateUiState,
)
