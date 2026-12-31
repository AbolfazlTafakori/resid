package ir.resid.app.merchant

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.TrendingUp
import androidx.compose.material.icons.rounded.AccountBalance
import androidx.compose.material.icons.rounded.AccountBalanceWallet
import androidx.compose.material.icons.rounded.Analytics
import androidx.compose.material.icons.rounded.Apps
import androidx.compose.material.icons.rounded.Dashboard
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.Key
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.MarkEmailRead
import androidx.compose.material.icons.rounded.PhoneAndroid
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Security
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material.icons.rounded.Webhook
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import ir.tazhadpay.core.data.AppMode
import ir.tazhadpay.core.domain.LoadableState
import ir.tazhadpay.core.format.PersianFormatters
import ir.tazhadpay.core.security.SecureScreenEffect
import ir.tazhadpay.core.theme.TazhadSpacing
import ir.tazhadpay.core.theme.TazhadTheme
import ir.tazhadpay.core.ui.TazhadCompactLineChart
import ir.tazhadpay.core.ui.TazhadCurrencySelector
import ir.tazhadpay.core.ui.TazhadDeviceHealthRow
import ir.tazhadpay.core.ui.TazhadEmblem
import ir.tazhadpay.core.ui.TazhadEmptyState
import ir.tazhadpay.core.ui.TazhadErrorBanner
import ir.tazhadpay.core.ui.TazhadKeyValueRow
import ir.tazhadpay.core.ui.TazhadLogo
import ir.tazhadpay.core.ui.TazhadMaskedValueRow
import ir.tazhadpay.core.ui.TazhadMessageRow
import ir.tazhadpay.core.ui.TazhadMetricCard
import ir.tazhadpay.core.ui.TazhadOfflineBanner
import ir.tazhadpay.core.ui.TazhadPartialDataNotice
import ir.tazhadpay.core.ui.TazhadPermissionDeniedState
import ir.tazhadpay.core.ui.TazhadSectionCard
import ir.tazhadpay.core.ui.TazhadSessionExpiredState
import ir.tazhadpay.core.ui.TazhadSkeletonList
import ir.tazhadpay.core.ui.TazhadStatusBadge
import ir.tazhadpay.core.ui.TazhadTone

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MerchantPortalRoot(
    state: MerchantPortalUiState,
    viewModel: MerchantPortalViewModel,
    onSwitchBackToRelay: () -> Unit,
) {
    val snackbar = remember { SnackbarHostState() }
    var showMoreSheet by remember { mutableStateOf(false) }

    LaunchedEffect(state.feedbackMessage) {
        val msg = state.feedbackMessage
        if (!msg.isNullOrBlank()) {
            snackbar.showSnackbar(msg)
            viewModel.clearFeedback()
        }
    }

    if (state.isLocked && state.authenticated) {
        MerchantPinLockScreen(
            onUnlock = viewModel::unlockWithPin,
            onSignOut = viewModel::signOut,
        )
        return
    }

    if (!state.authenticated) {
        MerchantLoginScreen(
            state = state,
            onUpdate = viewModel::updateLogin,
            onSignIn = viewModel::signInLive,
            onEnterPreview = viewModel::enterMerchantDesignPreview,
            onBackToRelay = onSwitchBackToRelay,
        )
        return
    }

    Scaffold(
        snackbarHost = { SnackbarHost(snackbar) },
        bottomBar = {
            NavigationBar(containerColor = MaterialTheme.colorScheme.surface, tonalElevation = 0.dp) {
                NavigationBarItem(
                    selected = state.section == MerchantSection.OVERVIEW,
                    onClick = { viewModel.selectSection(MerchantSection.OVERVIEW) },
                    icon = { Icon(Icons.Rounded.Dashboard, contentDescription = null) },
                    label = { Text("نمای کلی", maxLines = 1, overflow = TextOverflow.Ellipsis) },
                )
                NavigationBarItem(
                    selected = state.section == MerchantSection.SALES_AND_SETTLEMENT,
                    onClick = { viewModel.selectSection(MerchantSection.SALES_AND_SETTLEMENT) },
                    icon = { Icon(Icons.Rounded.Analytics, contentDescription = null) },
                    label = { Text("فروش", maxLines = 1, overflow = TextOverflow.Ellipsis) },
                )
                NavigationBarItem(
                    selected = state.section == MerchantSection.ORDERS_AND_LINKS,
                    onClick = { viewModel.selectSection(MerchantSection.ORDERS_AND_LINKS) },
                    icon = { Icon(Icons.Rounded.Description, contentDescription = null) },
                    label = { Text("سفارش‌ها", maxLines = 1, overflow = TextOverflow.Ellipsis) },
                )
                NavigationBarItem(
                    selected = state.section == MerchantSection.MESSAGES_AND_UNMATCHED,
                    onClick = { viewModel.selectSection(MerchantSection.MESSAGES_AND_UNMATCHED) },
                    icon = { Icon(Icons.Rounded.MarkEmailRead, contentDescription = null) },
                    label = { Text("پیامک‌ها", maxLines = 1, overflow = TextOverflow.Ellipsis) },
                )
                val inMore = state.section !in listOf(
                    MerchantSection.OVERVIEW,
                    MerchantSection.SALES_AND_SETTLEMENT,
                    MerchantSection.ORDERS_AND_LINKS,
                    MerchantSection.MESSAGES_AND_UNMATCHED,
                )
                NavigationBarItem(
                    selected = inMore,
                    onClick = { showMoreSheet = true },
                    icon = { Icon(Icons.Rounded.Apps, contentDescription = null) },
                    label = { Text("بیشتر", maxLines = 1, overflow = TextOverflow.Ellipsis) },
                )
            }
        },
    ) { padding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
        ) {
            when (state.section) {
                MerchantSection.OVERVIEW -> MerchantOverviewContent(state, viewModel)
                MerchantSection.SALES_AND_SETTLEMENT -> MerchantSalesAndSettlementContent(state, viewModel)
                MerchantSection.ORDERS_AND_LINKS -> MerchantOrdersContent(state, viewModel)
                MerchantSection.MESSAGES_AND_UNMATCHED -> MerchantMessagesContent(state, viewModel)
                MerchantSection.BANK_ACCOUNTS -> MerchantCardsContent(state, viewModel)
                MerchantSection.DEVICES -> MerchantDevicesContent(state, viewModel)
                MerchantSection.WEBHOOKS -> MerchantWebhooksContent(state, viewModel)
                MerchantSection.API_KEYS -> MerchantApiKeysContent(state, viewModel)
                MerchantSection.SETTINGS -> MerchantSecuritySettingsContent(state, viewModel)
                MerchantSection.LOCAL_RELAY -> onSwitchBackToRelay()
            }
        }
    }

    if (showMoreSheet) {
        ModalBottomSheet(
            onDismissRequest = { showMoreSheet = false },
            shape = RoundedCornerShape(topStart = TazhadSpacing.sheetRadius, topEnd = TazhadSpacing.sheetRadius),
        ) {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = 20.dp, vertical = 10.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text("امکانات فروشگاه: ${state.storeName}", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    val items = listOf(
                        MerchantSection.BANK_ACCOUNTS to Icons.Rounded.AccountBalance,
                        MerchantSection.DEVICES to Icons.Rounded.PhoneAndroid,
                        MerchantSection.WEBHOOKS to Icons.Rounded.Webhook,
                        MerchantSection.API_KEYS to Icons.Rounded.Key,
                        MerchantSection.SETTINGS to Icons.Rounded.Security,
                    )
                    items.forEach { (sec, icon) ->
                        Surface(
                            onClick = {
                                showMoreSheet = false
                                viewModel.selectSection(sec)
                            },
                            shape = RoundedCornerShape(14.dp),
                            color = if (state.section == sec) TazhadTheme.colors.infoContainer else MaterialTheme.colorScheme.surfaceContainer,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier.fillMaxWidth().defaultMinSize(minHeight = TazhadSpacing.touchTargetMin),
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                Icon(icon, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                                Text(sec.labelFa, style = MaterialTheme.typography.bodyMedium)
                            }
                        }
                    }
                    OutlinedButton(
                        onClick = {
                            showMoreSheet = false
                            onSwitchBackToRelay()
                        },
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth().defaultMinSize(minHeight = TazhadSpacing.touchTargetMin),
                    ) {
                        Text("بازگشت به تنظیمات و رله پیامک دستگاه")
                    }
                    Spacer(Modifier.height(16.dp))
                }
            }
        }
    }
}

