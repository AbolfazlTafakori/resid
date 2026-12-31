package ir.tazhadpay.owner

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Security
import androidx.compose.material.icons.rounded.VerifiedUser
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.core.view.WindowCompat
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dagger.hilt.android.AndroidEntryPoint
import ir.tazhadpay.core.data.AppMode
import ir.tazhadpay.core.security.SecureScreenEffect
import ir.tazhadpay.core.theme.TazhadPayTheme
import ir.tazhadpay.core.theme.TazhadSpacing
import ir.tazhadpay.core.theme.TazhadTheme
import ir.tazhadpay.core.ui.NavTabSpec
import ir.tazhadpay.core.ui.StatusBadge
import ir.tazhadpay.core.ui.TazhadFilterChip
import ir.tazhadpay.core.ui.TazhadKeyValueRow
import ir.tazhadpay.core.ui.TazhadLogo
import ir.tazhadpay.core.ui.TazhadOwnerScaffold
import ir.tazhadpay.core.ui.TazhadTone

@AndroidEntryPoint
class OwnerActivity : ComponentActivity() {
    private var latestDeepLinkUri by mutableStateOf<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        latestDeepLinkUri = intent?.dataString
        setContent {
            val viewModel: OwnerViewModel = hiltViewModel()
            val state by viewModel.state.collectAsStateWithLifecycle()
            val lifecycleOwner = LocalLifecycleOwner.current

            DisposableEffect(lifecycleOwner) {
                val observer = LifecycleEventObserver { _, event ->
                    if (event == Lifecycle.Event.ON_RESUME) {
                        viewModel.checkTimeoutOnResume()
                    }
                }
                lifecycleOwner.lifecycle.addObserver(observer)
                onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
            }

            LaunchedEffect(latestDeepLinkUri) {
                if (!latestDeepLinkUri.isNullOrBlank()) {
                    viewModel.handleDeepLink(latestDeepLinkUri)
                    latestDeepLinkUri = null
                }
            }

            val dark = state.darkModeOverride ?: isSystemInDarkTheme()
            SideEffect {
                val insetsController = WindowCompat.getInsetsController(window, window.decorView)
                insetsController.isAppearanceLightStatusBars = !dark
                insetsController.isAppearanceLightNavigationBars = !dark
            }
            TazhadPayTheme(darkTheme = dark) {
                CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                    OwnerRootApp(state = state, viewModel = viewModel)
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        latestDeepLinkUri = intent.dataString
    }
}

@Composable
fun OwnerRootApp(
    state: OwnerUiState,
    viewModel: OwnerViewModel,
) {
    val snackbarHostState = remember { SnackbarHostState() }
    var showProfileSheet by remember { mutableStateOf(false) }

    LaunchedEffect(state.feedbackMessage) {
        val msg = state.feedbackMessage
        if (!msg.isNullOrBlank()) {
            snackbarHostState.showSnackbar(msg)
            viewModel.clearFeedback()
        }
    }

    if (state.isAppLocked && state.authStage == AuthStage.AUTHENTICATED) {
        OwnerAppLockOverlay(
            state = state,
            onUnlockPin = viewModel::unlockWithPin,
            onUnlockBiometric = viewModel::unlockWithBiometricSuccess,
            onSignOut = { viewModel.signOut(false) },
        )
        return
    }

    when (state.authStage) {
        AuthStage.LOGIN -> {
            OwnerLoginScreen(
                state = state,
                onUpdateFields = viewModel::updateLoginFields,
                onSignInLive = viewModel::signInLive,
                onEnterPreview = viewModel::enterDesignPreview,
            )
            return
        }
        AuthStage.SECURITY_SETUP -> {
            OwnerSecuritySetupScreen(
                state = state,
                onChangePassword = viewModel::changePassword,
                onBeginTotp = viewModel::beginTotpSetup,
                onVerifyTotp = viewModel::confirmTotpSetup,
                onSignOut = { viewModel.signOut(false) },
            )
            return
        }
        AuthStage.AUTHENTICATED -> Unit
    }

    val bottomTabs = OwnerDestination.primaryTabs.map {
        NavTabSpec(id = it.route, label = it.shortTabFa, icon = it.icon)
    }

    val isStoreDetail = state.currentDestination == OwnerDestination.STORES && state.selectedStoreId != null
    val selectedTabId = when {
        state.currentDestination == OwnerDestination.UNMATCHED -> OwnerDestination.MESSAGES.route
        state.currentDestination.isMoreChild || !state.currentDestination.inBottomBar -> {
            if (state.currentDestination == OwnerDestination.ALERTS || state.currentDestination == OwnerDestination.ORDERS || state.currentDestination == OwnerDestination.PAYMENT_LINKS) {
                OwnerDestination.OVERVIEW.route
            } else {
                OwnerDestination.MORE.route
            }
        }
        else -> state.currentDestination.route
    }

    val topBarTitle = when {
        isStoreDetail -> "جزئیات فروشگاه"
        state.currentDestination == OwnerDestination.UNMATCHED -> "پیام‌های نیازمند بررسی"
        else -> state.currentDestination.labelFa
    }

    val showBack = isStoreDetail || state.currentDestination.isMoreChild ||
        state.currentDestination in listOf(OwnerDestination.ORDERS, OwnerDestination.PAYMENT_LINKS, OwnerDestination.ALERTS, OwnerDestination.UNMATCHED)

    val handleBack: () -> Unit = {
        when {
            isStoreDetail -> viewModel.closeStoreDetail()
            state.currentDestination.isMoreChild -> viewModel.navigateTo(OwnerDestination.MORE)
            else -> viewModel.navigateTo(OwnerDestination.OVERVIEW)
        }
    }

    BackHandler(enabled = showBack, onBack = handleBack)

    TazhadOwnerScaffold(
        title = topBarTitle,
        unreadAlertsCount = state.unreadAlertsCount,
        bottomItems = bottomTabs,
        selectedTabId = selectedTabId,
        showBackButton = showBack,
        onBack = handleBack,
        onSelectTab = { route ->
            val dest = OwnerDestination.entries.firstOrNull { it.route == route } ?: OwnerDestination.OVERVIEW
            viewModel.navigateTo(dest)
        },
        onOpenAlerts = { viewModel.navigateTo(OwnerDestination.ALERTS) },
        onOpenProfile = { showProfileSheet = true },
        snackbarHostState = snackbarHostState,
    ) {
        when (state.currentDestination) {
            OwnerDestination.OVERVIEW -> OwnerOverviewScreen(state, viewModel)
            OwnerDestination.MESSAGES -> OwnerMessagesScreen(state, viewModel, unmatchedOnlyHeader = false)
            OwnerDestination.UNMATCHED -> OwnerMessagesScreen(state, viewModel, unmatchedOnlyHeader = true)
            OwnerDestination.STORES -> OwnerStoresScreen(state, viewModel)
            OwnerDestination.DEVICES -> OwnerDevicesScreen(state, viewModel)
            OwnerDestination.MORE -> OwnerMoreHubScreen(state, onSelect = { viewModel.navigateTo(it) })
            OwnerDestination.BANK_ACCOUNTS -> OwnerBankAccountsScreen(state, viewModel)
            OwnerDestination.WALLETS -> OwnerWalletsScreen(state, viewModel)
            OwnerDestination.ORDERS -> OwnerOrdersAndLinksScreen(state, viewModel, linksFocus = false)
            OwnerDestination.PAYMENT_LINKS -> OwnerOrdersAndLinksScreen(state, viewModel, linksFocus = true)
            OwnerDestination.ACCOUNTING -> OwnerAccountingAndSettlementScreen(state, viewModel, settlementFocus = false)
            OwnerDestination.SETTLEMENT -> OwnerAccountingAndSettlementScreen(state, viewModel, settlementFocus = true)
            OwnerDestination.WEBHOOKS -> OwnerWebhooksAndAuditScreen(state, viewModel, isAuditScreen = false)
            OwnerDestination.AUDIT_LOG -> OwnerWebhooksAndAuditScreen(state, viewModel, isAuditScreen = true)
            OwnerDestination.ALERTS -> OwnerAlertsScreen(state, viewModel)
            OwnerDestination.API_STATUS -> OwnerSecurityAndApiSettingsScreen(state, viewModel, isApiStatusPage = true)
            OwnerDestination.SECURITY_SETTINGS -> OwnerSecurityAndApiSettingsScreen(state, viewModel, isApiStatusPage = false)
        }
    }

    if (showProfileSheet) {
        OwnerProfileBottomSheet(
            state = state,
            viewModel = viewModel,
            onDismiss = { showProfileSheet = false },
        )
    }

    val oneTimeVal = state.oneTimeSecretValue
    if (!oneTimeVal.isNullOrBlank()) {
        OneTimeSecretSecureDialog(
            title = state.oneTimeSecretTitle ?: "اطلاعات محرمانه یک‌بارمصرف",
            secretValue = oneTimeVal,
            onDismiss = viewModel::clearOneTimeSecret,
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
private fun OwnerProfileBottomSheet(
    state: OwnerUiState,
    viewModel: OwnerViewModel,
    onDismiss: () -> Unit,
) {
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        shape = RoundedCornerShape(topStart = TazhadSpacing.sheetRadius, topEnd = TazhadSpacing.sheetRadius),
    ) {
        CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .navigationBarsPadding()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = TazhadSpacing.screenHorizontal, vertical = 10.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    TazhadLogo(height = 28.dp, darkSurface = TazhadTheme.colors.isDark)
                    StatusBadge(
                        text = if (state.appMode == AppMode.DESIGN_PREVIEW) "پیش‌نمایش" else "آنلاین",
                        tone = TazhadTone.Primary,
                    )
                }

                Surface(
                    shape = RoundedCornerShape(TazhadSpacing.cardRadius),
                    color = MaterialTheme.colorScheme.surfaceContainer,
                    border = BorderStroke(TazhadSpacing.borderWidth, MaterialTheme.colorScheme.outlineVariant),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(modifier = Modifier.padding(14.dp)) {
                        TazhadKeyValueRow("حساب مالک", state.user?.email ?: "—", ltrValue = true)
                        TazhadKeyValueRow("نقش", state.activeRole.labelFa, showDivider = false)
                    }
                }

                Text("ظاهر برنامه", style = MaterialTheme.typography.labelMedium)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    TazhadFilterChip(selected = state.darkModeOverride == null, onClick = { viewModel.setDarkModeOverride(null) }, label = "سیستم")
                    TazhadFilterChip(selected = state.darkModeOverride == false, onClick = { viewModel.setDarkModeOverride(false) }, label = "روشن")
                    TazhadFilterChip(selected = state.darkModeOverride == true, onClick = { viewModel.setDarkModeOverride(true) }, label = "تیره")
                }

                if (state.appMode == AppMode.DESIGN_PREVIEW) {
                    Text("شبیه‌سازی وضعیت صفحه (QA)", style = MaterialTheme.typography.labelMedium)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        PreviewStateOverride.entries.forEach { ov ->
                            TazhadFilterChip(
                                selected = state.previewStateOverride == ov,
                                onClick = { viewModel.setPreviewStateOverride(ov) },
                                label = ov.labelFa,
                            )
                        }
                    }
                }

                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)

                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(
                        onClick = {
                            onDismiss()
                            viewModel.navigateTo(OwnerDestination.AUDIT_LOG)
                        },
                        shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                        modifier = Modifier.weight(1f).height(TazhadSpacing.buttonHeight),
                    ) {
                        Icon(Icons.Rounded.VerifiedUser, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("گزارش فعالیت", style = MaterialTheme.typography.labelLarge)
                    }
                    OutlinedButton(
                        onClick = {
                            onDismiss()
                            viewModel.navigateTo(OwnerDestination.SECURITY_SETTINGS)
                        },
                        shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                        modifier = Modifier.weight(1f).height(TazhadSpacing.buttonHeight),
                    ) {
                        Icon(Icons.Rounded.Security, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("امنیت", style = MaterialTheme.typography.labelLarge)
                    }
                }

                if (state.hasPinLock || state.biometricEnabled) {
                    OutlinedButton(
                        onClick = {
                            onDismiss()
                            viewModel.lockManually()
                        },
                        shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                        modifier = Modifier.fillMaxWidth().height(TazhadSpacing.buttonHeight),
                    ) {
                        Icon(Icons.Rounded.Lock, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("قفل فوری برنامه", style = MaterialTheme.typography.labelLarge)
                    }
                }

                Button(
                    onClick = {
                        onDismiss()
                        viewModel.signOut(false)
                    },
                    shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = TazhadTheme.colors.actionBlue,
                        contentColor = Color.White,
                    ),
                    modifier = Modifier.fillMaxWidth().height(TazhadSpacing.buttonHeight),
                ) {
                    Text("خروج از حساب", style = MaterialTheme.typography.labelLarge)
                }

                Spacer(Modifier.height(16.dp))
            }
        }
    }
}

