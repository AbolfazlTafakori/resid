package ir.tazhadpay.owner

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.rounded.TrendingUp
import androidx.compose.material.icons.rounded.AccountBalanceWallet
import androidx.compose.material.icons.rounded.AddBusiness
import androidx.compose.material.icons.rounded.Analytics
import androidx.compose.material.icons.rounded.CreditCard
import androidx.compose.material.icons.rounded.MarkEmailRead
import androidx.compose.material.icons.rounded.PendingActions
import androidx.compose.material.icons.rounded.Payments
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import ir.tazhadpay.core.data.AppMode
import ir.tazhadpay.core.domain.LoadableState
import ir.tazhadpay.core.format.CurrencyDisplayMode
import ir.tazhadpay.core.format.PersianFormatters
import ir.tazhadpay.core.theme.TazhadSpacing
import ir.tazhadpay.core.theme.TazhadTheme
import ir.tazhadpay.core.ui.AlertRow
import ir.tazhadpay.core.ui.EmptyState
import ir.tazhadpay.core.ui.MetricCard
import ir.tazhadpay.core.ui.QuickActionButton
import ir.tazhadpay.core.ui.SectionHeader
import ir.tazhadpay.core.ui.StatusBadge
import ir.tazhadpay.core.ui.TazhadCurrencySelector
import ir.tazhadpay.core.ui.TazhadTone
import ir.tazhadpay.core.ui.TransactionRow

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun OwnerOverviewScreen(
    state: OwnerUiState,
    viewModel: OwnerViewModel,
) {
    val screenWidthDp = LocalConfiguration.current.screenWidthDp
    val fontScale = LocalDensity.current.fontScale
    val singleColumnKpi = screenWidthDp < 365 || fontScale >= 1.2f
    val alerts = (state.alertsState as? LoadableState.Ready)?.data.orEmpty()

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(
            horizontal = TazhadSpacing.screenHorizontal,
            vertical = TazhadSpacing.md,
        ),
        verticalArrangement = Arrangement.spacedBy(TazhadSpacing.mainSectionSpacing),
    ) {
        // 2. Greeting + current date + compact currency switcher
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Text(
                        text = "سلام، ${state.activeRole.labelFa}",
                        style = MaterialTheme.typography.titleLarge,
                        color = MaterialTheme.colorScheme.onBackground,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        text = "سه‌شنبه ۹ دی ۱۴۰۵" + if (state.appMode == AppMode.DESIGN_PREVIEW) " · پیش‌نمایش" else "",
                        style = MaterialTheme.typography.bodySmall,
                        color = TazhadTheme.colors.mutedText,
                        maxLines = 1,
                    )
                }
                Spacer(Modifier.width(8.dp))
                TazhadCurrencySelector(
                    selected = state.currencyMode,
                    onSelect = viewModel::setCurrencyMode,
                )
            }
        }

        item {
            OwnerLoadableContainer(
                state = state.overviewState,
                onRetry = viewModel::loadOverview,
                onReLogin = { viewModel.signOut(false) },
                skeletonCount = 3,
                isPreviewEmptyOverride = state.isPreviewEmptyActive(),
                emptyTitle = "داده‌ای برای نمای کلی ثبت نشده است",
                emptyDescription = "پس از ثبت سفارش یا پیامک بانکی، شاخص‌های عملیاتی در این بخش نمایش داده می‌شوند.",
                onResetEmptyState = { viewModel.setPreviewStateOverride(PreviewStateOverride.NONE) },
            ) { overview ->
                Column(verticalArrangement = Arrangement.spacedBy(TazhadSpacing.mainSectionSpacing)) {
                    // 3. Compact system status strip
                    val online = overview.health.onlineDevices
                    val issues = overview.unstableDevicesCount + overview.failedWebhooksCount
                    val statusTone = if (issues > 0) TazhadTone.Warning else TazhadTone.Success
                    val stripText = if (issues > 0) {
                        "${PersianFormatters.toPersianDigits(online)} دستگاه آنلاین · ${PersianFormatters.toPersianDigits(issues)} مورد بررسی"
                    } else {
                        "سامانه پایدار · ${PersianFormatters.toPersianDigits(online)} دستگاه آنلاین"
                    }
                    Surface(
                        onClick = { viewModel.navigateTo(OwnerDestination.DEVICES) },
                        shape = RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(TazhadSpacing.borderWidth, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 11.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            val dotColor = when (statusTone) {
                                TazhadTone.Success -> TazhadTheme.colors.success
                                TazhadTone.Warning -> TazhadTheme.colors.warning
                                else -> MaterialTheme.colorScheme.primary
                            }
                            Box(
                                modifier = Modifier
                                    .size(8.dp)
                                    .clip(CircleShape)
                                    .background(dotColor),
                            )
                            Text(
                                text = stripText,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurface,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.weight(1f),
                            )
                            StatusBadge(
                                text = if (issues > 0) "بررسی" else "سالم",
                                tone = statusTone,
                                showDot = false,
                            )
                        }
                    }

                    // 4. Four KPI metrics (carousel on narrow <400dp, 2-col grid on 430dp/tablet)
                    val kpis = listOf(
                        Triple(
                            "فروش امروز",
                            PersianFormatters.formatMoney(overview.totalSalesTodayRial, state.currencyMode),
                            "${PersianFormatters.toPersianDigits(overview.successfulPaymentsToday)} تراکنش موفق",
                        ) to (Icons.AutoMirrored.Rounded.TrendingUp to TazhadTone.Primary),
                        Triple(
                            "فروش دوره",
                            PersianFormatters.formatMoney(overview.totalSalesPeriodRial, state.currencyMode),
                            "بازه ${overview.periodPreset.labelFa}",
                        ) to (Icons.Rounded.Analytics to TazhadTone.Success),
                        Triple(
                            "آماده تسویه",
                            PersianFormatters.formatMoney(overview.availableSettlementRial, state.currencyMode),
                            "خالص پس از کسر کارمزد",
                        ) to (Icons.Rounded.AccountBalanceWallet to TazhadTone.Success),
                        Triple(
                            "سفارش‌های در انتظار",
                            PersianFormatters.toPersianDigits(overview.pendingOrdersCount),
                            "مغایرت باز: ${PersianFormatters.toPersianDigits(overview.unmatchedMessagesCount)}",
                        ) to (Icons.Rounded.PendingActions to if (overview.pendingOrdersCount > 0) TazhadTone.Warning else TazhadTone.Neutral),
                    )
                    val kpiClicks = listOf(
                        { viewModel.navigateTo(OwnerDestination.ACCOUNTING) },
                        { viewModel.navigateTo(OwnerDestination.ACCOUNTING) },
                        { viewModel.navigateTo(OwnerDestination.SETTLEMENT) },
                        { viewModel.navigateTo(OwnerDestination.ORDERS) },
                    )

                    if (singleColumnKpi) {
                        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            kpis.indices.forEach { idx ->
                                val (texts, iconAndTone) = kpis[idx]
                                MetricCard(
                                    label = texts.first,
                                    value = texts.second,
                                    caption = texts.third,
                                    icon = iconAndTone.first,
                                    tone = iconAndTone.second,
                                    onClick = kpiClicks[idx],
                                    modifier = Modifier.fillMaxWidth(),
                                )
                            }
                        }
                    } else {
                        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                for (idx in 0..1) {
                                    val (texts, iconAndTone) = kpis[idx]
                                    MetricCard(
                                        label = texts.first,
                                        value = texts.second,
                                        caption = texts.third,
                                        icon = iconAndTone.first,
                                        tone = iconAndTone.second,
                                        onClick = kpiClicks[idx],
                                        modifier = Modifier.weight(1f),
                                    )
                                }
                            }
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                for (idx in 2..3) {
                                    val (texts, iconAndTone) = kpis[idx]
                                    MetricCard(
                                        label = texts.first,
                                        value = texts.second,
                                        caption = texts.third,
                                        icon = iconAndTone.first,
                                        tone = iconAndTone.second,
                                        onClick = kpiClicks[idx],
                                        modifier = Modifier.weight(1f),
                                    )
                                }
                            }
                        }
                    }

                    // 5. Quick actions
                    Column(verticalArrangement = Arrangement.spacedBy(TazhadSpacing.smallSectionSpacing)) {
                        SectionHeader(title = "دسترسی سریع")
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            QuickActionButton(
                                label = "افزودن فروشگاه",
                                icon = Icons.Rounded.AddBusiness,
                                onClick = { viewModel.navigateTo(OwnerDestination.STORES, openCreateStore = true) },
                            )
                            QuickActionButton(
                                label = "مدیریت کارت‌ها",
                                icon = Icons.Rounded.CreditCard,
                                onClick = { viewModel.navigateTo(OwnerDestination.BANK_ACCOUNTS) },
                            )
                            QuickActionButton(
                                label = "بررسی پیام‌ها",
                                icon = Icons.Rounded.MarkEmailRead,
                                onClick = { viewModel.navigateTo(OwnerDestination.UNMATCHED) },
                            )
                            QuickActionButton(
                                label = "مشاهده تسویه‌ها",
                                icon = Icons.Rounded.Payments,
                                onClick = { viewModel.navigateTo(OwnerDestination.SETTLEMENT) },
                            )
                        }
                    }

                    // 6. Store performance summary
                    Column(verticalArrangement = Arrangement.spacedBy(TazhadSpacing.smallSectionSpacing)) {
                        SectionHeader(
                            title = "عملکرد فروشگاه‌ها",
                            actionLabel = "مشاهده همه",
                            onAction = { viewModel.navigateTo(OwnerDestination.STORES) },
                        )
                        if (overview.topStores.isEmpty()) {
                            EmptyState(
                                title = "فروشگاهی ثبت نشده",
                                description = "با افزودن اولین فروشگاه، خلاصه فروش آن در این قسمت نمایش داده می‌شود.",
                            )
                        } else {
                            Surface(
                                shape = RoundedCornerShape(TazhadSpacing.cardRadius),
                                color = MaterialTheme.colorScheme.surface,
                                border = BorderStroke(TazhadSpacing.borderWidth, MaterialTheme.colorScheme.outlineVariant),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Column {
                                    val visibleStores = overview.topStores.take(3)
                                    visibleStores.forEachIndexed { idx, store ->
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clickable { viewModel.openStoreDetail(store.id) }
                                                .padding(horizontal = TazhadSpacing.cardPadding, vertical = 12.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                        ) {
                                            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                                Text(
                                                    text = store.name,
                                                    style = MaterialTheme.typography.titleMedium,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis,
                                                )
                                                Text(
                                                    text = "${PersianFormatters.toPersianDigits(store.successfulPaymentsCount)} پرداخت موفق · ${PersianFormatters.toPersianDigits(store.activeDevicesCount)}/${PersianFormatters.toPersianDigits(store.devicesCount)} دستگاه",
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = TazhadTheme.colors.mutedText,
                                                    maxLines = 1,
                                                )
                                            }
                                            Spacer(Modifier.width(8.dp))
                                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                                Column(horizontalAlignment = Alignment.End) {
                                                    Text(
                                                        text = PersianFormatters.formatMoney(store.salesTodayRial, state.currencyMode),
                                                        style = MaterialTheme.typography.bodyMedium,
                                                        fontWeight = FontWeight.Bold,
                                                        maxLines = 1,
                                                    )
                                                    StatusBadge(
                                                        text = if (store.status == "active") "فعال" else "تعلیق",
                                                        tone = if (store.status == "active") TazhadTone.Success else TazhadTone.Danger,
                                                        showDot = false,
                                                    )
                                                }
                                                Icon(
                                                    imageVector = Icons.AutoMirrored.Rounded.KeyboardArrowLeft,
                                                    contentDescription = null,
                                                    tint = TazhadTheme.colors.mutedText,
                                                    modifier = Modifier.size(18.dp),
                                                )
                                            }
                                        }
                                        if (idx < visibleStores.lastIndex) {
                                            HorizontalDivider(thickness = TazhadSpacing.borderWidth, color = MaterialTheme.colorScheme.outlineVariant)
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // 7. Operational alerts (max 3 compact rows + "مشاهده همه")
                    Column(verticalArrangement = Arrangement.spacedBy(TazhadSpacing.smallSectionSpacing)) {
                        SectionHeader(
                            title = "هشدارهای عملیاتی",
                            actionLabel = "مشاهده همه",
                            onAction = { viewModel.navigateTo(OwnerDestination.ALERTS) },
                        )
                        val openAlerts = alerts.take(3)
                        if (openAlerts.isEmpty()) {
                            EmptyState(
                                title = "هشدار بازی وجود ندارد",
                                description = "تمام دستگاه‌ها و وب‌هوک‌ها در وضعیت عادی قرار دارند.",
                            )
                        } else {
                            Surface(
                                shape = RoundedCornerShape(TazhadSpacing.cardRadius),
                                color = MaterialTheme.colorScheme.surface,
                                border = BorderStroke(TazhadSpacing.borderWidth, MaterialTheme.colorScheme.outlineVariant),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Column {
                                    openAlerts.forEachIndexed { idx, alert ->
                                        val tone = when (alert.severity) {
                                            "critical" -> TazhadTone.Danger
                                            "warning" -> TazhadTone.Warning
                                            else -> TazhadTone.Primary
                                        }
                                        AlertRow(
                                            severity = alert.severity,
                                            title = alert.title,
                                            description = alert.message,
                                            statusLabel = if (alert.acknowledged) "دیده‌شده" else when (alert.severity) {
                                                "critical" -> "بحرانی"
                                                "warning" -> "هشدار"
                                                else -> "اطلاع"
                                            },
                                            tone = if (alert.acknowledged) TazhadTone.Neutral else tone,
                                            onClick = { viewModel.navigateTo(OwnerDestination.ALERTS) },
                                            actionLabel = if (!alert.acknowledged && OwnerAccessPolicy.isAllowed(state.activeRole, OwnerSensitiveAction.CHANGE_DEVICE_STATE)) "رسیدگی" else null,
                                            onAction = { viewModel.acknowledgeAlert(alert.id) },
                                            showDivider = idx < openAlerts.lastIndex,
                                        )
                                    }
                                }
                            }
                        }
                    }

                    // 8. Recent payment activity
                    Column(verticalArrangement = Arrangement.spacedBy(TazhadSpacing.smallSectionSpacing)) {
                        SectionHeader(
                            title = "تراکنش‌های اخیر",
                            actionLabel = "مشاهده همه",
                            onAction = { viewModel.navigateTo(OwnerDestination.ORDERS) },
                        )
                        val txs = overview.recentTransactions.take(4)
                        if (txs.isEmpty()) {
                            EmptyState(
                                title = "تراکنش اخیری ثبت نشده است",
                                description = "آخرین پرداخت‌ها و وضعیت سفارش‌ها در این بخش نمایش داده می‌شود.",
                            )
                        } else {
                            Surface(
                                shape = RoundedCornerShape(TazhadSpacing.cardRadius),
                                color = MaterialTheme.colorScheme.surface,
                                border = BorderStroke(TazhadSpacing.borderWidth, MaterialTheme.colorScheme.outlineVariant),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Column {
                                    txs.forEachIndexed { idx, order ->
                                        val (stLabel, stTone) = mapOrderStatusFa(order.status)
                                        TransactionRow(
                                            storeName = order.storeName,
                                            orderRef = order.orderRef,
                                            amountText = PersianFormatters.formatMoney(order.totalAmountRial, state.currencyMode),
                                            timeText = PersianFormatters.formatRelativeFa(order.paidAtIso ?: order.createdAtIso),
                                            statusLabel = stLabel,
                                            tone = stTone,
                                            onClick = { viewModel.openStoreDetail(order.merchantId) },
                                            showDivider = idx < txs.lastIndex,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

fun mapOrderStatusFa(status: String): Pair<String, TazhadTone> = when (status) {
    "paid" -> "پرداخت‌شده" to TazhadTone.Success
    "pending" -> "در انتظار واریز" to TazhadTone.Warning
    "paid_review" -> "نیازمند بازبینی" to TazhadTone.Warning
    "cancelled" -> "لغوشده" to TazhadTone.Neutral
    "expired" -> "منقضی‌شده" to TazhadTone.Neutral
    else -> "ناموفق" to TazhadTone.Danger
}
