package ir.resid.app

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.BarChart
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.MarkChatRead
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import dagger.hilt.android.AndroidEntryPoint
import ir.resid.app.merchant.MerchantPortalRoot
import ir.resid.app.merchant.MerchantPortalViewModel
import ir.resid.app.sales.SalesScreen
import ir.resid.app.sales.SalesViewModel
import ir.resid.app.ui.ChannelsScreen
import ir.resid.app.ui.DiagnosticsScreen
import ir.resid.app.ui.PairingScreen
import ir.resid.app.ui.RelayViewModel
import ir.resid.app.ui.ResidBrandLogo
import ir.resid.app.ui.ResidRelayTheme
import ir.resid.app.ui.ResidRtlDialog
import ir.resid.app.ui.ResidStatusPill
import ir.resid.app.ui.ResidStatusTone
import ir.resid.app.ui.ResidTheme
import ir.resid.app.ui.SettingsScreen
import ir.resid.app.ui.StatusScreen
import ir.resid.app.ui.UpdateUiState
import kotlinx.coroutines.launch

private const val SALES_TAB = 4

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            val isDarkTheme = isSystemInDarkTheme()
            DisposableEffect(isDarkTheme) {
                enableEdgeToEdge(
                    statusBarStyle = if (isDarkTheme) {
                        SystemBarStyle.dark(android.graphics.Color.TRANSPARENT)
                    } else {
                        SystemBarStyle.light(
                            android.graphics.Color.TRANSPARENT,
                            android.graphics.Color.TRANSPARENT,
                        )
                    },
                    navigationBarStyle = if (isDarkTheme) {
                        SystemBarStyle.dark(android.graphics.Color.TRANSPARENT)
                    } else {
                        SystemBarStyle.light(
                            android.graphics.Color.TRANSPARENT,
                            android.graphics.Color.TRANSPARENT,
                        )
                    },
                )
                onDispose {}
            }
            ResidRelayTheme(darkTheme = isDarkTheme) {
                CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                    val vm: RelayViewModel = hiltViewModel()
                    val uiState by vm.uiState.collectAsState()
                    val diagnostics by vm.diagnostics.collectAsState()
                    val salesVm: SalesViewModel = hiltViewModel()
                    val sales by salesVm.state.collectAsState()
                    val merchantVm: MerchantPortalViewModel = hiltViewModel()
                    val merchantState by merchantVm.state.collectAsState()
                    val scope = rememberCoroutineScope()
                    val context = LocalContext.current
                    val lifecycleOwner = LocalLifecycleOwner.current
                    var selectedTab by rememberSaveable { mutableIntStateOf(0) }
                    var portalMode by rememberSaveable { mutableIntStateOf(0) } // 0 = Relay Device, 1 = Merchant Portal

                    DisposableEffect(lifecycleOwner) {
                        val observer = LifecycleEventObserver { _, event ->
                            if (event == Lifecycle.Event.ON_RESUME) {
                                vm.refreshDiagnostics()
                                vm.retryInstallIfPermitted()
                                salesVm.refresh()
                                merchantVm.checkTimeoutOnResume()
                            }
                        }
                        lifecycleOwner.lifecycle.addObserver(observer)
                        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
                    }

                    val isPaired = uiState.config?.isPaired == true
                    val showWizard = !isPaired || uiState.onboardingActive
                    val accountantOnly = sales.accountantOnly && !isPaired
                    val currentTab = if (accountantOnly) SALES_TAB else selectedTab

                    val navColors = NavigationBarItemDefaults.colors(
                        selectedIconColor = if (isDarkTheme) ResidTheme.colors.success else MaterialTheme.colorScheme.primary,
                        selectedTextColor = if (isDarkTheme) ResidTheme.colors.success else MaterialTheme.colorScheme.primary,
                        indicatorColor = MaterialTheme.colorScheme.primaryContainer,
                        unselectedIconColor = MaterialTheme.colorScheme.onSurfaceVariant,
                        unselectedTextColor = MaterialTheme.colorScheme.onSurfaceVariant,
                    )

                    val showPortal = portalMode == 1 && !accountantOnly

                    val sectionSubtitle = if (showPortal) {
                        "پنل اختصاصی ${merchantState.storeName}"
                    } else {
                        when (currentTab) {
                            SALES_TAB -> if (accountantOnly) "حالت حسابداری" else "فروش هر فروشگاه، جدا از بقیه"
                            0 -> if (showWizard) "راه‌اندازی دستگاه رله" else uiState.deviceLabel.ifBlank { "رله بانکی فعال" }
                            1 -> "فیلتر گفتگو و حریم خصوصی پیامک"
                            2 -> "مجوزها، پایداری باتری و گزارش‌ها"
                            else -> "اتصال سرور و تنظیمات دستگاه"
                        }
                    }

                    Scaffold(
                        containerColor = MaterialTheme.colorScheme.background,
                        topBar = {
                            Surface(
                                modifier = Modifier.fillMaxWidth(),
                                color = MaterialTheme.colorScheme.surface,
                                tonalElevation = 0.dp,
                            ) {
                                Column {
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .statusBarsPadding()
                                            .padding(horizontal = 16.dp, vertical = 10.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                    ) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                                            modifier = Modifier.weight(1f),
                                        ) {
                                            ResidBrandLogo(
                                                modifier = Modifier.size(38.dp),
                                                cornerRadius = 11.dp,
                                            )
                                            Column {
                                                Text(
                                                    text = "تژاد پی | پذیرنده",
                                                    style = MaterialTheme.typography.titleMedium,
                                                    color = MaterialTheme.colorScheme.onSurface,
                                                )
                                                Text(
                                                    text = sectionSubtitle,
                                                    style = MaterialTheme.typography.labelSmall,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                )
                                            }
                                        }
                                        if (!accountantOnly) {
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                            ) {
                                                Surface(
                                                    onClick = { portalMode = if (showPortal) 0 else 1 },
                                                    shape = RoundedCornerShape(10.dp),
                                                    color = if (showPortal) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.primaryContainer,
                                                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.35f)),
                                                ) {
                                                    Text(
                                                        text = if (showPortal) "حالت رله" else "پنل پذیرنده",
                                                        style = MaterialTheme.typography.labelSmall,
                                                        color = if (showPortal) androidx.compose.ui.graphics.Color.White else MaterialTheme.colorScheme.onPrimaryContainer,
                                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                                    )
                                                }
                                            }
                                        }
                                    }
                                    HorizontalDivider(
                                        thickness = 0.75.dp,
                                        color = MaterialTheme.colorScheme.outlineVariant,
                                    )
                                }
                            }
                        },
                        bottomBar = {
                            if (!accountantOnly && !showPortal) Column {
                                HorizontalDivider(
                                    thickness = 0.75.dp,
                                    color = MaterialTheme.colorScheme.outlineVariant,
                                )
                                NavigationBar(
                                    containerColor = MaterialTheme.colorScheme.surface,
                                    tonalElevation = 0.dp,
                                ) {
                                    NavigationBarItem(
                                        selected = selectedTab == 0,
                                        onClick = { selectedTab = 0 },
                                        colors = navColors,
                                        icon = { Icon(Icons.Rounded.Home, contentDescription = null) },
                                        label = {
                                            Text(
                                                text = if (showWizard) {
                                                    stringResource(R.string.nav_pairing)
                                                } else {
                                                    stringResource(R.string.nav_status)
                                                },
                                                maxLines = 1,
                                                softWrap = false,
                                                fontWeight = if (selectedTab == 0) FontWeight.Bold else FontWeight.Medium,
                                            )
                                        },
                                    )
                                    NavigationBarItem(
                                        selected = selectedTab == SALES_TAB,
                                        onClick = {
                                            selectedTab = SALES_TAB
                                            salesVm.refresh()
                                        },
                                        colors = navColors,
                                        icon = { Icon(Icons.Rounded.BarChart, contentDescription = null) },
                                        label = {
                                            Text(
                                                text = stringResource(R.string.nav_sales),
                                                maxLines = 1,
                                                softWrap = false,
                                                fontWeight = if (selectedTab == SALES_TAB) FontWeight.Bold else FontWeight.Medium,
                                            )
                                        },
                                    )
                                    NavigationBarItem(
                                        selected = selectedTab == 1,
                                        onClick = { selectedTab = 1 },
                                        colors = navColors,
                                        icon = { Icon(Icons.Rounded.MarkChatRead, contentDescription = null) },
                                        label = {
                                            Text(
                                                text = stringResource(R.string.nav_channels),
                                                maxLines = 1,
                                                softWrap = false,
                                                fontWeight = if (selectedTab == 1) FontWeight.Bold else FontWeight.Medium,
                                            )
                                        },
                                    )
                                    NavigationBarItem(
                                        selected = selectedTab == 2,
                                        onClick = {
                                            vm.refreshDiagnostics()
                                            selectedTab = 2
                                        },
                                        colors = navColors,
                                        icon = { Icon(Icons.Rounded.Shield, contentDescription = null) },
                                        label = {
                                            Text(
                                                text = stringResource(R.string.nav_diagnostics),
                                                maxLines = 1,
                                                softWrap = false,
                                                fontWeight = if (selectedTab == 2) FontWeight.Bold else FontWeight.Medium,
                                            )
                                        },
                                    )
                                    NavigationBarItem(
                                        selected = selectedTab == 3,
                                        onClick = { selectedTab = 3 },
                                        colors = navColors,
                                        icon = { Icon(Icons.Rounded.Settings, contentDescription = null) },
                                        label = {
                                            Text(
                                                text = stringResource(R.string.nav_settings),
                                                maxLines = 1,
                                                softWrap = false,
                                                fontWeight = if (selectedTab == 3) FontWeight.Bold else FontWeight.Medium,
                                            )
                                        },
                                    )
                                }
                            }
                        },
                    ) { innerPadding ->
                        Box(modifier = Modifier.padding(innerPadding)) {
                            if (showPortal) {
                                MerchantPortalRoot(
                                    state = merchantState,
                                    viewModel = merchantVm,
                                    onSwitchBackToRelay = { portalMode = 0 },
                                )
                            } else when (currentTab) {
                                SALES_TAB -> SalesScreen(
                                    state = sales,
                                    onSelectDays = salesVm::selectDays,
                                    onRefresh = salesVm::refresh,
                                    onConnect = salesVm::connect,
                                    onClearConnectError = salesVm::clearConnectError,
                                    onRemove = salesVm::remove,
                                    onStartRelaySetup = if (accountantOnly) {
                                        {
                                            salesVm.setAccountantOnly(false)
                                            selectedTab = 0
                                        }
                                    } else {
                                        null
                                    },
                                )

                                0 -> {
                                    if (showWizard) {
                                        PairingScreen(
                                            uiState = uiState,
                                            diagnostics = diagnostics,
                                            onPair = vm::pairDevice,
                                            onStepChange = vm::setOnboardingStep,
                                            onFinishOnboarding = vm::finishOnboarding,
                                            onRefreshDiagnostics = vm::refreshDiagnostics,
                                            onOpenChannels = { selectedTab = 1 },
                                            onOpenDiagnostics = {
                                                vm.refreshDiagnostics()
                                                selectedTab = 2
                                            },
                                            onAccountantOnly = { salesVm.setAccountantOnly(true) },
                                        )
                                    } else {
                                        StatusScreen(
                                            uiState = uiState,
                                            diagnostics = diagnostics,
                                            onRefreshAll = vm::refreshAll,
                                            onHeartbeatNow = vm::triggerHeartbeat,
                                            onRetryDeadLetters = vm::retryAllDeadLetters,
                                            onOpenChannels = { selectedTab = 1 },
                                            onOpenDiagnostics = {
                                                vm.refreshDiagnostics()
                                                selectedTab = 2
                                            },
                                        )
                                    }
                                }

                                1 -> ChannelsScreen(
                                    uiState = uiState,
                                    diagnostics = diagnostics,
                                    onSetRestrictSms = vm::setRestrictSmsToSelected,
                                    onAddSender = vm::addAllowedSmsSender,
                                    onAddBankPreset = vm::addBankSmsPreset,
                                    onRemoveSender = vm::removeAllowedSmsSender,
                                    onClearSeenSenders = vm::clearSeenSmsSenders,
                                    onSetWatchedSimSlot = vm::setWatchedSimSlot,
                                    onOpenPermissions = {
                                        vm.refreshDiagnostics()
                                        selectedTab = 2
                                    },
                                )

                                2 -> DiagnosticsScreen(
                                    diagnostics = diagnostics,
                                    oemGuidance = uiState.oemGuidance,
                                    eventLogs = uiState.eventLogs,
                                    devOverrideActive = uiState.config?.devOverrideEnabled == true,
                                    onRefresh = vm::refreshDiagnostics,
                                    onExportLogs = { filter ->
                                        scope.launch {
                                            val shareIntent = vm.buildExportLogsShareIntent(filter)
                                            if (shareIntent != null) {
                                                context.startActivity(
                                                    Intent.createChooser(shareIntent, "ارسال گزارش عیب‌یابی رسید"),
                                                )
                                            }
                                        }
                                    },
                                )

                                3 -> SettingsScreen(
                                    uiState = uiState,
                                    onSaveSettings = vm::updateSettings,
                                    onTestConnection = vm::testConnection,
                                    onCheckUpdates = { vm.checkForUpdates(manual = true) },
                                    onStartService = vm::startRelayService,
                                    onUnpair = vm::unpair,
                                )
                            }
                        }

                        AppUpdateDialog(
                            state = uiState.updateUiState,
                            onDownload = vm::downloadAndInstallUpdate,
                            onOpenUnknownSources = vm::openInstallUnknownAppsSettings,
                            onRetryInstall = vm::retryInstallIfPermitted,
                            onDismiss = vm::dismissUpdateDialog,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun AppUpdateDialog(
    state: UpdateUiState,
    onDownload: (ir.resid.app.data.net.AppLatestResponse, Boolean) -> Unit,
    onOpenUnknownSources: () -> Unit,
    onRetryInstall: () -> Unit,
    onDismiss: () -> Unit,
) {
    when (state) {
        is UpdateUiState.Available -> {
            ResidRtlDialog(
                onDismissRequest = { if (!state.blocking) onDismiss() },
                dismissOnBackPress = !state.blocking,
                dismissOnClickOutside = !state.blocking,
                title = {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ResidStatusPill(
                            text = if (state.blocking) "بروزرسانی اجباری" else "نسخه جدید آماده است",
                            tone = if (state.blocking) ResidStatusTone.Danger else ResidStatusTone.Success,
                        )
                        Text(
                            text = if (state.blocking) "بروزرسانی اجباری برنامه رسید" else "نسخه جدید رسید در دسترس است",
                            style = MaterialTheme.typography.titleMedium,
                        )
                    }
                },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = MaterialTheme.colorScheme.surfaceContainerLow,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text(
                                text = "نسخه جدید: \u2066${state.latest.versionName}\u2069 (کد ${state.latest.versionCode})",
                                style = MaterialTheme.typography.titleSmall,
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                            )
                        }
                        if (state.belowMinimumSupported) {
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = ResidTheme.colors.dangerContainer,
                                border = BorderStroke(1.dp, ResidTheme.colors.dangerBorder),
                            ) {
                                Text(
                                    text = "نسخه فعلی نصب‌شده پایین‌تر از حداقل نسخه مجاز سرور است و ادامه کار نیاز به بروزرسانی دارد.",
                                    color = ResidTheme.colors.onDangerContainer,
                                    style = MaterialTheme.typography.bodySmall,
                                    modifier = Modifier.padding(10.dp),
                                )
                            }
                        }
                        if (state.latest.notes.isNotBlank()) {
                            Text(text = state.latest.notes, style = MaterialTheme.typography.bodySmall)
                        }
                        Text(
                            text = "صحت فایل APK پیش از نصب با امضای SHA-256 بررسی می‌شود.",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                },
                confirmButton = {
                    Button(
                        onClick = { onDownload(state.latest, state.blocking) },
                        shape = RoundedCornerShape(12.dp),
                    ) {
                        Text("دانلود و نصب")
                    }
                },
                dismissButton = if (state.blocking) null else ({
                    TextButton(onClick = onDismiss) {
                        Text("بعداً")
                    }
                }),
            )
        }

        is UpdateUiState.Downloading -> {
            ResidRtlDialog(
                onDismissRequest = {},
                dismissOnBackPress = false,
                dismissOnClickOutside = false,
                title = { Text("در حال دریافت بروزرسانی...") },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text(
                            text = "در حال دانلود و بررسی امضای SHA-256 نسخه ${state.latest.versionName}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        LinearProgressIndicator(
                            modifier = Modifier.fillMaxWidth(),
                            strokeCap = StrokeCap.Round,
                        )
                    }
                },
                confirmButton = {},
            )
        }

        is UpdateUiState.NeedsInstallPermission -> {
            ResidRtlDialog(
                onDismissRequest = { if (!state.blocking) onDismiss() },
                dismissOnBackPress = !state.blocking,
                dismissOnClickOutside = !state.blocking,
                title = {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ResidStatusPill(text = "نیازمند مجوز سیستم", tone = ResidStatusTone.Warning)
                        Text(
                            text = "نیاز به مجوز نصب از منابع ناشناس",
                            style = MaterialTheme.typography.titleMedium,
                        )
                    }
                },
                text = {
                    Text(
                        text = "فایل بروزرسانی دانلود و امضای SHA-256 آن تایید شد. چون برنامه از خارج از گوگل‌پلی بروزرسانی می‌شود، لطفاً در تنظیمات سیستم مجوز «نصب برنامه‌های ناشناس» را برای رسید فعال کنید و برگردید.",
                        style = MaterialTheme.typography.bodySmall,
                    )
                },
                confirmButton = {
                    Button(
                        onClick = onOpenUnknownSources,
                        shape = RoundedCornerShape(12.dp),
                    ) {
                        Text("باز کردن تنظیمات مجوز نصب")
                    }
                },
                dismissButton = {
                    TextButton(onClick = onRetryInstall) {
                        Text("مجوز دادم، نصب کن")
                    }
                },
            )
        }

        is UpdateUiState.Error -> {
            ResidRtlDialog(
                onDismissRequest = { if (!state.blocking) onDismiss() },
                dismissOnBackPress = !state.blocking,
                dismissOnClickOutside = !state.blocking,
                title = {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ResidStatusPill(text = "خطای بروزرسانی", tone = ResidStatusTone.Danger)
                        Text("خطا در بروزرسانی", style = MaterialTheme.typography.titleMedium)
                    }
                },
                text = { Text(text = state.message, style = MaterialTheme.typography.bodySmall) },
                confirmButton = {
                    state.latest?.let { latest ->
                        Button(
                            onClick = { onDownload(latest, state.blocking) },
                            shape = RoundedCornerShape(12.dp),
                        ) {
                            Text("تلاش مجدد")
                        }
                    } ?: Button(
                        onClick = onDismiss,
                        shape = RoundedCornerShape(12.dp),
                    ) {
                        Text("متوجه شدم")
                    }
                },
                dismissButton = if (state.blocking) null else ({
                    TextButton(onClick = onDismiss) { Text("بستن") }
                }),
            )
        }

        else -> Unit
    }
}
