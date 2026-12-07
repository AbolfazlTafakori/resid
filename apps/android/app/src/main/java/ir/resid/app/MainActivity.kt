package ir.resid.app

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Build
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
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
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.DialogProperties
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import dagger.hilt.android.AndroidEntryPoint
import ir.resid.app.data.net.CryptoUtils
import ir.resid.app.ui.DiagnosticsScreen
import ir.resid.app.ui.PairingScreen
import ir.resid.app.ui.RelayViewModel
import ir.resid.app.ui.ResidRelayTheme
import ir.resid.app.ui.SettingsScreen
import ir.resid.app.ui.StatusScreen
import ir.resid.app.ui.UpdateUiState
import kotlinx.coroutines.launch

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            ResidRelayTheme {
                CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                    val vm: RelayViewModel = hiltViewModel()
                    val uiState by vm.uiState.collectAsState()
                    val diagnostics by vm.diagnostics.collectAsState()
                    val scope = rememberCoroutineScope()
                    val context = LocalContext.current
                    val lifecycleOwner = LocalLifecycleOwner.current
                    var selectedTab by rememberSaveable { mutableIntStateOf(0) }

                    DisposableEffect(lifecycleOwner) {
                        val observer = LifecycleEventObserver { _, event ->
                            if (event == Lifecycle.Event.ON_RESUME) {
                                vm.refreshDiagnostics()
                                vm.retryInstallIfPermitted()
                            }
                        }
                        lifecycleOwner.lifecycle.addObserver(observer)
                        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
                    }

                    val showWizard = uiState.config?.isPaired != true || uiState.onboardingActive

                    Scaffold(
                        bottomBar = {
                            NavigationBar {
                                NavigationBarItem(
                                    selected = selectedTab == 0,
                                    onClick = { selectedTab = 0 },
                                    icon = { Icon(Icons.Default.Home, contentDescription = null) },
                                    label = {
                                        Text(
                                            if (showWizard) {
                                                stringResource(R.string.nav_pairing)
                                            } else {
                                                stringResource(R.string.nav_status)
                                            },
                                        )
                                    },
                                )
                                NavigationBarItem(
                                    selected = selectedTab == 1,
                                    onClick = {
                                        vm.refreshDiagnostics()
                                        selectedTab = 1
                                    },
                                    icon = { Icon(Icons.Default.Build, contentDescription = null) },
                                    label = { Text(stringResource(R.string.nav_diagnostics)) },
                                )
                                NavigationBarItem(
                                    selected = selectedTab == 2,
                                    onClick = { selectedTab = 2 },
                                    icon = { Icon(Icons.Default.Settings, contentDescription = null) },
                                    label = { Text(stringResource(R.string.nav_settings)) },
                                )
                            }
                        },
                    ) { innerPadding ->
                        Box(modifier = Modifier.padding(innerPadding)) {
                            when (selectedTab) {
                                0 -> {
                                    if (showWizard) {
                                        PairingScreen(
                                            uiState = uiState,
                                            diagnostics = diagnostics,
                                            onPair = vm::pairDevice,
                                            onStepChange = vm::setOnboardingStep,
                                            onFinishOnboarding = vm::finishOnboarding,
                                            onRefreshDiagnostics = vm::refreshDiagnostics,
                                            onOpenDiagnostics = {
                                                vm.refreshDiagnostics()
                                                selectedTab = 1
                                            },
                                        )
                                    } else {
                                        StatusScreen(
                                            uiState = uiState,
                                            diagnostics = diagnostics,
                                            onRefreshAll = vm::refreshAll,
                                            onHeartbeatNow = vm::triggerHeartbeat,
                                            onRetryDeadLetters = vm::retryAllDeadLetters,
                                            onOpenDiagnostics = {
                                                vm.refreshDiagnostics()
                                                selectedTab = 1
                                            },
                                        )
                                    }
                                }

                                1 -> DiagnosticsScreen(
                                    diagnostics = diagnostics,
                                    oemGuidance = uiState.oemGuidance,
                                    eventLogs = uiState.eventLogs,
                                    serverUrl = uiState.config?.baseUrl ?: "",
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

                                2 -> SettingsScreen(
                                    uiState = uiState,
                                    onSaveSettings = vm::updateSettings,
                                    onTestConnection = vm::testConnection,
                                    onSetWatchedSimSlot = vm::setWatchedSimSlot,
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
            AlertDialog(
                onDismissRequest = { if (!state.blocking) onDismiss() },
                properties = DialogProperties(
                    dismissOnBackPress = !state.blocking,
                    dismissOnClickOutside = !state.blocking,
                ),
                title = {
                    Text(
                        if (state.blocking) "بروزرسانی اجباری برنامه رسید" else "نسخه جدید رسید در دسترس است",
                    )
                },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            text = "نسخه جدید: ${state.latest.versionName} (کد ${CryptoUtils.toPersianDigits(state.latest.versionCode.toString())})",
                            style = MaterialTheme.typography.titleSmall,
                        )
                        if (state.belowMinimumSupported) {
                            Text(
                                text = "نسخه فعلی نصب‌شده پایین‌تر از حداقل نسخه مجاز سرور است و ادامه کار نیاز به بروزرسانی دارد.",
                                color = MaterialTheme.colorScheme.error,
                                style = MaterialTheme.typography.bodySmall,
                            )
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
                    Button(onClick = { onDownload(state.latest, state.blocking) }) {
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
            AlertDialog(
                onDismissRequest = {},
                properties = DialogProperties(dismissOnBackPress = false, dismissOnClickOutside = false),
                title = { Text("در حال دریافت بروزرسانی...") },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("در حال دانلود و بررسی امضای SHA-256 نسخه ${state.latest.versionName}")
                        LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                    }
                },
                confirmButton = {},
            )
        }

        is UpdateUiState.NeedsInstallPermission -> {
            AlertDialog(
                onDismissRequest = { if (!state.blocking) onDismiss() },
                properties = DialogProperties(
                    dismissOnBackPress = !state.blocking,
                    dismissOnClickOutside = !state.blocking,
                ),
                title = { Text("نیاز به مجوز نصب از منابع ناشناس") },
                text = {
                    Text(
                        "فایل بروزرسانی دانلود و امضای SHA-256 آن تایید شد. چون برنامه از خارج از گوگل‌پلی بروزرسانی می‌شود، لطفاً در تنظیمات سیستم مجوز «نصب برنامه‌های ناشناس» را برای رسید فعال کنید و برگردید.",
                    )
                },
                confirmButton = {
                    Button(onClick = onOpenUnknownSources) {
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
            AlertDialog(
                onDismissRequest = { if (!state.blocking) onDismiss() },
                properties = DialogProperties(
                    dismissOnBackPress = !state.blocking,
                    dismissOnClickOutside = !state.blocking,
                ),
                title = { Text("خطا در بروزرسانی") },
                text = { Text(state.message) },
                confirmButton = {
                    state.latest?.let { latest ->
                        Button(onClick = { onDownload(latest, state.blocking) }) {
                            Text("تلاش مجدد")
                        }
                    } ?: Button(onClick = onDismiss) {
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
