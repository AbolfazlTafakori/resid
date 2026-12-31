package ir.tazhadpay.owner

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Key
import androidx.compose.material.icons.rounded.MarkEmailRead
import androidx.compose.material.icons.rounded.PauseCircle
import androidx.compose.material.icons.rounded.PlayCircle
import androidx.compose.material.icons.rounded.Storefront
import androidx.compose.material.icons.rounded.Webhook
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import ir.tazhadpay.core.domain.LoadableState
import ir.tazhadpay.core.domain.MessageFilterQuery
import ir.tazhadpay.core.domain.StoreDetailBundle
import ir.tazhadpay.core.domain.StoreFilterKind
import ir.tazhadpay.core.domain.StoreSummaryItem
import ir.tazhadpay.core.format.PersianFormatters
import ir.tazhadpay.core.security.SecureScreenEffect
import ir.tazhadpay.core.theme.TazhadSpacing
import ir.tazhadpay.core.theme.TazhadTheme
import ir.tazhadpay.core.ui.ConfirmationDialog
import ir.tazhadpay.core.ui.DeviceRow
import ir.tazhadpay.core.ui.DropdownOption
import ir.tazhadpay.core.ui.EmptyState
import ir.tazhadpay.core.ui.FilterChipGroup
import ir.tazhadpay.core.ui.FilterChipSpec
import ir.tazhadpay.core.ui.GroupedSettingsCard
import ir.tazhadpay.core.ui.SearchField
import ir.tazhadpay.core.ui.StatusBadge
import ir.tazhadpay.core.ui.StoreCard
import ir.tazhadpay.core.ui.TazhadBottomSheet
import ir.tazhadpay.core.ui.TazhadDropdownField
import ir.tazhadpay.core.ui.TazhadKeyValueRow
import ir.tazhadpay.core.ui.TazhadReauthDialog
import ir.tazhadpay.core.ui.TazhadSectionCard
import ir.tazhadpay.core.ui.TazhadTextField
import ir.tazhadpay.core.ui.TazhadTone
import ir.tazhadpay.core.ui.TransactionRow