@Composable
private fun MerchantLoginScreen(
    state: MerchantPortalUiState,
    onUpdate: (url: String, email: String, pass: String, totp: String) -> Unit,
    onSignIn: () -> Unit,
    onEnterPreview: () -> Unit,
    onBackToRelay: () -> Unit,
) {
    SecureScreenEffect(enabled = true)
    var showPass by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        TazhadLogo(height = 38.dp)
        Text("پنل اختصاصی پذیرنده تژاد پی", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
        Text(
            text = "دسترسی ایزوله‌شده فقط به اطلاعات فروشگاه شما — بدون دسترسی به فروشگاه‌های دیگر یا داده‌های مدیریتی پلتفرم.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center,
        )

        TazhadSectionCard {
            if (state.authError != null) {
                TazhadErrorBanner(title = "خطا در ورود پذیرنده", message = state.authError)
            }
            OutlinedTextField(
                value = state.serverUrl,
                onValueChange = { onUpdate(it, state.loginEmail, state.loginPassword, state.loginTotp) },
                label = { Text("نشانی سرور API") },
                singleLine = true,
                shape = RoundedCornerShape(TazhadSpacing.inputRadius),
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                value = state.loginEmail,
                onValueChange = { onUpdate(state.serverUrl, it, state.loginPassword, state.loginTotp) },
                label = { Text("ایمیل حساب پذیرنده") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                shape = RoundedCornerShape(TazhadSpacing.inputRadius),
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                value = state.loginPassword,
                onValueChange = { onUpdate(state.serverUrl, state.loginEmail, it, state.loginTotp) },
                label = { Text("رمز عبور") },
                singleLine = true,
                visualTransformation = if (showPass) VisualTransformation.None else PasswordVisualTransformation(),
                trailingIcon = {
                    IconButton(onClick = { showPass = !showPass }) {
                        Icon(if (showPass) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility, contentDescription = null)
                    }
                },
                shape = RoundedCornerShape(TazhadSpacing.inputRadius),
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                value = state.loginTotp,
                onValueChange = { onUpdate(state.serverUrl, state.loginEmail, state.loginPassword, it) },
                label = { Text("کد ۶ رقمی TOTP (در صورت فعال بودن)") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                shape = RoundedCornerShape(TazhadSpacing.inputRadius),
                modifier = Modifier.fillMaxWidth(),
            )
            Button(
                onClick = onSignIn,
                enabled = !state.authBusy,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth().defaultMinSize(minHeight = TazhadSpacing.touchTargetMin),
            ) {
                Text(if (state.authBusy) "در حال ورود…" else "ورود به پنل پذیرنده")
            }
        }

        TazhadSectionCard(containerColor = MaterialTheme.colorScheme.surfaceContainer) {
            Text("پیش‌نمایش طراحی (فروشگاه نمونه آوا)", style = MaterialTheme.typography.titleSmall)
            Text("مشاهده پنل ایزوله پذیرنده با داده‌های نمونه بدون نیاز به اتصال سرور.", style = MaterialTheme.typography.bodySmall)
            OutlinedButton(
                onClick = onEnterPreview,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth().defaultMinSize(minHeight = TazhadSpacing.touchTargetMin),
            ) {
                Text("ورود به پیش‌نمایش پذیرنده")
            }
            OutlinedButton(
                onClick = onBackToRelay,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth().defaultMinSize(minHeight = TazhadSpacing.touchTargetMin),
            ) {
                Text("ادامه در حالت رله پیامک دستگاه")
            }
        }
    }
}

@Composable
private fun MerchantPinLockScreen(
    onUnlock: (String) -> Boolean,
    onSignOut: () -> Unit,
) {
    SecureScreenEffect(enabled = true)
    var pin by remember { mutableStateOf("") }
    var err by remember { mutableStateOf<String?>(null) }
    Column(
        modifier = Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        TazhadEmblem(size = 48.dp)
        Spacer(Modifier.height(14.dp))
        Text("قفل امنیتی پنل پذیرنده", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(12.dp))
        OutlinedTextField(
            value = pin,
            onValueChange = { pin = PersianFormatters.normalizeDigits(it).filter { c -> c.isDigit() }.take(8); err = null },
            label = { Text("پین امنیتی") },
            visualTransformation = PasswordVisualTransformation(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )
        if (err != null) {
            Spacer(Modifier.height(6.dp))
            Text(err.orEmpty(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
        }
        Spacer(Modifier.height(12.dp))
        Button(
            onClick = { if (!onUnlock(pin)) err = "پین واردشده نادرست است" },
            enabled = pin.length >= 4,
            modifier = Modifier.fillMaxWidth().defaultMinSize(minHeight = TazhadSpacing.touchTargetMin),
        ) {
            Icon(Icons.Rounded.Lock, contentDescription = null)
            Spacer(Modifier.width(8.dp))
            Text("باز کردن قفل")
        }
        Spacer(Modifier.height(8.dp))
        OutlinedButton(onClick = onSignOut, modifier = Modifier.fillMaxWidth().defaultMinSize(minHeight = TazhadSpacing.touchTargetMin)) {
            Text("خروج از حساب")
        }
    }
}

@Composable
private fun MerchantOverviewContent(state: MerchantPortalUiState, viewModel: MerchantPortalViewModel) {
    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (state.appMode == AppMode.DESIGN_PREVIEW) {
            TazhadStatusBadge(text = "پیش‌نمایش ایزوله پذیرنده (${state.storeName})", tone = TazhadTone.Primary)
        }
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            TazhadCurrencySelector(selected = state.currencyMode, onSelect = viewModel::setCurrencyMode)
            IconButton(onClick = viewModel::refreshMerchantData) {
                Icon(Icons.Rounded.Refresh, contentDescription = "به‌روزرسانی")
            }
        }
        MerchantLoadable(state.dashboardState, onRetry = viewModel::loadDashboard, onReLogin = viewModel::signOut) { dash ->
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                TazhadMetricCard(
                    title = "فروش امروز",
                    value = PersianFormatters.formatMoney(dash.salesTodayRial, state.currencyMode),
                    icon = Icons.AutoMirrored.Rounded.TrendingUp,
                    tone = TazhadTone.Primary,
                    supportingText = "${PersianFormatters.toPersianDigits(dash.paidCountToday)} پرداخت موفق",
                    modifier = Modifier.weight(1f),
                )
                TazhadMetricCard(
                    title = "فروش دوره",
                    value = PersianFormatters.formatMoney(dash.periodSalesRial, state.currencyMode),
                    icon = Icons.Rounded.Analytics,
                    tone = TazhadTone.Success,
                    modifier = Modifier.weight(1f),
                )
            }
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                TazhadMetricCard(
                    title = "مغایرت / بررسی",
                    value = "${PersianFormatters.toPersianDigits(dash.unmatchedCount)} / ${PersianFormatters.toPersianDigits(dash.paidReviewCount)}",
                    icon = Icons.Rounded.MarkEmailRead,
                    tone = if (dash.unmatchedCount > 0) TazhadTone.Warning else TazhadTone.Success,
                    modifier = Modifier.weight(1f),
                    onClick = { viewModel.selectSection(MerchantSection.MESSAGES_AND_UNMATCHED) },
                )
                TazhadMetricCard(
                    title = "دستگاه‌های آنلاین",
                    value = "${PersianFormatters.toPersianDigits(dash.onlineDevicesCount)} از ${PersianFormatters.toPersianDigits(dash.totalDevicesCount)}",
                    icon = Icons.Rounded.PhoneAndroid,
                    tone = TazhadTone.Primary,
                    modifier = Modifier.weight(1f),
                    onClick = { viewModel.selectSection(MerchantSection.DEVICES) },
                )
            }
            TazhadSectionCard {
                Text("روند فروش ${dash.storeName}", style = MaterialTheme.typography.titleMedium)
                TazhadCompactLineChart(points = dash.salesTrend)
            }
            TazhadSectionCard {
                TazhadKeyValueRow("پلن تعرفه فعلی", "${dash.planNameFa} (کارمزد ${PersianFormatters.toPersianDigits(dash.feePercent)}٪)")
                TazhadKeyValueRow("تخمین مبلغ قابل تسویه", PersianFormatters.formatMoney(dash.availableSettlementEstimateRial, state.currencyMode))
                TazhadKeyValueRow("کارت‌های بانکی متصل", PersianFormatters.toPersianDigits(dash.activeCardsCount))
                TazhadKeyValueRow("خطاهای وب‌هوک ۲۴ ساعت", PersianFormatters.toPersianDigits(dash.failedWebhooksCount), showDivider = false)
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun MerchantSalesAndSettlementContent(state: MerchantPortalUiState, viewModel: MerchantPortalViewModel) {
    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf(7, 30, 90).forEach { days ->
                FilterChip(
                    selected = state.salesDays == days,
                    onClick = { viewModel.setSalesDays(days) },
                    label = { Text("${PersianFormatters.toPersianDigits(days)} روز اخیر") },
                )
            }
        }
        TazhadPartialDataNotice(
            text = "این بخش برآورد مبلغ قابل تسویه فروشگاه شما را نمایش می‌دهد؛ ثبت درخواست تسویه و واریز واقعی با تکمیل اندپوینت بک‌اند فعال می‌شود.",
        )
        MerchantLoadable(state.dashboardState, onRetry = viewModel::loadDashboard, onReLogin = viewModel::signOut) { dash ->
            TazhadMetricCard(
                title = "برآورد موجودی آماده تسویه",
                value = PersianFormatters.formatMoney(dash.availableSettlementEstimateRial, state.currencyMode),
                icon = Icons.Rounded.AccountBalanceWallet,
                tone = TazhadTone.Success,
                supportingText = "کارمزد پلن ${dash.planNameFa}: ${PersianFormatters.toPersianDigits(dash.feePercent)}٪",
                modifier = Modifier.fillMaxWidth(),
            )
            TazhadSectionCard {
                Text("نمودار فروش اختصاصی فروشگاه", style = MaterialTheme.typography.titleMedium)
                TazhadCompactLineChart(points = dash.salesTrend)
            }
        }
    }
}

@Composable
private fun MerchantOrdersContent(state: MerchantPortalUiState, viewModel: MerchantPortalViewModel) {
    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        TazhadPartialDataNotice(
            text = "فهرست لینک‌های پرداخت در اپلیکیشن موبایل پذیرنده منوط به افزوده شدن اندپوینت v1/merchant/payment-links در سرور است؛ فعلاً سفارش‌های ایجادشده نمایش داده می‌شوند.",
        )
        MerchantLoadable(state.ordersState, onRetry = viewModel::loadOrders, onReLogin = viewModel::signOut) { orders ->
            if (orders.isEmpty()) {
                TazhadEmptyState("سفارشی وجود ندارد", "هنوز سفارشی برای فروشگاه شما ثبت نشده است.")
            } else {
                orders.forEach { order ->
                    TazhadSectionCard {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(order.orderRef, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                            TazhadStatusBadge(text = order.status, tone = if (order.status == "paid") TazhadTone.Success else TazhadTone.Warning)
                        }
                        TazhadKeyValueRow("مبلغ", PersianFormatters.formatMoney(order.totalAmountRial, state.currencyMode))
                        TazhadKeyValueRow("کارت مقصد", order.maskedCard ?: "نامشخص", ltrValue = true, showDivider = false)
                    }
                }
            }
        }
    }
}

@Composable
private fun MerchantMessagesContent(state: MerchantPortalUiState, viewModel: MerchantPortalViewModel) {
    var orderIdInput by remember { mutableStateOf("") }
    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text("پرداخت‌های نیازمند بررسی و تطبیق", style = MaterialTheme.typography.titleMedium)
        MerchantLoadable(state.unmatchedState, onRetry = viewModel::loadUnmatched, onReLogin = viewModel::signOut) { unmatched ->
            if (unmatched.isEmpty()) {
                TazhadEmptyState("مورد تطبیق‌نشده‌ای نیست", "تمام واریزهای این فروشگاه به‌صورت خودکار تطبیق یافته‌اند.")
            } else {
                unmatched.forEach { msg ->
                    TazhadSectionCard {
                        TazhadMessageRow(
                            bankName = msg.bankNameFa,
                            maskedSender = msg.maskedSender,
                            maskedCard = msg.maskedCardOrAccount,
                            amountText = msg.amountRial?.let { PersianFormatters.formatMoney(it, state.currencyMode) } ?: "نامشخص",
                            receivedTimeText = PersianFormatters.formatJalaliDateTime(msg.receivedAtIso),
                            sourceDeviceName = msg.sourceDeviceName,
                            storeCandidateName = state.storeName,
                            statusLabel = msg.status.labelFa,
                            statusTone = msg.status.tone,
                            confidenceLabel = msg.processingConfidenceText,
                            duplicateStatusLabel = msg.duplicateStatusText,
                            orderRef = msg.matchedOrderRef,
                            onClick = {},
                        )
                        OutlinedTextField(
                            value = orderIdInput,
                            onValueChange = { orderIdInput = it },
                            label = { Text("شناسه سفارش فروشگاه (Order ID)") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                        Button(
                            onClick = { viewModel.confirmOwnUnmatched(msg.id, orderIdInput.trim()) },
                            enabled = orderIdInput.isNotBlank(),
                            modifier = Modifier.fillMaxWidth().defaultMinSize(minHeight = TazhadSpacing.touchTargetMin),
                        ) {
                            Text("تطبیق این واریز با سفارش")
                        }
                    }
                }
            }
        }
        HorizontalDivider()
        Text("همه پیامک‌های بانکی فروشگاه", style = MaterialTheme.typography.titleMedium)
        MerchantLoadable(state.messagesState, onRetry = viewModel::loadMessages, onReLogin = viewModel::signOut) { messages ->
            messages.forEach { msg ->
                TazhadMessageRow(
                    bankName = msg.bankNameFa,
                    maskedSender = msg.maskedSender,
                    maskedCard = msg.maskedCardOrAccount,
                    amountText = msg.amountRial?.let { PersianFormatters.formatMoney(it, state.currencyMode) } ?: "نامشخص",
                    receivedTimeText = PersianFormatters.formatJalaliDateTime(msg.receivedAtIso),
                    sourceDeviceName = msg.sourceDeviceName,
                    storeCandidateName = state.storeName,
                    statusLabel = msg.status.labelFa,
                    statusTone = msg.status.tone,
                    confidenceLabel = msg.processingConfidenceText,
                    duplicateStatusLabel = msg.duplicateStatusText,
                    orderRef = msg.matchedOrderRef,
                    onClick = {},
                )
            }
        }
    }
}

@Composable
private fun MerchantCardsContent(state: MerchantPortalUiState, viewModel: MerchantPortalViewModel) {
    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        MerchantLoadable(state.cardsState, onRetry = viewModel::loadCards, onReLogin = viewModel::signOut) { cards ->
            if (cards.isEmpty()) {
                TazhadEmptyState("کارت فعالی متصل نیست", "با پشتیبانی برای اختصاص کارت بانکی هماهنگ کنید.")
            } else {
                cards.forEach { c ->
                    TazhadSectionCard {
                        TazhadKeyValueRow("بانک", c.bankNameFa)
                        TazhadMaskedValueRow("شماره کارت", c.maskedCard, null)
                        TazhadMaskedValueRow("شبا", c.maskedSheba, null)
                        TazhadKeyValueRow("وضعیت", if (c.active) "فعال" else "غیرفعال", showDivider = false)
                    }
                }
            }
        }
    }
}

@Composable
private fun MerchantDevicesContent(state: MerchantPortalUiState, viewModel: MerchantPortalViewModel) {
    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        MerchantLoadable(state.devicesState, onRetry = viewModel::loadDevices, onReLogin = viewModel::signOut) { devices ->
            if (devices.isEmpty()) {
                TazhadEmptyState("دستگاه رله متصل نیست", "دستگاه رله برای این فروشگاه جفت نشده است.")
            } else {
                devices.forEach { d ->
                    TazhadDeviceHealthRow(
                        deviceName = d.label,
                        storeName = state.storeName,
                        healthLabel = d.healthStatus,
                        healthTone = if (d.healthStatus == "online") TazhadTone.Success else TazhadTone.Danger,
                        batteryPercent = d.battery,
                        networkLabel = d.network.orEmpty(),
                        notifPermissionOk = d.notifAccess,
                        queueDepth = d.pendingQueueCount,
                        lastHeartbeatText = PersianFormatters.formatRelativeFa(d.lastHeartbeatIso),
                        onClick = {},
                    )
                }
            }
        }
    }
}

@Composable
private fun MerchantWebhooksContent(state: MerchantPortalUiState, viewModel: MerchantPortalViewModel) {
    val context = LocalContext.current
    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        MerchantLoadable(state.webhooksState, onRetry = viewModel::loadWebhooks, onReLogin = viewModel::signOut) { (endpoints, deliveries) ->
            endpoints.forEach { ep ->
                TazhadSectionCard {
                    TazhadKeyValueRow("نشانی وب‌هوک", ep.url, ltrValue = true)
                    TazhadKeyValueRow("رویدادها", ep.events.joinToString(", "), ltrValue = true, showDivider = false)
                    OutlinedButton(
                        onClick = {
                            val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                            cm.setPrimaryClip(ClipData.newPlainText("Webhook URL", ep.url))
                            Toast.makeText(context, "نشانی وب‌هوک کپی شد", Toast.LENGTH_SHORT).show()
                        },
                        modifier = Modifier.defaultMinSize(minHeight = TazhadSpacing.touchTargetMin),
                    ) {
                        Text("کپی نشانی وب‌هوک")
                    }
                }
            }
            deliveries.forEach { del ->
                TazhadSectionCard {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(del.event, style = MaterialTheme.typography.titleSmall)
                        TazhadStatusBadge(text = del.status, tone = if (del.status == "sent") TazhadTone.Success else TazhadTone.Danger)
                    }
                    TazhadKeyValueRow("کد پاسخ", "HTTP ${del.responseCode ?: "—"}", showDivider = false)
                }
            }
        }
    }
}