@Composable
private fun OneTimeSecretSecureDialog(
    title: String,
    secretValue: String,
    onDismiss: () -> Unit,
) {
    SecureScreenEffect(enabled = true)
    val context = LocalContext.current
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
            Surface(
                shape = RoundedCornerShape(TazhadSpacing.sheetRadius),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, TazhadTheme.colors.warningBorder),
                modifier = Modifier.fillMaxWidth(0.92f),
            ) {
                Column(modifier = Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    StatusBadge(text = "نمایش یک‌باره (FLAG_SECURE)", tone = TazhadTone.Warning)
                    Text(title, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                    Text(
                        text = "پس از بستن این پنجره، این مقدار دیگر نمایش داده نمی‌شود.",
                        style = MaterialTheme.typography.bodySmall,
                        color = TazhadTheme.colors.mutedText,
                    )
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.surfaceContainer,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                            Text(
                                text = secretValue,
                                style = MaterialTheme.typography.titleMedium.copy(fontFamily = FontFamily.Monospace),
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(14.dp),
                            )
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = {
                                val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                                cm.setPrimaryClip(ClipData.newPlainText(title, secretValue))
                                Toast.makeText(context, "در کلیپ‌بورد کپی شد", Toast.LENGTH_SHORT).show()
                            },
                            shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                            modifier = Modifier.weight(1f).height(TazhadSpacing.buttonHeight),
                        ) {
                            Icon(Icons.Rounded.ContentCopy, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("کپی", style = MaterialTheme.typography.labelLarge)
                        }
                        Button(
                            onClick = onDismiss,
                            shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = TazhadTheme.colors.actionBlue,
                                contentColor = Color.White,
                            ),
                            modifier = Modifier.weight(1f).height(TazhadSpacing.buttonHeight),
                        ) {
                            Text("بستن", style = MaterialTheme.typography.labelLarge)
                        }
                    }
                }
            }
        }
    }
}