@Composable
fun OwnerStoresScreen(
    state: OwnerUiState,
    viewModel: OwnerViewModel,
) {
    val selectedStoreId = state.selectedStoreId
    if (selectedStoreId != null && state.storeDetailState != null) {
        StoreDetailScreen(
            storeId = selectedStoreId,
            detailState = state.storeDetailState,
            selectedTab = state.selectedStoreTab,
            state = state,
            viewModel = viewModel,
        )
        return
    }

    var showCreateDialog by remember { mutableStateOf(false) }
    val canCreate = OwnerAccessPolicy.isAllowed(state.activeRole, OwnerSensitiveAction.CREATE_OR_MODIFY_STORE)

    LaunchedEffect(state.openCreateStoreRequested) {
        if (state.openCreateStoreRequested && canCreate) {
            showCreateDialog = true
            viewModel.consumeCreateStoreRequest()
        }
    }

    val chipSpecs = listOf(
        FilterChipSpec(StoreFilterKind.ALL.name, "همه"),
        FilterChipSpec(StoreFilterKind.ACTIVE.name, "فعال"),
        FilterChipSpec(StoreFilterKind.SUSPENDED.name, "تعلیق‌شده"),
        FilterChipSpec(StoreFilterKind.NEEDS_ATTENTION.name, "نیازمند توجه"),
        FilterChipSpec(StoreFilterKind.NO_ACTIVE_DEVICE.name, "بدون دستگاه"),
    )

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(
            horizontal = TazhadSpacing.screenHorizontal,
            vertical = TazhadSpacing.md,
        ),
        verticalArrangement = Arrangement.spacedBy(TazhadSpacing.smallSectionSpacing),
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text("مدیریت فروشگاه‌ها", style = MaterialTheme.typography.titleLarge)
                    Text(
                        text = "${PersianFormatters.toPersianDigits(state.filteredStores.size)} فروشگاه نمایش‌داده‌شده",
                        style = MaterialTheme.typography.bodySmall,
                        color = TazhadTheme.colors.mutedText,
                    )
                }
                if (canCreate) {
                    Button(
                        onClick = { showCreateDialog = true },
                        shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = TazhadTheme.colors.actionBlue,
                            contentColor = Color.White,
                        ),
                        modifier = Modifier.height(TazhadSpacing.buttonHeight),
                    ) {
                        Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("افزودن فروشگاه", style = MaterialTheme.typography.labelLarge)
                    }
                }
            }
        }

        item {
            SearchField(
                value = state.storeSearchQuery,
                onValueChange = { viewModel.setStoreFilter(state.storeFilter, it) },
                placeholder = "جستجو با نام، اسلاگ یا شناسه فروشگاه…",
            )
        }

        item {
            FilterChipGroup(
                chips = chipSpecs,
                selectedId = state.storeFilter.name,
                onSelect = { id ->
                    val kind = StoreFilterKind.entries.firstOrNull { it.name == id } ?: StoreFilterKind.ALL
                    viewModel.setStoreFilter(kind)
                },
            )
        }

        item {
            OwnerLoadableContainer(
                state = state.storesState,
                onRetry = viewModel::loadStores,
                onReLogin = { viewModel.signOut(false) },
                skeletonCount = 3,
                isPreviewEmptyOverride = state.isPreviewEmptyActive(),
                emptyTitle = "فروشگاهی ثبت نشده است",
                emptyDescription = "با زدن دکمه افزودن فروشگاه، اولین پذیرنده را تعریف کنید.",
                emptyIcon = Icons.Rounded.Storefront,
                onResetEmptyState = { viewModel.setPreviewStateOverride(PreviewStateOverride.NONE) },
            ) {
                val filtered = state.filteredStores
                if (filtered.isEmpty()) {
                    EmptyState(
                        title = "فروشگاهی با این فیلتر یافت نشد",
                        description = "عبارت جستجو یا وضعیت فیلتر را تغییر دهید.",
                        icon = Icons.Rounded.Storefront,
                        actionLabel = "نمایش همه فروشگاه‌ها",
                        onAction = { viewModel.setStoreFilter(StoreFilterKind.ALL, "") },
                    )
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(TazhadSpacing.smallSectionSpacing)) {
                        filtered.forEach { store ->
                            StoreCard(
                                name = store.name,
                                slug = store.slug,
                                active = store.status == "active",
                                todaySalesText = PersianFormatters.formatMoney(store.salesTodayRial, state.currencyMode),
                                successfulPaymentsText = "${PersianFormatters.toPersianDigits(store.successfulPaymentsCount)} واریز موفق",
                                cardsAndDevicesText = "${PersianFormatters.toPersianDigits(store.cardsCount)} کارت · ${PersianFormatters.toPersianDigits(store.activeDevicesCount)}/${PersianFormatters.toPersianDigits(store.devicesCount)} دستگاه",
                                webhookHealthy = store.webhookHealthy,
                                webhookStatusText = if (store.webhookHealthy) "وب‌هوک سالم" else if (store.webhookUrl == null) "بدون وب‌هوک" else "خطای وب‌هوک",
                                lastActivityText = PersianFormatters.formatRelativeFa(store.lastActivityIso),
                                onClick = { viewModel.openStoreDetail(store.id) },
                            )
                        }
                    }
                }
            }
        }
    }

    if (showCreateDialog) {
        CreateStoreSheet(
            busy = state.actionBusy,
            onDismiss = { showCreateDialog = false },
            onCreate = { name, slug, url ->
                viewModel.createStore(name, slug, url)
                showCreateDialog = false
            },
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun StoreDetailScreen(
    storeId: String,
    detailState: LoadableState<StoreDetailBundle>,
    selectedTab: StoreDetailTab,
    state: OwnerUiState,
    viewModel: OwnerViewModel,
) {
    val context = LocalContext.current
    var pendingConfirm by remember { mutableStateOf<Triple<String, String, () -> Unit>?>(null) }
    var pendingSoftDeleteStore by remember { mutableStateOf<String?>(null) }
    var pendingReauthRotate by remember { mutableStateOf<String?>(null) }
    var editStoreTarget by remember { mutableStateOf<StoreSummaryItem?>(null) }
    var webhookConfigTarget by remember { mutableStateOf<StoreSummaryItem?>(null) }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(
            horizontal = TazhadSpacing.screenHorizontal,
            vertical = TazhadSpacing.md,
        ),
        verticalArrangement = Arrangement.spacedBy(TazhadSpacing.smallSectionSpacing),
    ) {
        item {
            OwnerLoadableContainer(
                state = detailState,
                onRetry = { viewModel.loadStoreDetail(storeId) },
                onReLogin = { viewModel.signOut(false) },
                skeletonCount = 3,
                isPreviewEmptyOverride = state.isPreviewEmptyActive(),
                onResetEmptyState = { viewModel.setPreviewStateOverride(PreviewStateOverride.NONE) },
            ) { bundle ->
                val store = bundle.summary
                val canModify = OwnerAccessPolicy.isAllowed(state.activeRole, OwnerSensitiveAction.CREATE_OR_MODIFY_STORE)
                Column(verticalArrangement = Arrangement.spacedBy(TazhadSpacing.smallSectionSpacing)) {
                    TazhadSectionCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(store.name, style = MaterialTheme.typography.titleLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text(
                                    text = "${PersianFormatters.ltrIsolate(store.slug)} · پلن ${store.planNameFa} (کارمزد ${PersianFormatters.toPersianDigits(store.feePercent)}٪)",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = TazhadTheme.colors.mutedText,
                                )
                            }
                            StatusBadge(
                                text = if (store.status == "active") "فعال" else "تعلیق‌شده",
                                tone = if (store.status == "active") TazhadTone.Success else TazhadTone.Danger,
                            )
                        }
                        if (canModify) {
                            OutlinedButton(
                                onClick = { editStoreTarget = store },
                                shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                                modifier = Modifier.fillMaxWidth().height(TazhadSpacing.buttonHeight),
                            ) {
                                Icon(Icons.Rounded.Edit, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("ویرایش مشخصات فروشگاه", style = MaterialTheme.typography.labelLarge)
                            }
                        }
                    }

                    FilterChipGroup(
                        chips = StoreDetailTab.entries.map { FilterChipSpec(it.name, it.labelFa) },
                        selectedId = selectedTab.name,
                        wrapped = true,
                        onSelect = { id ->
                            val tab = StoreDetailTab.entries.firstOrNull { it.name == id } ?: StoreDetailTab.OVERVIEW
                            viewModel.selectStoreTab(tab)
                        },
                    )

                    when (selectedTab) {
                        StoreDetailTab.OVERVIEW -> {
                            GroupedSettingsCard("عملکرد و اطلاعات پایه") {
                                Column(modifier = Modifier.padding(TazhadSpacing.cardPadding)) {
                                    TazhadKeyValueRow("فروش امروز", PersianFormatters.formatMoney(store.salesTodayRial, state.currencyMode))
                                    TazhadKeyValueRow("فروش دوره", PersianFormatters.formatMoney(store.salesPeriodRial, state.currencyMode))
                                    TazhadKeyValueRow("پرداخت‌های موفق", PersianFormatters.toPersianDigits(store.successfulPaymentsCount))
                                    TazhadKeyValueRow("موجودی قابل تسویه", PersianFormatters.formatMoney(store.settlementBalanceRial, state.currencyMode))
                                    TazhadKeyValueRow("کارت‌های متصل", PersianFormatters.toPersianDigits(bundle.cards.size))
                                    TazhadKeyValueRow("ایمیل مالک", store.ownerEmail ?: "نامشخص", ltrValue = true, showDivider = false)
                                }
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                                OutlinedButton(
                                    onClick = {
                                        viewModel.setMessageFilter(MessageFilterQuery(storeId = store.id))
                                        viewModel.navigateTo(OwnerDestination.MESSAGES)
                                    },
                                    shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                                    modifier = Modifier.weight(1f).height(TazhadSpacing.buttonHeight),
                                ) {
                                    Icon(Icons.Rounded.MarkEmailRead, contentDescription = null, modifier = Modifier.size(18.dp))
                                    Spacer(Modifier.width(6.dp))
                                    Text("پیامک‌های فروشگاه", style = MaterialTheme.typography.labelLarge)
                                }
                            }
                        }

                        StoreDetailTab.ORDERS -> {
                            if (bundle.orders.isEmpty()) {
                                EmptyState("سفارشی موجود نیست", "هنوز سفارشی برای این فروشگاه ثبت نشده است.")
                            } else {
                                Surface(
                                    shape = RoundedCornerShape(TazhadSpacing.cardRadius),
                                    color = MaterialTheme.colorScheme.surface,
                                    border = BorderStroke(TazhadSpacing.borderWidth, MaterialTheme.colorScheme.outlineVariant),
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Column {
                                        bundle.orders.forEachIndexed { idx, order ->
                                            val (stLabel, stTone) = mapOrderStatusFa(order.status)
                                            TransactionRow(
                                                storeName = order.storeName,
                                                orderRef = order.orderRef,
                                                amountText = PersianFormatters.formatMoney(order.totalAmountRial, state.currencyMode),
                                                timeText = PersianFormatters.formatRelativeFa(order.paidAtIso ?: order.createdAtIso),
                                                statusLabel = stLabel,
                                                tone = stTone,
                                                showDivider = idx < bundle.orders.lastIndex || order.status == "paid_review",
                                            )
                                            if (order.status == "paid_review" && OwnerAccessPolicy.isAllowed(state.activeRole, OwnerSensitiveAction.CONFIRM_ORDER_MATCH)) {
                                                Row(
                                                    modifier = Modifier
                                                        .fillMaxWidth()
                                                        .padding(horizontal = TazhadSpacing.cardPadding, vertical = 10.dp),
                                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                                ) {
                                                    Button(
                                                        onClick = { viewModel.confirmOrderReview(order.id) },
                                                        shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                                                        modifier = Modifier.weight(1f).height(TazhadSpacing.buttonHeight),
                                                    ) {
                                                        Text("تأیید واریز", style = MaterialTheme.typography.labelLarge)
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        StoreDetailTab.SETTLEMENT -> {
                            val row = bundle.settlementRow
                            if (row == null) {
                                EmptyState("اطلاعات تسویه موجود نیست", "گزارش تسویه‌ای برای این فروشگاه یافت نشد.")
                            } else {
                                GroupedSettingsCard("گزارش مالی و کارمزد") {
                                    Column(modifier = Modifier.padding(TazhadSpacing.cardPadding)) {
                                        TazhadKeyValueRow("فروش ناخالص", PersianFormatters.formatMoney(row.grossRial, state.currencyMode))
                                        TazhadKeyValueRow("کارمزد پلن (${PersianFormatters.toPersianDigits(row.feePercent)}٪)", PersianFormatters.formatMoney(row.feeRial, state.currencyMode))
                                        TazhadKeyValueRow("خالص قابل تسویه", PersianFormatters.formatMoney(row.netRial, state.currencyMode))
                                        TazhadKeyValueRow("در انتظار بررسی", PersianFormatters.formatMoney(row.pendingReviewRial, state.currencyMode), showDivider = false)
                                    }
                                }
                            }
                        }

                        StoreDetailTab.DEVICES -> {
                            if (bundle.devices.isEmpty()) {
                                EmptyState(
                                    title = "دستگاه رله متصل نیست",
                                    description = "برای اتصال گوشی به این فروشگاه به بخش دستگاه‌ها بروید.",
                                    actionLabel = "مدیریت دستگاه‌ها",
                                    onAction = { viewModel.navigateTo(OwnerDestination.DEVICES) },
                                )
                            } else {
                                bundle.devices.forEach { d ->
                                    val reason = deviceIssueReason(d)
                                    DeviceRow(
                                        deviceName = d.label,
                                        assignedStore = d.storeName,
                                        statusLabel = deviceStatusLabel(d.healthStatus),
                                        statusTone = deviceStatusTone(d.healthStatus),
                                        lastHeartbeatText = PersianFormatters.formatRelativeFa(d.lastHeartbeatIso),
                                        smsPermissionOk = d.notifAccess,
                                        relayRole = d.relayRoleLabel,
                                        processedMessagesCount = d.processedMessagesCount,
                                        offlineOrBlockedReason = reason,
                                        onClick = { viewModel.navigateTo(OwnerDestination.DEVICES) },
                                        onMoreClick = { viewModel.navigateTo(OwnerDestination.DEVICES) },
                                    )
                                }
                            }
                        }

                        StoreDetailTab.WEBHOOKS -> {
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                if (OwnerAccessPolicy.isAllowed(state.activeRole, OwnerSensitiveAction.CREATE_OR_MODIFY_STORE)) {
                                    Button(
                                        onClick = { webhookConfigTarget = store },
                                        shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                                        colors = ButtonDefaults.buttonColors(
                                            containerColor = TazhadTheme.colors.actionBlue,
                                            contentColor = Color.White,
                                        ),
                                        modifier = Modifier.weight(1f).height(TazhadSpacing.buttonHeight),
                                    ) {
                                        Icon(Icons.Rounded.Webhook, contentDescription = null, modifier = Modifier.size(18.dp))
                                        Spacer(Modifier.width(6.dp))
                                        Text("تنظیم وب‌هوک", style = MaterialTheme.typography.labelLarge)
                                    }
                                }
                                if (OwnerAccessPolicy.isAllowed(state.activeRole, OwnerSensitiveAction.ROTATE_WEBHOOK_SECRET)) {
                                    OutlinedButton(
                                        onClick = { pendingReauthRotate = store.id },
                                        shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                                        modifier = Modifier.weight(1f).height(TazhadSpacing.buttonHeight),
                                    ) {
                                        Icon(Icons.Rounded.Key, contentDescription = null, modifier = Modifier.size(18.dp))
                                        Spacer(Modifier.width(6.dp))
                                        Text("بازتولید کلید", style = MaterialTheme.typography.labelLarge)
                                    }
                                }
                            }
                            if (bundle.webhookEndpoints.isEmpty()) {
                                EmptyState("وب‌هوکی تنظیم نشده است", "فروشگاه هنوز نشانی وب‌هوک ثبت نکرده است.")
                            } else {
                                bundle.webhookEndpoints.forEach { ep ->
                                    TazhadSectionCard {
                                        TazhadKeyValueRow("نشانی", ep.url, ltrValue = true)
                                        TazhadKeyValueRow("رویدادها", ep.events.joinToString(", "), ltrValue = true, showDivider = false)
                                    }
                                }
                            }
                            bundle.webhookDeliveries.forEach { del ->
                                TazhadSectionCard {
                                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text(del.event, style = MaterialTheme.typography.titleSmall)
                                        StatusBadge(text = del.status, tone = if (del.status == "sent") TazhadTone.Success else TazhadTone.Danger)
                                    }
                                    TazhadKeyValueRow("تلاش‌ها و پاسخ", "${PersianFormatters.toPersianDigits(del.attempts)} · HTTP ${del.responseCode ?: "—"}", showDivider = false)
                                }
                            }
                        }

                        StoreDetailTab.ACCESS_SETTINGS -> {
                            GroupedSettingsCard("کاربران مجاز فروشگاه") {
                                Column(modifier = Modifier.padding(TazhadSpacing.cardPadding)) {
                                    bundle.users.forEachIndexed { idx, u ->
                                        TazhadKeyValueRow(
                                            label = u.role.labelFa,
                                            value = "${u.email} (${if (u.totpEnabled) "TOTP فعال" else "بدون TOTP"})",
                                            ltrValue = true,
                                            showDivider = idx < bundle.users.lastIndex,
                                        )
                                    }
                                }
                            }

                            TazhadSectionCard {
                                Text("کنترل وضعیت فروشگاه", style = MaterialTheme.typography.titleMedium)
                                Text(
                                    text = "برای حفظ اسناد مالی، حذف دائمی از موبایل غیرفعال است؛ فقط تعلیق یا حذف نرم مجاز است.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = TazhadTheme.colors.mutedText,
                                )
                                val canModify = OwnerAccessPolicy.isAllowed(state.activeRole, OwnerSensitiveAction.CREATE_OR_MODIFY_STORE)
                                val canSoftDelete = OwnerAccessPolicy.isAllowed(state.activeRole, OwnerSensitiveAction.SOFT_DELETE_STORE)
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    if (canModify) {
                                        OutlinedButton(
                                            onClick = {
                                                val nextActive = store.status != "active"
                                                pendingConfirm = Triple(
                                                    if (nextActive) "فعال‌سازی فروشگاه" else "تعلیق فروشگاه",
                                                    "آیا از تغییر وضعیت «${store.name}» اطمینان دارید؟",
                                                    { viewModel.setStoreActive(store.id, nextActive) },
                                                )
                                            },
                                            shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                                            modifier = Modifier.weight(1f).height(TazhadSpacing.buttonHeight),
                                        ) {
                                            Icon(
                                                imageVector = if (store.status == "active") Icons.Rounded.PauseCircle else Icons.Rounded.PlayCircle,
                                                contentDescription = null,
                                                modifier = Modifier.size(18.dp),
                                            )
                                            Spacer(Modifier.width(4.dp))
                                            Text(if (store.status == "active") "تعلیق" else "فعال‌سازی", style = MaterialTheme.typography.labelLarge)
                                        }
                                    }
                                    if (canSoftDelete) {
                                        Button(
                                            onClick = { pendingSoftDeleteStore = store.id },
                                            colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error, contentColor = Color.White),
                                            shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                                            modifier = Modifier.weight(1f).height(TazhadSpacing.buttonHeight),
                                        ) {
                                            Icon(Icons.Rounded.DeleteOutline, contentDescription = null, modifier = Modifier.size(18.dp))
                                            Spacer(Modifier.width(4.dp))
                                            Text("حذف نرم", style = MaterialTheme.typography.labelLarge)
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

    val c = pendingConfirm
    if (c != null) {
        ConfirmationDialog(
            title = c.first,
            description = c.second,
            confirmLabel = "تأیید",
            onConfirm = {
                val fn = c.third
                pendingConfirm = null
                fn()
            },
            onDismiss = { pendingConfirm = null },
        )
    }

    if (pendingSoftDeleteStore != null) {
        val targetId = pendingSoftDeleteStore.orEmpty()
        ConfirmationDialog(
            title = "حذف نرم فروشگاه",
            description = "فروشگاه غیرفعال می‌شود اما تمام سوابق سفارش، پیامک و تسویه حفظ می‌مانند.",
            confirmLabel = "اجرای حذف نرم",
            destructive = true,
            requireExplicitPhrase = "حذف نرم",
            onConfirm = {
                pendingSoftDeleteStore = null
                viewModel.softDeleteStore(targetId)
            },
            onDismiss = { pendingSoftDeleteStore = null },
        )
    }

    if (pendingReauthRotate != null) {
        val targetId = pendingReauthRotate.orEmpty()
        TazhadReauthDialog(
            actionTitle = "بازتولید کلید امضای وب‌هوک",
            hasPin = state.hasPinLock,
            onAuthenticated = {
                pendingReauthRotate = null
                viewModel.rotateWebhookSecret(targetId)
            },
            onDismiss = { pendingReauthRotate = null },
            verifyPin = { viewModel.verifyPinForReauth(it) },
            onRequestBiometric = if (state.biometricEnabled && OwnerBiometricHelper.isDeviceBiometricCapable(context)) {
                { granted ->
                    OwnerBiometricHelper.authenticate(
                        context = context,
                        title = "تأیید بازتولید کلید وب‌هوک",
                        subtitle = "عملیات حساس امنیتی",
                        onSuccess = granted,
                        onFallbackOrError = {},
                    )
                }
            } else {
                null
            },
        )
    }

    if (state.oneTimeSecretValue != null) {
        SecureScreenEffect(enabled = true)
    }

    val editing = editStoreTarget
    if (editing != null) {
        EditStoreSheet(
            store = editing,
            busy = state.actionBusy,
            onDismiss = { editStoreTarget = null },
            onSave = { name, webhookUrl, active ->
                viewModel.updateStore(editing.id, name, webhookUrl, active)
                editStoreTarget = null
            },
        )
    }

    val whStore = webhookConfigTarget
    if (whStore != null) {
        ConfigureWebhookSheet(
            store = whStore,
            busy = state.actionBusy,
            onDismiss = { webhookConfigTarget = null },
            onSave = { url, rotate ->
                viewModel.configureWebhook(whStore.id, url, rotate)
                webhookConfigTarget = null
            },
        )
    }
}

@Composable
private fun CreateStoreSheet(
    busy: Boolean,
    onDismiss: () -> Unit,
    onCreate: (name: String, slug: String, webhookUrl: String?) -> Unit,
) {
    var name by remember { mutableStateOf("") }
    var slug by remember { mutableStateOf("") }
    var webhookUrl by remember { mutableStateOf("") }
    var showErrors by remember { mutableStateOf(false) }

    val slugNormalized = slug.trim().lowercase()
    val nameValid = name.trim().length >= 2
    val slugValid = slugNormalized.matches(Regex("^[a-z0-9-]{2,64}$"))
    val webhookTrimmed = webhookUrl.trim()
    val webhookValid = webhookTrimmed.isEmpty() || webhookTrimmed.startsWith("https://") || webhookTrimmed.startsWith("http://")
    val formValid = nameValid && slugValid && webhookValid

    val summaryError = when {
        showErrors && !nameValid -> "نام فروشگاه باید حداقل ۲ کاراکتر باشد."
        showErrors && !slugValid -> "اسلاگ باید با حروف کوچک انگلیسی، عدد یا خط تیره وارد شود."
        !webhookValid -> "نشانی وب‌هوک باید با https:// یا http:// شروع شود."
        else -> null
    }

    TazhadBottomSheet(
        title = "افزودن فروشگاه جدید",
        subtitle = "تعریف پذیرنده جدید و پیکربندی نشانی وب‌هوک اختیاری",
        onDismiss = onDismiss,
        errorSummary = summaryError,
        primaryLabel = "ثبت فروشگاه",
        primaryEnabled = formValid,
        primaryLoading = busy,
        disabledReason = if (!formValid) "برای فعال‌شدن دکمه ثبت، نام فروشگاه و اسلاگ انگلیسی معتبر را تکمیل کنید." else null,
        onPrimaryClick = {
            if (formValid) {
                onCreate(name.trim(), slugNormalized, webhookTrimmed.ifBlank { null })
            } else {
                showErrors = true
            }
        },
        secondaryLabel = "انصراف",
        onSecondaryClick = onDismiss,
    ) {
        TazhadTextField(
            value = name,
            onValueChange = { name = it },
            label = "نام فروشگاه",
            placeholder = "مثلاً فروشگاه نمونه آوا",
            errorText = if (showErrors && !nameValid) "حداقل ۲ کاراکتر وارد کنید" else null,
        )
        TazhadTextField(
            value = slug,
            onValueChange = { slug = it.lowercase() },
            label = "اسلاگ یکتا (انگلیسی)",
            placeholder = "ava-store",
            helperText = "حروف کوچک انگلیسی، عدد و خط تیره (بدون فاصله)",
            errorText = if ((slug.isNotEmpty() || showErrors) && !slugValid) "فرمت اسلاگ معتبر نیست" else null,
            ltrInput = true,
        )
        TazhadTextField(
            value = webhookUrl,
            onValueChange = { webhookUrl = it },
            label = "نشانی وب‌هوک (اختیاری)",
            placeholder = "https://shop.example/webhooks",
            errorText = if (!webhookValid) "نشانی باید با https:// یا http:// آغاز شود" else null,
            ltrInput = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
        )
    }
}

@Composable
private fun EditStoreSheet(
    store: StoreSummaryItem,
    busy: Boolean,
    onDismiss: () -> Unit,
    onSave: (name: String, webhookUrl: String?, active: Boolean) -> Unit,
) {
    var name by remember(store.id) { mutableStateOf(store.name) }
    var webhookUrl by remember(store.id) { mutableStateOf(store.webhookUrl.orEmpty()) }
    var active by remember(store.id) { mutableStateOf(store.status == "active") }

    val nameValid = name.trim().length >= 2
    val hookTrimmed = webhookUrl.trim()
    val hookValid = hookTrimmed.isEmpty() || hookTrimmed.startsWith("https://") || hookTrimmed.startsWith("http://")
    val canSave = nameValid && hookValid

    val statusOptions = listOf(
        DropdownOption(true, "فعال", "دریافت سفارش و پرداخت برقرار است"),
        DropdownOption(false, "تعلیق‌شده", "پذیرش سفارش جدید موقتاً متوقف می‌شود"),
    )

    TazhadBottomSheet(
        title = "ویرایش مشخصات فروشگاه",
        subtitle = "شناسه یکتا: ${PersianFormatters.ltrIsolate(store.slug)}",
        onDismiss = onDismiss,
        errorSummary = when {
            !nameValid -> "نام فروشگاه نمی‌تواند کمتر از ۲ کاراکتر باشد."
            !hookValid -> "نشانی وب‌هوک باید با https:// یا http:// شروع شود."
            else -> null
        },
        primaryLabel = "ذخیره تغییرات",
        primaryEnabled = canSave,
        primaryLoading = busy,
        disabledReason = if (!canSave) "لطفاً خطاهای مشخص‌شده در فرم را برطرف کنید." else null,
        onPrimaryClick = { onSave(name.trim(), hookTrimmed.ifBlank { null }, active) },
    ) {
        TazhadTextField(
            value = store.slug,
            onValueChange = {},
            label = "اسلاگ فروشگاه",
            helperText = "اسلاگ یکتا پس از ایجاد قابل تغییر نیست",
            enabled = false,
            ltrInput = true,
        )
        TazhadTextField(
            value = name,
            onValueChange = { name = it },
            label = "نام نمایشی فروشگاه",
            errorText = if (!nameValid) "نام فروشگاه الزامی است" else null,
        )
        TazhadDropdownField(
            label = "وضعیت فروشگاه",
            selectedLabel = if (active) "فعال" else "تعلیق‌شده",
            options = statusOptions,
            onSelect = { active = it.value },
        )
        TazhadTextField(
            value = webhookUrl,
            onValueChange = { webhookUrl = it },
            label = "نشانی وب‌هوک رویدادها",
            placeholder = "https://shop.example/webhooks",
            errorText = if (!hookValid) "نشانی وب‌هوک معتبر وارد کنید" else null,
            ltrInput = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
        )
    }
}

@Composable
internal fun ConfigureWebhookSheet(
    store: StoreSummaryItem,
    busy: Boolean,
    onDismiss: () -> Unit,
    onSave: (url: String, rotateSecret: Boolean) -> Unit,
) {
    var url by remember(store.id) { mutableStateOf(store.webhookUrl.orEmpty()) }
    var rotateSecret by remember(store.id) { mutableStateOf(false) }

    val cleanUrl = url.trim()
    val urlValid = cleanUrl.startsWith("https://") || cleanUrl.startsWith("http://")

    TazhadBottomSheet(
        title = "پیکربندی وب‌هوک فروشگاه",
        subtitle = store.name,
        onDismiss = onDismiss,
        errorSummary = if (cleanUrl.isNotEmpty() && !urlValid) "نشانی وب‌هوک باید با https:// شروع شود." else null,
        primaryLabel = "ذخیره تنظیمات وب‌هوک",
        primaryEnabled = urlValid,
        primaryLoading = busy,
        disabledReason = if (!urlValid) "نشانی مقصد معتبر (https://...) را برای ذخیره وارد کنید." else null,
        onPrimaryClick = { onSave(cleanUrl, rotateSecret) },
    ) {
        TazhadTextField(
            value = url,
            onValueChange = { url = it },
            label = "نشانی دریافت رویداد (Webhook URL)",
            placeholder = "https://api.store.ir/webhooks/tazhadpay",
            helperText = "رویدادهای پرداخت و انقضای لینک به این نشانی با امضای HMAC ارسال می‌شوند",
            errorText = if (cleanUrl.isNotEmpty() && !urlValid) "فرمت نشانی نامعتبر است" else null,
            ltrInput = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
        )
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Checkbox(
                checked = rotateSecret,
                onCheckedChange = { rotateSecret = it },
            )
            Column(modifier = Modifier.weight(1f)) {
                Text("بازتولید کلید امضای HMAC هم‌زمان با ذخیره", style = MaterialTheme.typography.bodyMedium)
                Text(
                    text = "کلید جدید فقط یک بار نمایش داده می‌شود و کلید قبلی منقضی خواهد شد.",
                    style = MaterialTheme.typography.bodySmall,
                    color = TazhadTheme.colors.mutedText,
                )
            }
        }
    }
}