@Composable
private fun MerchantApiKeysContent(state: MerchantPortalUiState, viewModel: MerchantPortalViewModel) {
    SecureScreenEffect(enabled = true)
    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        TazhadPartialDataNotice(
            text = "کلیدهای API به‌صورت ماسک‌شده نمایش داده می‌شوند و ایجاد کلید جدید از داشبورد وب تژاد پی انجام می‌شود.",
        )
        MerchantLoadable(state.apiKeysState, onRetry = viewModel::loadApiKeys, onReLogin = viewModel::signOut) { keys ->
            if (keys.isEmpty()) {
                TazhadEmptyState("کلید API فعالی وجود ندارد", "هیچ کلید API برای فروشگاه شما صادر نشده است.")
            } else {
                keys.forEach { k ->
                    TazhadSectionCard {
                        TazhadMaskedValueRow("پیشوند کلید", k.keyPrefixMasked, null)
                        TazhadKeyValueRow("دسترسی‌ها (Scopes)", k.scopes.joinToString(", "), ltrValue = true)
                        TazhadKeyValueRow("وضعیت", if (k.revoked) "لغوشده" else "فعال", showDivider = false)
                    }
                }
            }
        }
    }
}

@Composable
private fun MerchantSecuritySettingsContent(state: MerchantPortalUiState, viewModel: MerchantPortalViewModel) {
    SecureScreenEffect(enabled = true)
    var pinDraft by remember { mutableStateOf("") }
    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        TazhadSectionCard {
            Text("حساب کاربری و قفل محلی پذیرنده", style = MaterialTheme.typography.titleMedium)
            TazhadKeyValueRow("ایمیل حساب", state.user?.email ?: "—", ltrValue = true)
            TazhadKeyValueRow("فروشگاه اختصاصی", state.storeName, showDivider = false)
        }
        TazhadSectionCard {
            OutlinedTextField(
                value = pinDraft,
                onValueChange = { pinDraft = PersianFormatters.normalizeDigits(it).filter { c -> c.isDigit() }.take(8) },
                label = { Text(if (state.hasPinLock) "تغییر پین پنل پذیرنده" else "تنظیم پین امنیتی پنل") },
                visualTransformation = PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            Button(
                onClick = { viewModel.setPin(pinDraft); pinDraft = "" },
                enabled = pinDraft.length >= 4,
                modifier = Modifier.fillMaxWidth().defaultMinSize(minHeight = TazhadSpacing.touchTargetMin),
            ) {
                Text("ذخیره پین")
            }
            if (state.hasPinLock) {
                OutlinedButton(
                    onClick = viewModel::lockNow,
                    modifier = Modifier.fillMaxWidth().defaultMinSize(minHeight = TazhadSpacing.touchTargetMin),
                ) {
                    Text("قفل فوری پنل")
                }
            }
        }
        OutlinedButton(
            onClick = viewModel::signOut,
            modifier = Modifier.fillMaxWidth().defaultMinSize(minHeight = TazhadSpacing.touchTargetMin),
        ) {
            Text("خروج از حساب پذیرنده")
        }
    }
}

@Composable
private fun <T> MerchantLoadable(
    state: LoadableState<T>,
    onRetry: () -> Unit,
    onReLogin: () -> Unit,
    content: @Composable (T) -> Unit,
) {
    when (state) {
        is LoadableState.Loading -> TazhadSkeletonList(3)
        is LoadableState.Error -> {
            if (state.isSessionExpired) {
                TazhadSessionExpiredState(onReLogin = onReLogin)
            } else if (state.isPermissionDenied) {
                TazhadPermissionDeniedState(requiredRoleLabel = "حساب پذیرنده مجاز")
            } else {
                if (state.isOffline) TazhadOfflineBanner()
                TazhadErrorBanner(title = "خطا در دریافت اطلاعات", message = state.message, onRetry = onRetry)
            }
        }
        is LoadableState.Ready -> content(state.data)
    }
}
