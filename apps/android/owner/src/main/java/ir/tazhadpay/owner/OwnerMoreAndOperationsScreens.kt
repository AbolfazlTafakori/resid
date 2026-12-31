package ir.tazhadpay.owner

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.widget.Toast
import androidx.compose.foundation.BorderStroke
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AccountBalance
import androidx.compose.material.icons.rounded.AccountBalanceWallet
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Analytics
import androidx.compose.material.icons.rounded.Build
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.CreditCard
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.FilterList
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.Payments
import androidx.compose.material.icons.rounded.PhoneAndroid
import androidx.compose.material.icons.rounded.QrCode2
import androidx.compose.material.icons.rounded.Security
import androidx.compose.material.icons.rounded.Storefront
import androidx.compose.material.icons.rounded.VerifiedUser
import androidx.compose.material.icons.rounded.Wallet
import androidx.compose.material.icons.rounded.Webhook
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import ir.tazhadpay.core.domain.BankAccountItem
import ir.tazhadpay.core.domain.DeviceItemModel
import ir.tazhadpay.core.domain.LoadableState
import ir.tazhadpay.core.domain.StoreSummaryItem
import ir.tazhadpay.core.domain.WalletNetworkItem
import ir.tazhadpay.core.format.PersianFormatters
import ir.tazhadpay.core.theme.TazhadSpacing
import ir.tazhadpay.core.theme.TazhadTheme
import ir.tazhadpay.core.ui.AdaptiveMetricPair
import ir.tazhadpay.core.ui.AlertRow
import ir.tazhadpay.core.ui.ConfirmationDialog
import ir.tazhadpay.core.ui.DeviceRow
import ir.tazhadpay.core.ui.DropdownOption
import ir.tazhadpay.core.ui.EmptyState
import ir.tazhadpay.core.ui.FilterChipGroup
import ir.tazhadpay.core.ui.FilterChipSpec
import ir.tazhadpay.core.ui.GroupedMenuRow
import ir.tazhadpay.core.ui.GroupedSettingsCard
import ir.tazhadpay.core.ui.MetricCard
import ir.tazhadpay.core.ui.PeriodPreset
import ir.tazhadpay.core.ui.SearchField
import ir.tazhadpay.core.ui.StatusBadge
import ir.tazhadpay.core.ui.TazhadBottomSheet
import ir.tazhadpay.core.ui.TazhadCompactLineChart
import ir.tazhadpay.core.ui.TazhadCurrencySelector
import ir.tazhadpay.core.ui.TazhadDateField
import ir.tazhadpay.core.ui.TazhadDropdownField
import ir.tazhadpay.core.ui.TazhadFilterChip
import ir.tazhadpay.core.ui.TazhadFilterSheet
import ir.tazhadpay.core.ui.TazhadJalaliDateRangePicker
import ir.tazhadpay.core.ui.TazhadKeyValueRow
import ir.tazhadpay.core.ui.TazhadMaskedValueRow
import ir.tazhadpay.core.ui.TazhadPartialDataNotice
import ir.tazhadpay.core.ui.TazhadPermissionDeniedState
import ir.tazhadpay.core.ui.TazhadSectionCard
import ir.tazhadpay.core.ui.TazhadTextField
import ir.tazhadpay.core.ui.TazhadTone
import ir.tazhadpay.core.ui.TransactionRow

@Composable
fun OwnerMoreHubScreen(
    state: OwnerUiState,
    onSelect: (OwnerDestination) -> Unit,
) {
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(
            horizontal = TazhadSpacing.screenHorizontal,
            vertical = TazhadSpacing.md,
        ),
        verticalArrangement = Arrangement.spacedBy(TazhadSpacing.mainSectionSpacing),
    ) {
        item {
            GroupedSettingsCard(title = "مالی، کارت‌ها و کیف پول") {
                GroupedMenuRow(
                    title = "حساب‌های بانکی و کارت‌ها",
                    description = "افزودن، ویرایش، غیرفعال‌سازی و تخصیص کارت به فروشگاه‌ها",
                    icon = Icons.Rounded.AccountBalance,
                    onClick = { onSelect(OwnerDestination.BANK_ACCOUNTS) },
                )
                GroupedMenuRow(
                    title = "کیف پول‌ها",
                    description = "شبکه‌های رمزارزی، آدرس‌های واریز و تنظیمات تایید شبکه",
                    icon = Icons.Rounded.Wallet,
                    onClick = { onSelect(OwnerDestination.WALLETS) },
                )
                GroupedMenuRow(
                    title = "تسویه‌ها",
                    description = "موجودی قابل تسویه، کارمزد پلن‌ها و وضعیت فروشگاه‌ها",
                    icon = Icons.Rounded.AccountBalanceWallet,
                    onClick = { onSelect(OwnerDestination.SETTLEMENT) },
                )
                GroupedMenuRow(
                    title = "گزارش حسابداری",
                    description = "فروش ناخالص، خالص، تفکیک روزانه و خروجی CSV",
                    icon = Icons.Rounded.Analytics,
                    onClick = { onSelect(OwnerDestination.ACCOUNTING) },
                    showDivider = false,
                )
            }
        }

        item {
            GroupedSettingsCard(title = "زیرساخت، نظارت و امنیت") {
                GroupedMenuRow(
                    title = "وب‌هوک‌ها",
                    description = "وضعیت ارسال رویدادها، خطاها و تنظیم نشانی‌های اتصال",
                    icon = Icons.Rounded.Webhook,
                    onClick = { onSelect(OwnerDestination.WEBHOOKS) },
                )
                GroupedMenuRow(
                    title = OwnerDestination.AUDIT_LOG.labelFa,
                    description = "تاریخچه ممیزی تغییرات حساس، ورودها و اقدامات اپراتورها",
                    icon = Icons.Rounded.VerifiedUser,
                    onClick = { onSelect(OwnerDestination.AUDIT_LOG) },
                )
                GroupedMenuRow(
                    title = "تنظیمات امنیتی",
                    description = "بیومتریک، پین محلی، رمز عبور، تایم‌اوت نشست و ظاهر",
                    icon = Icons.Rounded.Security,
                    badgeText = if (state.hasPinLock || state.biometricEnabled) "قفل فعال" else null,
                    badgeTone = TazhadTone.Success,
                    onClick = { onSelect(OwnerDestination.SECURITY_SETTINGS) },
                    showDivider = false,
                )
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun OwnerBankAccountsScreen(
    state: OwnerUiState,
    viewModel: OwnerViewModel,
) {
    var showCreateSheet by remember { mutableStateOf(false) }
    var showFilterSheet by remember { mutableStateOf(false) }
    var editingCard by remember { mutableStateOf<BankAccountItem?>(null) }
    var sharingTargetCard by remember { mutableStateOf<BankAccountItem?>(null) }
    var toggleCardTarget by remember { mutableStateOf<BankAccountItem?>(null) }
    var softDeleteTarget by remember { mutableStateOf<BankAccountItem?>(null) }
    var cardMenuId by remember { mutableStateOf<String?>(null) }

    var searchQuery by remember { mutableStateOf("") }
    var bankFilter by remember { mutableStateOf("all") }
    var storeFilter by remember { mutableStateOf("all") }
    var statusFilter by remember { mutableStateOf("all") }
    var cardTypeFilter by remember { mutableStateOf("all") }

    val stores = (state.storesState as? LoadableState.Ready)?.data.orEmpty()
    val canManage = OwnerAccessPolicy.isAllowed(state.activeRole, OwnerSensitiveAction.MANAGE_BANK_ACCOUNT)
    val hasActiveFilter = bankFilter != "all" || storeFilter != "all" || statusFilter != "all" || cardTypeFilter != "all"

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(
            horizontal = TazhadSpacing.screenHorizontal,
            vertical = TazhadSpacing.md,
        ),
        verticalArrangement = Arrangement.spacedBy(TazhadSpacing.smallSectionSpacing),
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("حساب‌های بانکی و کارت‌ها", style = MaterialTheme.typography.titleLarge)
                        Text(
                            text = "مدیریت مالکیت، اشتراک بین فروشگاه‌ها و وضعیت فعال‌بودن",
                            style = MaterialTheme.typography.bodySmall,
                            color = TazhadTheme.colors.mutedText,
                        )
                    }
                    if (canManage) {
                        Button(
                            onClick = { showCreateSheet = true },
                            shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = TazhadTheme.colors.actionBlue,
                                contentColor = Color.White,
                            ),
                            modifier = Modifier.height(TazhadSpacing.buttonHeight),
                        ) {
                            Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("افزودن کارت", style = MaterialTheme.typography.labelLarge)
                        }
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    SearchField(
                        value = searchQuery,
                        onValueChange = { searchQuery = it },
                        placeholder = "جستجو با بانک، صاحب حساب یا شماره کارت…",
                        modifier = Modifier.weight(1f),
                    )
                    Surface(
                        shape = RoundedCornerShape(TazhadSpacing.inputRadius),
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(
                            TazhadSpacing.borderWidth,
                            if (hasActiveFilter) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
                        ),
                        modifier = Modifier.size(TazhadSpacing.inputHeight),
                    ) {
                        IconButton(onClick = { showFilterSheet = true }) {
                            Icon(
                                imageVector = Icons.Rounded.FilterList,
                                contentDescription = "فیلتر کارت‌های بانکی",
                                tint = if (hasActiveFilter) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }

                FilterChipGroup(
                    chips = listOf(
                        FilterChipSpec("all", "همه"),
                        FilterChipSpec("active", "فعال"),
                        FilterChipSpec("inactive", "غیرفعال"),
                        FilterChipSpec("platform_shared", "متعلق به تژاد پی"),
                        FilterChipSpec("merchant_dedicated", "متعلق به پذیرنده"),
                    ),
                    selectedId = when {
                        cardTypeFilter != "all" -> cardTypeFilter
                        statusFilter != "all" -> statusFilter
                        else -> "all"
                    },
                    onSelect = { id ->
                        when (id) {
                            "active", "inactive" -> {
                                statusFilter = id
                                cardTypeFilter = "all"
                            }
                            "platform_shared", "merchant_dedicated" -> {
                                cardTypeFilter = id
                                statusFilter = "all"
                            }
                            else -> {
                                statusFilter = "all"
                                cardTypeFilter = "all"
                            }
                        }
                    },
                )
            }
        }

        item {
            OwnerLoadableContainer(
                state = state.bankAccountsState,
                onRetry = viewModel::loadBankAccounts,
                onReLogin = { viewModel.signOut(false) },
                skeletonCount = 3,
                isPreviewEmptyOverride = state.isPreviewEmptyActive(),
                emptyTitle = "کارت یا حسابی ثبت نشده است",
                emptyDescription = "ابتدا یک حساب یا کارت بانکی جدید برای فروشگاه مالک ثبت کنید.",
                emptyIcon = Icons.Rounded.CreditCard,
                onResetEmptyState = { viewModel.setPreviewStateOverride(PreviewStateOverride.NONE) },
            ) { allCards ->
                val filteredCards = allCards.filter { c ->
                    val q = searchQuery.trim()
                    val matchSearch = q.isEmpty() ||
                        c.bankNameFa.contains(q, ignoreCase = true) ||
                        c.ownerName.contains(q, ignoreCase = true) ||
                        c.maskedCard.contains(q, ignoreCase = true) ||
                        c.owningMerchantName.contains(q, ignoreCase = true)
                    val matchBank = bankFilter == "all" || c.bankCode == bankFilter
                    val matchStore = storeFilter == "all" ||
                        c.owningMerchantId == storeFilter ||
                        c.sharedWithStores.any { it.first == storeFilter }
                    val matchStatus = when (statusFilter) {
                        "active" -> c.active
                        "inactive" -> !c.active
                        else -> true
                    }
                    val matchType = cardTypeFilter == "all" || c.cardTypeCode == cardTypeFilter
                    matchSearch && matchBank && matchStore && matchStatus && matchType
                }

                if (filteredCards.isEmpty()) {
                    EmptyState(
                        title = "کارتی با این مشخصات یافت نشد",
                        description = "عبارت جستجو یا فیلترهای بانک، فروشگاه، وضعیت و نوع کارت را بازبینی کنید.",
                        icon = Icons.Rounded.CreditCard,
                        actionLabel = "نمایش همه کارت‌ها",
                        onAction = {
                            searchQuery = ""
                            bankFilter = "all"
                            storeFilter = "all"
                            statusFilter = "all"
                            cardTypeFilter = "all"
                        },
                    )
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(TazhadSpacing.smallSectionSpacing)) {
                        filteredCards.forEach { card ->
                            TazhadSectionCard {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                        Text(card.bankNameFa, style = MaterialTheme.typography.titleMedium)
                                        Text(
                                            text = "${card.ownerName} · مالک: ${card.owningMerchantName}",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = TazhadTheme.colors.mutedText,
                                            maxLines = 2,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                    }
                                    Spacer(Modifier.width(8.dp))
                                    StatusBadge(
                                        text = if (card.active) "فعال" else "غیرفعال",
                                        tone = if (card.active) TazhadTone.Success else TazhadTone.Neutral,
                                    )
                                }

                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    StatusBadge(
                                        text = card.cardTypeLabelFa,
                                        tone = if (card.cardTypeCode == "platform_shared") TazhadTone.Primary else TazhadTone.Neutral,
                                        showDot = false,
                                    )
                                    StatusBadge(text = card.owningMerchantName, tone = TazhadTone.Primary, showDot = false)
                                    card.sharedWithStores.forEach { (_, name) ->
                                        StatusBadge(text = "اشتراکی: $name", tone = TazhadTone.Success, showDot = false)
                                    }
                                }

                                TazhadMaskedValueRow(label = "شماره کارت", maskedValue = card.maskedCard, fullValue = null)
                                TazhadMaskedValueRow(label = "شماره شبا", maskedValue = card.maskedSheba, fullValue = null)

                                if (!card.latestMessageSummary.isNullOrBlank()) {
                                    Text(
                                        text = card.latestMessageSummary.orEmpty(),
                                        style = MaterialTheme.typography.bodySmall,
                                        color = TazhadTheme.colors.mutedText,
                                    )
                                }

                                if (canManage) {
                                    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        OutlinedButton(
                                            onClick = { sharingTargetCard = card },
                                            shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                                            modifier = Modifier.weight(1.25f).height(TazhadSpacing.buttonHeight),
                                        ) {
                                            Text("تخصیص فروشگاه", style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        }
                                        OutlinedButton(
                                            onClick = { editingCard = card },
                                            shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                                            modifier = Modifier.weight(0.85f).height(TazhadSpacing.buttonHeight),
                                        ) {
                                            Icon(Icons.Rounded.Edit, contentDescription = null, modifier = Modifier.size(16.dp))
                                            Spacer(Modifier.width(4.dp))
                                            Text("ویرایش", style = MaterialTheme.typography.labelLarge)
                                        }
                                        Box {
                                            Surface(
                                                shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                                                border = BorderStroke(TazhadSpacing.borderWidth, MaterialTheme.colorScheme.outlineVariant),
                                                color = MaterialTheme.colorScheme.surface,
                                                modifier = Modifier.size(TazhadSpacing.buttonHeight),
                                            ) {
                                                IconButton(onClick = { cardMenuId = card.id }) {
                                                    Icon(Icons.Rounded.MoreVert, contentDescription = "سایر عملیات کارت")
                                                }
                                            }
                                            DropdownMenu(
                                                expanded = cardMenuId == card.id,
                                                onDismissRequest = { cardMenuId = null },
                                            ) {
                                                DropdownMenuItem(
                                                    text = { Text(if (card.active) "غیرفعال‌سازی کارت" else "فعال‌سازی مجدد") },
                                                    onClick = {
                                                        cardMenuId = null
                                                        toggleCardTarget = card
                                                    },
                                                )
                                                DropdownMenuItem(
                                                    text = { Text("حذف نرم کارت", color = TazhadTheme.colors.danger) },
                                                    onClick = {
                                                        cardMenuId = null
                                                        softDeleteTarget = card
                                                    },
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
    }

    if (showFilterSheet) {
        var draftBank by remember(bankFilter) { mutableStateOf(bankFilter) }
        var draftStore by remember(storeFilter) { mutableStateOf(storeFilter) }
        var draftStatus by remember(statusFilter) { mutableStateOf(statusFilter) }
        var draftType by remember(cardTypeFilter) { mutableStateOf(cardTypeFilter) }

        val bankOptions = buildList {
            add(DropdownOption("all", "همه بانک‌ها"))
            listOf("mellat", "melli", "saman", "blu").forEach { code ->
                add(DropdownOption(code, PersianFormatters.formatBankName(code)))
            }
        }
        val storeOptions = buildList {
            add(DropdownOption("all", "همه فروشگاه‌ها"))
            stores.forEach { add(DropdownOption(it.id, it.name, it.slug)) }
        }

        TazhadFilterSheet(
            title = "فیلتر پیشرفته کارت‌ها و حساب‌ها",
            onDismiss = { showFilterSheet = false },
            onReset = {
                draftBank = "all"
                draftStore = "all"
                draftStatus = "all"
                draftType = "all"
            },
            onApply = {
                bankFilter = draftBank
                storeFilter = draftStore
                statusFilter = draftStatus
                cardTypeFilter = draftType
                showFilterSheet = false
            },
        ) {
            TazhadDropdownField(
                label = "بانک",
                selectedLabel = bankOptions.firstOrNull { it.value == draftBank }?.label ?: "همه بانک‌ها",
                options = bankOptions,
                onSelect = { draftBank = it.value },
            )
            TazhadDropdownField(
                label = "فروشگاه مالک یا اشتراکی",
                selectedLabel = storeOptions.firstOrNull { it.value == draftStore }?.label ?: "همه فروشگاه‌ها",
                options = storeOptions,
                onSelect = { draftStore = it.value },
                leadingIcon = Icons.Rounded.Storefront,
            )
            Text("وضعیت فعال‌بودن", style = MaterialTheme.typography.labelMedium)
            FilterChipGroup(
                chips = listOf(
                    FilterChipSpec("all", "همه"),
                    FilterChipSpec("active", "فعال"),
                    FilterChipSpec("inactive", "غیرفعال"),
                ),
                selectedId = draftStatus,
                wrapped = true,
                onSelect = { draftStatus = it },
            )
            Text("نوع مالکیت / استفاده", style = MaterialTheme.typography.labelMedium)
            FilterChipGroup(
                chips = listOf(
                    FilterChipSpec("all", "همه"),
                    FilterChipSpec("platform_shared", "متعلق به تژاد پی"),
                    FilterChipSpec("merchant_dedicated", "متعلق به پذیرنده"),
                ),
                selectedId = draftType,
                wrapped = true,
                onSelect = { draftType = it },
            )
        }
    }

    if (showCreateSheet) {
        CreateBankAccountSheet(
            stores = stores,
            busy = state.actionBusy,
            onDismiss = { showCreateSheet = false },
            onCreate = { mId, bankCode, cardNum, sheba, acc, ownerName ->
                viewModel.createBankAccount(mId, bankCode, cardNum, sheba, acc, ownerName)
                showCreateSheet = false
            },
        )
    }

    val editTarget = editingCard
    if (editTarget != null) {
        EditBankAccountSheet(
            card = editTarget,
            busy = state.actionBusy,
            onDismiss = { editingCard = null },
            onSave = { ownerName, sheba, accNum ->
                viewModel.updateBankAccount(editTarget.owningMerchantId, editTarget.id, ownerName, sheba, accNum, null)
                editingCard = null
            },
        )
    }

    val shareCard = sharingTargetCard
    if (shareCard != null) {
        ShareCardStoresSheet(
            card = shareCard,
            stores = stores,
            busy = state.actionBusy,
            onDismiss = { sharingTargetCard = null },
            onSave = { selectedIds ->
                viewModel.updateCardShares(shareCard.owningMerchantId, shareCard.id, selectedIds)
                sharingTargetCard = null
            },
        )
    }

    val toggleTarget = toggleCardTarget
    if (toggleTarget != null) {
        val nextActive = !toggleTarget.active
        ConfirmationDialog(
            title = if (nextActive) "فعال‌سازی حساب بانکی" else "غیرفعال‌سازی حساب بانکی",
            description = "کارت ${PersianFormatters.ltrIsolate(toggleTarget.maskedCard)} ${if (nextActive) "دوباره برای دریافت واریز فعال" else "موقتاً غیرفعال"} می‌شود.",
            confirmLabel = if (nextActive) "فعال‌سازی" else "غیرفعال‌سازی",
            destructive = !nextActive,
            onConfirm = {
                toggleCardTarget = null
                viewModel.updateBankAccount(toggleTarget.owningMerchantId, toggleTarget.id, null, null, null, nextActive)
            },
            onDismiss = { toggleCardTarget = null },
        )
    }

    val delCard = softDeleteTarget
    if (delCard != null) {
        ConfirmationDialog(
            title = "حذف حساب بانکی",
            description = "کارت ${PersianFormatters.ltrIsolate(delCard.maskedCard)} حذف نرم می‌شود اما تمام سوابق تراکنش‌های قبلی آن حفظ خواهد شد.",
            confirmLabel = "حذف حساب",
            destructive = true,
            onConfirm = {
                softDeleteTarget = null
                viewModel.softDeleteBankAccount(delCard.owningMerchantId, delCard.id)
            },
            onDismiss = { softDeleteTarget = null },
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun OwnerWalletsScreen(
    state: OwnerUiState,
    viewModel: OwnerViewModel,
) {
    val context = LocalContext.current
    var showAddWalletSheet by remember { mutableStateOf(false) }
    var detailWallet by remember { mutableStateOf<WalletNetworkItem?>(null) }

    val stores = (state.storesState as? LoadableState.Ready)?.data.orEmpty()
    val canManage = OwnerAccessPolicy.isAllowed(state.activeRole, OwnerSensitiveAction.MANAGE_BANK_ACCOUNT)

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
                    Text("کیف پول‌ها و رمزارز", style = MaterialTheme.typography.titleLarge)
                    Text(
                        text = "مدیریت آدرس‌های واریز، تایید شبکه و فروشگاه‌های متصل",
                        style = MaterialTheme.typography.bodySmall,
                        color = TazhadTheme.colors.mutedText,
                    )
                }
                if (canManage) {
                    Button(
                        onClick = { showAddWalletSheet = true },
                        shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = TazhadTheme.colors.actionBlue,
                            contentColor = Color.White,
                        ),
                        modifier = Modifier.height(TazhadSpacing.buttonHeight),
                    ) {
                        Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("افزودن کیف پول", style = MaterialTheme.typography.labelLarge)
                    }
                }
            }
        }

        item {
            OwnerLoadableContainer(
                state = state.walletsState,
                onRetry = viewModel::loadWallets,
                onReLogin = { viewModel.signOut(false) },
                skeletonCount = 3,
                isPreviewEmptyOverride = state.isPreviewEmptyActive(),
                emptyTitle = "کیف پولی پیکربندی نشده است",
                emptyDescription = "پس از فعال‌سازی شبکه‌های رمزارزی در سرور، آدرس‌ها و موجودی در این بخش نمایش داده می‌شوند.",
                emptyIcon = Icons.Rounded.Wallet,
                onResetEmptyState = { viewModel.setPreviewStateOverride(PreviewStateOverride.NONE) },
            ) { wallets ->
                Column(verticalArrangement = Arrangement.spacedBy(TazhadSpacing.smallSectionSpacing)) {
                    if (!wallets.serverGapNote.isNullOrBlank()) {
                        TazhadPartialDataNotice(text = wallets.serverGapNote.orEmpty())
                    }
                    AdaptiveMetricPair(
                        first = { cardMod ->
                            MetricCard(
                                label = "موجودی کیف پول‌ها",
                                value = PersianFormatters.formatMoney(wallets.totalEstimatedRial, state.currencyMode),
                                caption = "ارزش تجمیعی شبکه‌ها",
                                icon = Icons.Rounded.Wallet,
                                tone = TazhadTone.Primary,
                                modifier = cardMod,
                            )
                        },
                        second = { cardMod ->
                            MetricCard(
                                label = "شبکه‌های فعال",
                                value = PersianFormatters.toPersianDigits(wallets.activeNetworksCount),
                                caption = "از ${PersianFormatters.toPersianDigits(wallets.networks.size)} شبکه",
                                icon = Icons.Rounded.CheckCircle,
                                tone = TazhadTone.Success,
                                modifier = cardMod,
                            )
                        },
                    )

                    if (wallets.networks.isEmpty()) {
                        EmptyState(
                            title = "شبکه رمزارزی متصل نیست",
                            description = "برای محیط زنده، اندپوینت کیف پول‌های رمزارزی در سرویس بک‌اند نیاز به پیکربندی دارد.",
                            icon = Icons.Rounded.Wallet,
                        )
                    } else {
                        wallets.networks.forEach { net ->
                            Surface(
                                onClick = { detailWallet = net },
                                shape = RoundedCornerShape(TazhadSpacing.cardRadius),
                                color = MaterialTheme.colorScheme.surface,
                                border = BorderStroke(TazhadSpacing.borderWidth, MaterialTheme.colorScheme.outlineVariant),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Column(
                                    modifier = Modifier.padding(TazhadSpacing.cardPadding),
                                    verticalArrangement = Arrangement.spacedBy(10.dp),
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                            Text("${net.networkName} (${net.assetSymbol})", style = MaterialTheme.typography.titleMedium)
                                            Text(
                                                text = net.assignedStoreName ?: "عمومی پلتفرم",
                                                style = MaterialTheme.typography.bodySmall,
                                                color = TazhadTheme.colors.mutedText,
                                            )
                                        }
                                        if (canManage) {
                                            Switch(
                                                checked = net.active,
                                                onCheckedChange = { viewModel.toggleWallet(net.id, it) },
                                            )
                                        }
                                    }

                                    FlowRow(
                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                        verticalArrangement = Arrangement.spacedBy(6.dp),
                                    ) {
                                        StatusBadge(
                                            text = if (net.active) "فعال" else "غیرفعال",
                                            tone = if (net.active) TazhadTone.Success else TazhadTone.Neutral,
                                        )
                                        StatusBadge(
                                            text = net.verificationStateFa,
                                            tone = if (net.verificationStateFa == "تأییدشده") TazhadTone.Primary else TazhadTone.Warning,
                                        )
                                    }

                                    Surface(
                                        shape = RoundedCornerShape(10.dp),
                                        color = MaterialTheme.colorScheme.surfaceContainer,
                                        modifier = Modifier.fillMaxWidth(),
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                        ) {
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(
                                                    text = "آدرس (${net.networkCode})",
                                                    style = MaterialTheme.typography.labelMedium,
                                                    color = TazhadTheme.colors.mutedText,
                                                )
                                                CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                                                    Text(
                                                        text = net.maskedAddress,
                                                        style = MaterialTheme.typography.bodyMedium.copy(fontFamily = FontFamily.Monospace),
                                                        maxLines = 1,
                                                        overflow = TextOverflow.Ellipsis,
                                                    )
                                                }
                                            }
                                            IconButton(
                                                onClick = {
                                                    val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                                                    cm.setPrimaryClip(ClipData.newPlainText("Wallet Address", net.fullAddress))
                                                    Toast.makeText(context, "آدرس کیف پول کپی شد", Toast.LENGTH_SHORT).show()
                                                },
                                                modifier = Modifier.size(TazhadSpacing.iconButtonSize),
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Rounded.ContentCopy,
                                                    contentDescription = "کپی آدرس کیف پول",
                                                    tint = MaterialTheme.colorScheme.primary,
                                                    modifier = Modifier.size(18.dp),
                                                )
                                            }
                                        }
                                    }

                                    TazhadKeyValueRow("موجودی شبکه", net.balanceLabel, ltrValue = true, monospace = true)
                                    TazhadKeyValueRow("ارزش تقریبی", PersianFormatters.formatMoney(net.estimatedValueRial, state.currencyMode))
                                    TazhadKeyValueRow(
                                        label = "تایید بلاک و توضیحات",
                                        value = "${PersianFormatters.toPersianDigits(net.confirmationsRequired)} بلاک" +
                                            if (!net.notes.isNullOrBlank()) " · ${net.notes}" else "",
                                        showDivider = false,
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showAddWalletSheet) {
        AddWalletSheet(
            stores = stores,
            busy = state.actionBusy,
            onDismiss = { showAddWalletSheet = false },
            onAdd = { asset, netName, netCode, addr, storeName, conf, notes ->
                viewModel.addWallet(asset, netName, netCode, addr, storeName, conf, notes)
                showAddWalletSheet = false
            },
        )
    }

    val selectedNet = detailWallet
    if (selectedNet != null) {
        WalletDetailSheet(
            wallet = selectedNet,
            currencyMode = state.currencyMode,
            canManage = canManage,
            onToggle = {
                viewModel.toggleWallet(selectedNet.id, !selectedNet.active)
                detailWallet = null
            },
            onDismiss = { detailWallet = null },
        )
    }
}

@Composable
fun OwnerDevicesScreen(
    state: OwnerUiState,
    viewModel: OwnerViewModel,
) {
    var showPairDialog by remember { mutableStateOf(false) }
    var filterMode by remember { mutableStateOf("all") }
    var selectedDeviceDetail by remember { mutableStateOf<DeviceItemModel?>(null) }
    var confirmToggleDevice by remember { mutableStateOf<Pair<DeviceItemModel, Boolean>?>(null) }
    var menuForDeviceId by remember { mutableStateOf<String?>(null) }

    val stores = (state.storesState as? LoadableState.Ready)?.data.orEmpty()
    val cards = (state.bankAccountsState as? LoadableState.Ready)?.data.orEmpty()
    val canPair = OwnerAccessPolicy.isAllowed(state.activeRole, OwnerSensitiveAction.GENERATE_PAIRING_CODE)
    val canOperate = OwnerAccessPolicy.isAllowed(state.activeRole, OwnerSensitiveAction.CHANGE_DEVICE_STATE)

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
                    Text("دستگاه‌های رله", style = MaterialTheme.typography.titleLarge)
                    Text("پایش سلامت پیامک و اعلان بانکی", style = MaterialTheme.typography.bodySmall, color = TazhadTheme.colors.mutedText)
                }
                if (canPair) {
                    Button(
                        onClick = { showPairDialog = true },
                        shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = TazhadTheme.colors.actionBlue,
                            contentColor = Color.White,
                        ),
                        modifier = Modifier.height(TazhadSpacing.buttonHeight),
                    ) {
                        Icon(Icons.Rounded.QrCode2, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("اتصال دستگاه", style = MaterialTheme.typography.labelLarge)
                    }
                }
            }
        }

        item {
            FilterChipGroup(
                chips = listOf(
                    FilterChipSpec("all", "همه"),
                    FilterChipSpec("online", "آنلاین"),
                    FilterChipSpec("issues", "دارای اختلال / آفلاین"),
                ),
                selectedId = filterMode,
                onSelect = { filterMode = it },
            )
        }

        item {
            OwnerLoadableContainer(
                state = state.devicesState,
                onRetry = viewModel::loadDevices,
                onReLogin = { viewModel.signOut(false) },
                skeletonCount = 3,
                isPreviewEmptyOverride = state.isPreviewEmptyActive(),
                emptyTitle = "دستگاهی متصل نشده است",
                emptyDescription = "با صدور کد اتصال، اولین گوشی اندرویدی رله را جفت کنید.",
                emptyIcon = Icons.Rounded.PhoneAndroid,
                onResetEmptyState = { viewModel.setPreviewStateOverride(PreviewStateOverride.NONE) },
            ) { devices ->
                val shown = when (filterMode) {
                    "online" -> devices.filter { it.healthStatus == "online" }
                    "issues" -> devices.filter { it.healthStatus != "online" || !it.notifAccess || it.backgroundUnrestricted == false }
                    else -> devices
                }
                if (shown.isEmpty()) {
                    EmptyState(
                        title = "دستگاهی با این فیلتر یافت نشد",
                        description = "در این دسته دستگاه فعالی وجود ندارد.",
                        icon = Icons.Rounded.PhoneAndroid,
                        actionLabel = "نمایش همه دستگاه‌ها",
                        onAction = { filterMode = "all" },
                    )
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(TazhadSpacing.smallSectionSpacing)) {
                        shown.forEach { d ->
                            Box {
                                DeviceRow(
                                    deviceName = d.label,
                                    assignedStore = d.storeName,
                                    statusLabel = deviceStatusLabel(d.healthStatus),
                                    statusTone = deviceStatusTone(d.healthStatus),
                                    lastHeartbeatText = PersianFormatters.formatRelativeFa(d.lastHeartbeatIso),
                                    smsPermissionOk = d.notifAccess,
                                    relayRole = d.relayRoleLabel,
                                    processedMessagesCount = d.processedMessagesCount,
                                    offlineOrBlockedReason = deviceIssueReason(d),
                                    onClick = { selectedDeviceDetail = d },
                                    onMoreClick = { menuForDeviceId = d.id },
                                )
                                DropdownMenu(
                                    expanded = menuForDeviceId == d.id,
                                    onDismissRequest = { menuForDeviceId = null },
                                ) {
                                    DropdownMenuItem(
                                        text = { Text("جزئیات و عیب‌یابی") },
                                        onClick = {
                                            menuForDeviceId = null
                                            selectedDeviceDetail = d
                                        },
                                    )
                                    if (canOperate) {
                                        DropdownMenuItem(
                                            text = { Text("صدور کد اتصال مجدد") },
                                            onClick = {
                                                menuForDeviceId = null
                                                viewModel.rePairDevice(d.id)
                                            },
                                        )
                                        DropdownMenuItem(
                                            text = { Text(if (d.status == "active") "غیرفعال‌سازی دستگاه" else "فعال‌سازی مجدد") },
                                            onClick = {
                                                menuForDeviceId = null
                                                confirmToggleDevice = d to (d.status != "active")
                                            },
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

    if (showPairDialog) {
        PairNewDeviceSheet(
            stores = stores,
            cards = cards,
            busy = state.actionBusy,
            onDismiss = { showPairDialog = false },
            onGenerate = { mId, cId, label, sim ->
                viewModel.generateDevicePairingCode(mId, cId, label, sim)
                showPairDialog = false
            },
        )
    }

    val detail = selectedDeviceDetail
    if (detail != null) {
        DeviceDetailBottomSheet(
            device = detail,
            canOperate = canOperate,
            onDismiss = { selectedDeviceDetail = null },
            onRePair = {
                selectedDeviceDetail = null
                viewModel.rePairDevice(detail.id)
            },
            onRequestToggle = { enable ->
                selectedDeviceDetail = null
                confirmToggleDevice = detail to enable
            },
        )
    }

    val toggle = confirmToggleDevice
    if (toggle != null) {
        val (dev, enable) = toggle
        ConfirmationDialog(
            title = if (enable) "فعال‌سازی دستگاه رله" else "غیرفعال‌سازی دستگاه رله",
            description = if (enable) "آیا «${dev.label}» مجدداً فعال شود؟" else "ارسال پیامک‌های بانکی از «${dev.label}» متوقف خواهد شد.",
            confirmLabel = if (enable) "فعال‌سازی" else "غیرفعال‌سازی",
            destructive = !enable,
            onConfirm = {
                confirmToggleDevice = null
                viewModel.toggleDevice(dev.id, enable)
            },
            onDismiss = { confirmToggleDevice = null },
        )
    }
}

@Composable
private fun DeviceDetailBottomSheet(
    device: DeviceItemModel,
    canOperate: Boolean,
    onDismiss: () -> Unit,
    onRePair: () -> Unit,
    onRequestToggle: (Boolean) -> Unit,
) {
    TazhadBottomSheet(
        title = "جزئیات و عیب‌یابی دستگاه",
        subtitle = "${device.label} · ${device.storeName}",
        onDismiss = onDismiss,
        primaryLabel = if (canOperate) "کد اتصال مجدد" else null,
        onPrimaryClick = if (canOperate) onRePair else null,
        secondaryLabel = if (canOperate) (if (device.status == "active") "غیرفعال‌سازی" else "فعال‌سازی") else "بستن",
        onSecondaryClick = {
            if (canOperate) onRequestToggle(device.status != "active") else onDismiss()
        },
    ) {
        TazhadSectionCard {
            TazhadKeyValueRow("فروشگاه متصل", device.storeName)
            TazhadKeyValueRow("نقش رله", device.relayRoleLabel)
            TazhadKeyValueRow("پیام پردازش‌شده", PersianFormatters.toPersianDigits(device.processedMessagesCount))
            TazhadKeyValueRow("سیم‌کارت / شبکه", "${device.simLabel ?: "—"} · ${device.network ?: "—"}")
            TazhadKeyValueRow("دسترسی اعلان و پیامک", if (device.notifAccess) "فعال" else "قطع — نیازمند بررسی")
            TazhadKeyValueRow("اجرای پس‌زمینه", if (device.backgroundUnrestricted == true) "آزاد" else "محدودشده توسط باتری")
            TazhadKeyValueRow("صف ارسال معوق", PersianFormatters.toPersianDigits(device.pendingQueueCount), showDivider = false)
        }

        val issue = deviceIssueReason(device)
        if (issue != null) {
            TazhadSectionCard(containerColor = TazhadTheme.colors.warningContainer, borderColor = TazhadTheme.colors.warningBorder) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(Icons.Rounded.Build, contentDescription = null, tint = TazhadTheme.colors.warning, modifier = Modifier.size(18.dp))
                    Text("چک‌لیست رفع مشکل", style = MaterialTheme.typography.titleSmall)
                }
                Text("• $issue", style = MaterialTheme.typography.bodySmall)
                Text("• معافیت اپ رله از بهینه‌سازی باتری در تنظیمات اندروید را تایید کنید.", style = MaterialTheme.typography.bodySmall)
            }
        }
    }
}

@Composable
fun OwnerAccountingAndSettlementScreen(
    state: OwnerUiState,
    viewModel: OwnerViewModel,
    settlementFocus: Boolean,
) {
    val context = LocalContext.current
    var showDatePicker by remember { mutableStateOf(false) }
    var selectedStoreFilter by remember { mutableStateOf<String?>(null) }
    var settlementStatusFilter by remember { mutableStateOf("all") }
    var reviewStoreTarget by remember { mutableStateOf<StoreSummaryItem?>(null) }

    val canApproveSettlement = OwnerAccessPolicy.isAllowed(state.activeRole, OwnerSensitiveAction.CONFIRM_ORDER_MATCH)
    val storesList = (state.storesState as? LoadableState.Ready)?.data.orEmpty()
    val storeFilterOptions = buildList<DropdownOption<String?>> {
        add(DropdownOption(null, "همه فروشگاه‌ها"))
        storesList.forEach { add(DropdownOption(it.id, it.name, it.slug)) }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(
            horizontal = TazhadSpacing.screenHorizontal,
            vertical = TazhadSpacing.md,
        ),
        verticalArrangement = Arrangement.spacedBy(TazhadSpacing.smallSectionSpacing),
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = if (settlementFocus) "تسویه و کارمزد" else "گزارش حسابداری",
                        style = MaterialTheme.typography.titleLarge,
                    )
                    TazhadCurrencySelector(selected = state.currencyMode, onSelect = viewModel::setCurrencyMode)
                }

                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    TazhadDateField(
                        label = "بازه زمانی",
                        valueText = if (state.periodPreset == PeriodPreset.CUSTOM && state.customFromJalali.isNotBlank()) {
                            "${PersianFormatters.toPersianDigits(state.customFromJalali)} تا ${PersianFormatters.toPersianDigits(state.customToJalali)}"
                        } else {
                            state.periodPreset.labelFa
                        },
                        onClick = { showDatePicker = true },
                        modifier = Modifier.weight(1f),
                    )
                    TazhadDropdownField<String?>(
                        label = "فروشگاه",
                        selectedLabel = storeFilterOptions.firstOrNull { it.value == selectedStoreFilter }?.label ?: "همه فروشگاه‌ها",
                        options = storeFilterOptions,
                        onSelect = { selectedStoreFilter = it.value },
                        modifier = Modifier.weight(1f),
                    )
                }

                if (settlementFocus) {
                    FilterChipGroup(
                        chips = listOf(
                            FilterChipSpec("all", "همه وضعیت‌ها"),
                            FilterChipSpec("ready", "آماده تسویه"),
                            FilterChipSpec("review", "نیازمند بررسی"),
                        ),
                        selectedId = settlementStatusFilter,
                        onSelect = { settlementStatusFilter = it },
                    )
                }
            }
        }

        if (settlementFocus) {
            item {
                TazhadPartialDataNotice(
                    text = "مبالغ قابل تسویه بر اساس کسر کارمزد پلن فروشگاه‌ها و سفارش‌های تاییدشده محاسبه می‌شوند.",
                )
            }
        }

        item {
            OwnerLoadableContainer(
                state = state.accountingState,
                onRetry = viewModel::loadAccounting,
                onReLogin = { viewModel.signOut(false) },
                skeletonCount = 3,
                isPreviewEmptyOverride = state.isPreviewEmptyActive(),
                onResetEmptyState = { viewModel.setPreviewStateOverride(PreviewStateOverride.NONE) },
            ) { acc ->
                val scopedStores = acc.byStore.filter { s ->
                    val matchStore = selectedStoreFilter == null || s.id == selectedStoreFilter
                    val matchStatus = when (settlementStatusFilter) {
                        "review" -> s.unmatchedCount > 0 || s.pendingOrderCount > 0
                        "ready" -> s.unmatchedCount == 0 && s.settlementBalanceRial > 0
                        else -> true
                    }
                    matchStore && matchStatus
                }
                val scopedGross = if (selectedStoreFilter == null) acc.grossSalesRial else scopedStores.sumOf { it.salesPeriodRial }
                val scopedNet = if (selectedStoreFilter == null) acc.availableSettlementRial else scopedStores.sumOf { it.settlementBalanceRial }
                val scopedFees = (scopedGross - scopedNet).coerceAtLeast(0L)
                val completedEstimate = (scopedNet * 0.65).toLong()

                Column(verticalArrangement = Arrangement.spacedBy(TazhadSpacing.smallSectionSpacing)) {
                    AdaptiveMetricPair(
                        first = { cardMod ->
                            MetricCard(
                                label = "فروش ناخالص",
                                value = PersianFormatters.formatMoney(scopedGross, state.currencyMode),
                                caption = "${PersianFormatters.toPersianDigits(acc.successfulPaymentsCount)} پرداخت موفق",
                                icon = Icons.Rounded.Analytics,
                                tone = TazhadTone.Primary,
                                modifier = cardMod,
                            )
                        },
                        second = { cardMod ->
                            MetricCard(
                                label = "خالص قابل تسویه",
                                value = PersianFormatters.formatMoney(scopedNet, state.currencyMode),
                                caption = "کارمزد: ${PersianFormatters.formatMoney(scopedFees, state.currencyMode)}",
                                icon = Icons.Rounded.AccountBalanceWallet,
                                tone = TazhadTone.Success,
                                modifier = cardMod,
                            )
                        },
                    )

                    GroupedSettingsCard("خلاصه تراز مالی") {
                        Column(modifier = Modifier.padding(TazhadSpacing.cardPadding)) {
                            TazhadKeyValueRow("کل دریافتی تاییدشده", PersianFormatters.formatMoney(scopedGross, state.currencyMode))
                            TazhadKeyValueRow("کارمزدهای پلتفرم", PersianFormatters.formatMoney(scopedFees, state.currencyMode))
                            TazhadKeyValueRow("تسویه خالص دوره", PersianFormatters.formatMoney(scopedNet, state.currencyMode))
                            TazhadKeyValueRow("در انتظار بررسی و تایید", PersianFormatters.formatMoney(acc.pendingSettlementRial, state.currencyMode))
                            TazhadKeyValueRow("تسویه‌شده / دوره جاری", PersianFormatters.formatMoney(completedEstimate, state.currencyMode), showDivider = false)
                        }
                    }

                    if (!settlementFocus) {
                        TazhadSectionCard {
                            Text("روند فروش روزانه", style = MaterialTheme.typography.titleMedium)
                            TazhadCompactLineChart(points = acc.byDay)
                        }
                    }

                    GroupedSettingsCard("تفکیک تسویه فروشگاه‌ها") {
                        if (scopedStores.isEmpty()) {
                            Column(modifier = Modifier.padding(TazhadSpacing.cardPadding)) {
                                EmptyState("فروشگاهی مطابق فیلتر یافت نشد", "فیلتر فروشگاه یا وضعیت تسویه را تغییر دهید.")
                            }
                        } else {
                            Column(modifier = Modifier.padding(TazhadSpacing.cardPadding), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                scopedStores.forEachIndexed { idx, s ->
                                    val needsReview = s.unmatchedCount > 0 || s.pendingOrderCount > 0
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                                Text(s.name, style = MaterialTheme.typography.titleSmall)
                                                StatusBadge(
                                                    text = if (needsReview) "نیازمند بررسی" else "آماده تسویه",
                                                    tone = if (needsReview) TazhadTone.Warning else TazhadTone.Success,
                                                    showDot = false,
                                                )
                                            }
                                            Text(
                                                text = "خالص: ${PersianFormatters.formatMoney(s.settlementBalanceRial, state.currencyMode)} · کارمزد ${PersianFormatters.toPersianDigits(s.feePercent)}٪",
                                                style = MaterialTheme.typography.bodySmall,
                                                color = TazhadTheme.colors.mutedText,
                                            )
                                        }
                                        if (canApproveSettlement) {
                                            OutlinedButton(
                                                onClick = { reviewStoreTarget = s },
                                                shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                                                modifier = Modifier.height(40.dp),
                                            ) {
                                                Icon(Icons.Rounded.Payments, contentDescription = null, modifier = Modifier.size(16.dp))
                                                Spacer(Modifier.width(4.dp))
                                                Text("بررسی", style = MaterialTheme.typography.labelMedium)
                                            }
                                        }
                                    }
                                    if (idx < scopedStores.lastIndex) {
                                        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                                    }
                                }
                            }
                        }
                    }

                    GroupedSettingsCard("تفکیک حساب‌های بانکی") {
                        Column(modifier = Modifier.padding(TazhadSpacing.cardPadding)) {
                            acc.byBankAccount.forEachIndexed { idx, b ->
                                TazhadKeyValueRow(
                                    label = "${b.bankNameFa} (${PersianFormatters.ltrIsolate(b.maskedCard)})",
                                    value = PersianFormatters.formatMoney(b.grossRial, state.currencyMode),
                                    showDivider = idx < acc.byBankAccount.lastIndex,
                                )
                            }
                        }
                    }

                    if (acc.csvExportAllowed && OwnerAccessPolicy.isAllowed(state.activeRole, OwnerSensitiveAction.CREATE_OR_MODIFY_STORE)) {
                        OutlinedButton(
                            onClick = {
                                val csv = buildString {
                                    appendLine("store_slug,gross_rial,net_rial,paid_count")
                                    scopedStores.forEach { s -> appendLine("${s.slug},${s.salesPeriodRial},${s.settlementBalanceRial},${s.successfulPaymentsCount}") }
                                }
                                val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                                cm.setPrimaryClip(ClipData.newPlainText("TazhadPAY Report CSV", csv))
                                Toast.makeText(context, "فایل CSV گزارش کپی شد", Toast.LENGTH_SHORT).show()
                            },
                            shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                            modifier = Modifier.fillMaxWidth().height(TazhadSpacing.buttonHeight),
                        ) {
                            Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("خروجی CSV گزارش مالی", style = MaterialTheme.typography.labelLarge)
                        }
                    } else if (!settlementFocus) {
                        TazhadPermissionDeniedState(requiredRoleLabel = "مالک یا مدیر برای خروجی CSV")
                    }
                }
            }
        }
    }

    if (showDatePicker) {
        TazhadJalaliDateRangePicker(
            preset = state.periodPreset,
            customFromJalali = state.customFromJalali,
            customToJalali = state.customToJalali,
            onSelectPreset = { viewModel.setPeriod(it) },
            onApplyCustom = { f, t -> viewModel.setPeriod(PeriodPreset.CUSTOM, f, t) },
            onDismiss = { showDatePicker = false },
        )
    }

    val reviewTarget = reviewStoreTarget
    if (reviewTarget != null) {
        SettlementReviewSheet(
            store = reviewTarget,
            currencyMode = state.currencyMode,
            busy = state.actionBusy,
            onDismiss = { reviewStoreTarget = null },
            onApprove = {
                viewModel.approveSettlementReview(reviewTarget.id)
                reviewStoreTarget = null
            },
        )
    }
}

@Composable
fun OwnerOrdersAndLinksScreen(
    state: OwnerUiState,
    viewModel: OwnerViewModel,
    linksFocus: Boolean,
) {
    val canOperate = OwnerAccessPolicy.isAllowed(state.activeRole, OwnerSensitiveAction.CONFIRM_ORDER_MATCH)
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(horizontal = TazhadSpacing.screenHorizontal, vertical = TazhadSpacing.md),
        verticalArrangement = Arrangement.spacedBy(TazhadSpacing.smallSectionSpacing),
    ) {
        if (linksFocus) {
            item {
                TazhadSectionCard(containerColor = TazhadTheme.colors.infoContainer, borderColor = TazhadTheme.colors.infoBorder) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Icon(Icons.Rounded.Link, contentDescription = null, tint = TazhadTheme.colors.info, modifier = Modifier.size(18.dp))
                        Text("فهرست سفارش‌ها و لینک‌های پرداخت", style = MaterialTheme.typography.titleSmall)
                    }
                }
            }
        }
        item {
            OwnerLoadableContainer(
                state = state.ordersState,
                onRetry = viewModel::loadOrders,
                onReLogin = { viewModel.signOut(false) },
                skeletonCount = 3,
                isPreviewEmptyOverride = state.isPreviewEmptyActive(),
                onResetEmptyState = { viewModel.setPreviewStateOverride(PreviewStateOverride.NONE) },
            ) { orders ->
                if (orders.isEmpty()) {
                    EmptyState("سفارشی یافت نشد", "هنوز سفارشی ثبت نشده است.")
                } else {
                    Surface(
                        shape = RoundedCornerShape(TazhadSpacing.cardRadius),
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(TazhadSpacing.borderWidth, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column {
                            orders.forEachIndexed { idx, order ->
                                val (stLabel, stTone) = mapOrderStatusFa(order.status)
                                TransactionRow(
                                    storeName = order.storeName,
                                    orderRef = order.orderRef,
                                    amountText = PersianFormatters.formatMoney(order.totalAmountRial, state.currencyMode),
                                    timeText = PersianFormatters.formatRelativeFa(order.paidAtIso ?: order.createdAtIso),
                                    statusLabel = stLabel,
                                    tone = stTone,
                                    onClick = { viewModel.openStoreDetail(order.merchantId) },
                                    showDivider = idx < orders.lastIndex || (canOperate && (order.status == "paid_review" || order.status == "pending")),
                                )
                                if (canOperate && (order.status == "paid_review" || order.status == "pending")) {
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(horizontal = TazhadSpacing.cardPadding, vertical = 8.dp),
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    ) {
                                        if (order.status == "paid_review") {
                                            Button(
                                                onClick = { viewModel.confirmOrderReview(order.id) },
                                                shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                                                colors = ButtonDefaults.buttonColors(
                                                    containerColor = TazhadTheme.colors.actionBlue,
                                                    contentColor = Color.White,
                                                ),
                                                modifier = Modifier.weight(1f).height(TazhadSpacing.buttonHeight),
                                            ) {
                                                Text("تأیید واریز", style = MaterialTheme.typography.labelLarge)
                                            }
                                        }
                                        if (order.status == "pending") {
                                            OutlinedButton(
                                                onClick = { viewModel.cancelOrder(order.id) },
                                                shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                                                modifier = Modifier.weight(1f).height(TazhadSpacing.buttonHeight),
                                            ) {
                                                Text("لغو سفارش", style = MaterialTheme.typography.labelLarge)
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
    }
}

@Composable
fun OwnerAlertsScreen(
    state: OwnerUiState,
    viewModel: OwnerViewModel,
) {
    val canAck = OwnerAccessPolicy.isAllowed(state.activeRole, OwnerSensitiveAction.CHANGE_DEVICE_STATE)
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(horizontal = TazhadSpacing.screenHorizontal, vertical = TazhadSpacing.md),
        verticalArrangement = Arrangement.spacedBy(TazhadSpacing.smallSectionSpacing),
    ) {
        item {
            OwnerLoadableContainer(
                state = state.alertsState,
                onRetry = viewModel::loadAlerts,
                onReLogin = { viewModel.signOut(false) },
                skeletonCount = 3,
                isPreviewEmptyOverride = state.isPreviewEmptyActive(),
                onResetEmptyState = { viewModel.setPreviewStateOverride(PreviewStateOverride.NONE) },
            ) { alerts ->
                if (alerts.isEmpty()) {
                    EmptyState("هشدار فعالی وجود ندارد", "تمام بخش‌های پلتفرم در وضعیت پایدار هستند.", icon = Icons.Rounded.NotificationsActive)
                } else {
                    Surface(
                        shape = RoundedCornerShape(TazhadSpacing.cardRadius),
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(TazhadSpacing.borderWidth, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column {
                            alerts.forEachIndexed { idx, alert ->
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
                                    onClick = { alert.merchantId?.let { viewModel.openStoreDetail(it) } },
                                    actionLabel = if (!alert.acknowledged && canAck) "رسیدگی" else null,
                                    onAction = { viewModel.acknowledgeAlert(alert.id) },
                                    showDivider = idx < alerts.lastIndex,
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun OwnerWebhooksAndAuditScreen(
    state: OwnerUiState,
    viewModel: OwnerViewModel,
    isAuditScreen: Boolean,
) {
    var editingWebhookStore by remember { mutableStateOf<StoreSummaryItem?>(null) }
    var auditCategory by remember { mutableStateOf("all") }
    val canModifyWebhook = OwnerAccessPolicy.isAllowed(state.activeRole, OwnerSensitiveAction.CREATE_OR_MODIFY_STORE)

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(horizontal = TazhadSpacing.screenHorizontal, vertical = TazhadSpacing.md),
        verticalArrangement = Arrangement.spacedBy(TazhadSpacing.smallSectionSpacing),
    ) {
        item {
            if (isAuditScreen) {
                OwnerLoadableContainer(
                    state = state.auditLogsState,
                    onRetry = viewModel::loadAuditLogs,
                    onReLogin = { viewModel.signOut(false) },
                    skeletonCount = 3,
                    isPreviewEmptyOverride = state.isPreviewEmptyActive(),
                    onResetEmptyState = { viewModel.setPreviewStateOverride(PreviewStateOverride.NONE) },
                ) { logs ->
                    Column(verticalArrangement = Arrangement.spacedBy(TazhadSpacing.smallSectionSpacing)) {
                        FilterChipGroup(
                            chips = listOf(
                                FilterChipSpec("all", "همه فعالیت‌ها"),
                                FilterChipSpec("order", "سفارش و تطبیق"),
                                FilterChipSpec("card", "کارت و تسویه"),
                                FilterChipSpec("store", "فروشگاه و وب‌هوک"),
                            ),
                            selectedId = auditCategory,
                            onSelect = { auditCategory = it },
                        )
                        val shownLogs = when (auditCategory) {
                            "order" -> logs.filter { it.action.startsWith("order") || it.entity == "order" }
                            "card" -> logs.filter { it.action.startsWith("card") || it.entity == "card" }
                            "store" -> logs.filter { it.action.startsWith("merchant") || it.action.contains("webhook") }
                            else -> logs
                        }
                        if (shownLogs.isEmpty()) {
                            EmptyState("سابقه فعالیتی موجود نیست", "رویداد ممیزی در این دسته ثبت نشده است.", icon = Icons.Rounded.VerifiedUser)
                        } else {
                            shownLogs.forEach { rec ->
                                TazhadSectionCard {
                                    TazhadKeyValueRow("عملیات", PersianFormatters.ltrIsolate(rec.action), ltrValue = true, monospace = true)
                                    TazhadKeyValueRow("شرح", rec.summary)
                                    TazhadKeyValueRow("IP", PersianFormatters.ltrIsolate(rec.ip ?: "—"), ltrValue = true)
                                    TazhadKeyValueRow("زمان", PersianFormatters.formatJalaliDateTime(rec.createdAtIso), showDivider = false)
                                }
                            }
                        }
                    }
                }
            } else {
                OwnerLoadableContainer(
                    state = state.integrationStatusState,
                    onRetry = viewModel::loadIntegrationStatus,
                    onReLogin = { viewModel.signOut(false) },
                    skeletonCount = 3,
                    isPreviewEmptyOverride = state.isPreviewEmptyActive(),
                    onResetEmptyState = { viewModel.setPreviewStateOverride(PreviewStateOverride.NONE) },
                ) { info ->
                    Column(verticalArrangement = Arrangement.spacedBy(TazhadSpacing.smallSectionSpacing)) {
                        AdaptiveMetricPair(
                            first = { mod ->
                                MetricCard(
                                    label = "وب‌هوک‌های فعال",
                                    value = PersianFormatters.toPersianDigits(info.activeEndpointsCount),
                                    caption = "مقصد ثبت‌شده",
                                    icon = Icons.Rounded.Webhook,
                                    tone = TazhadTone.Primary,
                                    modifier = mod,
                                )
                            },
                            second = { mod ->
                                MetricCard(
                                    label = "خطاهای ارسال",
                                    value = PersianFormatters.toPersianDigits(info.failedDeliveriesCount),
                                    caption = "نیازمند بررسی",
                                    icon = Icons.Rounded.NotificationsActive,
                                    tone = if (info.failedDeliveriesCount > 0) TazhadTone.Danger else TazhadTone.Success,
                                    modifier = mod,
                                )
                            },
                        )
                        val stores = (state.storesState as? LoadableState.Ready)?.data.orEmpty()
                        GroupedSettingsCard("وضعیت و پیکربندی وب‌هوک فروشگاه‌ها") {
                            stores.forEachIndexed { idx, store ->
                                Column(modifier = Modifier.fillMaxWidth()) {
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clickable {
                                                if (canModifyWebhook) editingWebhookStore = store
                                                else viewModel.openStoreDetail(store.id)
                                            }
                                            .padding(horizontal = TazhadSpacing.cardPadding, vertical = 12.dp),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                            Text(store.name, style = MaterialTheme.typography.titleSmall)
                                            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                                                Text(
                                                    text = store.webhookUrl ?: "تنظیم نشده",
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = TazhadTheme.colors.mutedText,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis,
                                                )
                                            }
                                        }
                                        Spacer(Modifier.width(8.dp))
                                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                            StatusBadge(
                                                text = if (store.webhookHealthy) "سالم" else "نیازمند تنظیم",
                                                tone = if (store.webhookHealthy) TazhadTone.Success else TazhadTone.Danger,
                                            )
                                            if (canModifyWebhook) {
                                                Icon(
                                                    imageVector = Icons.Rounded.Edit,
                                                    contentDescription = "ویرایش وب‌هوک",
                                                    tint = MaterialTheme.colorScheme.primary,
                                                    modifier = Modifier.size(18.dp),
                                                )
                                            }
                                        }
                                    }
                                    if (idx < stores.lastIndex) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    val whTarget = editingWebhookStore
    if (whTarget != null) {
        ConfigureWebhookSheet(
            store = whTarget,
            busy = state.actionBusy,
            onDismiss = { editingWebhookStore = null },
            onSave = { url, rotate ->
                viewModel.configureWebhook(whTarget.id, url, rotate)
                editingWebhookStore = null
            },
        )
    }
}

fun deviceStatusLabel(healthStatus: String): String = when (healthStatus) {
    "online" -> "آنلاین"
    "stale" -> "تاخیر"
    "pending" -> "در انتظار"
    "disabled" -> "غیرفعال"
    else -> "آفلاین"
}

fun deviceStatusTone(healthStatus: String): TazhadTone = when (healthStatus) {
    "online" -> TazhadTone.Success
    "stale" -> TazhadTone.Warning
    "pending" -> TazhadTone.Primary
    else -> TazhadTone.Danger
}

fun deviceIssueReason(device: DeviceItemModel): String? = when {
    device.status == "disabled" -> "دستگاه توسط مالک غیرفعال شده و رله پیامک مسدود است."
    !device.notifAccess -> "دسترسی شنونده اعلان بانکی (Notification Access) قطع شده است."
    device.backgroundUnrestricted == false -> "محدودیت باتری اندروید مانع اجرای مداوم در پس‌زمینه است."
    device.healthStatus == "offline" -> "آخرین ضربان قلب منقضی شده یا اتصال اینترنت قطع است."
    device.healthStatus == "stale" -> device.lastFailedSyncMessage ?: "تاخیر در همگام‌سازی اخیر گزارش شده است."
    else -> null
}

@Composable
private fun CreateBankAccountSheet(
    stores: List<StoreSummaryItem>,
    busy: Boolean,
    onDismiss: () -> Unit,
    onCreate: (merchantId: String, bankCode: String, cardNum: String, sheba: String, accNum: String?, ownerName: String) -> Unit,
) {
    var selectedStoreId by remember { mutableStateOf(stores.firstOrNull()?.id ?: "m-ava") }
    var bankCode by remember { mutableStateOf("mellat") }
    var cardNum by remember { mutableStateOf("") }
    var sheba by remember { mutableStateOf("IR") }
    var accNum by remember { mutableStateOf("") }
    var ownerName by remember { mutableStateOf("") }

    val cardDigits = PersianFormatters.normalizeDigits(cardNum).filter { it.isDigit() }
    val cardValid = cardDigits.length == 16
    val cardError = if (cardNum.isNotEmpty() && !cardValid) "شماره کارت باید دقیقاً ۱۶ رقم باشد" else null
    val shebaClean = sheba.trim().uppercase()
    val shebaValid = shebaClean.startsWith("IR") && shebaClean.length >= 20
    val ownerValid = ownerName.trim().length >= 2
    val formValid = cardValid && ownerValid && shebaValid

    val storeOptions = stores.map { DropdownOption(it.id, it.name, it.slug) }
    val bankOptions = listOf("mellat", "melli", "saman", "blu").map { DropdownOption(it, PersianFormatters.formatBankName(it)) }

    TazhadBottomSheet(
        title = "افزودن حساب یا کارت بانکی",
        subtitle = "شماره کارت پس از ذخیره با فرمت ماسک‌شده نمایش داده می‌شود",
        onDismiss = onDismiss,
        errorSummary = cardError ?: if (sheba.length > 2 && !shebaValid) "شماره شبا باید با IR شروع شود و کامل باشد." else null,
        primaryLabel = "ثبت حساب",
        primaryEnabled = formValid,
        primaryLoading = busy,
        disabledReason = if (!formValid) "شماره کارت ۱۶ رقمی، شبا و نام صاحب حساب را تکمیل کنید." else null,
        onPrimaryClick = { onCreate(selectedStoreId, bankCode, cardDigits, shebaClean, accNum.trim().ifBlank { null }, ownerName.trim()) },
    ) {
        TazhadDropdownField(
            label = "فروشگاه مالک",
            selectedLabel = storeOptions.firstOrNull { it.value == selectedStoreId }?.label ?: "انتخاب فروشگاه",
            options = storeOptions,
            onSelect = { selectedStoreId = it.value },
            leadingIcon = Icons.Rounded.Storefront,
        )
        TazhadDropdownField(
            label = "بانک صادرکننده",
            selectedLabel = PersianFormatters.formatBankName(bankCode),
            options = bankOptions,
            onSelect = { bankCode = it.value },
            leadingIcon = Icons.Rounded.AccountBalance,
        )
        TazhadTextField(
            value = cardNum,
            onValueChange = { cardNum = PersianFormatters.normalizeDigits(it).filter { c -> c.isDigit() }.take(16) },
            label = "شماره کارت ۱۶ رقمی",
            placeholder = "6104337912348192",
            errorText = cardError,
            ltrInput = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
        )
        TazhadTextField(
            value = sheba,
            onValueChange = { sheba = it.uppercase().take(26) },
            label = "شماره شبا (IBAN)",
            placeholder = "IR440120020000009854948015",
            errorText = if (sheba.length > 2 && !shebaValid) "شماره شبا باید حداقل ۲۰ کاراکتر با پیشوند IR باشد" else null,
            ltrInput = true,
        )
        TazhadTextField(
            value = accNum,
            onValueChange = { accNum = it },
            label = "شماره حساب (اختیاری)",
            ltrInput = true,
        )
        TazhadTextField(
            value = ownerName,
            onValueChange = { ownerName = it },
            label = "نام صاحب حساب",
            placeholder = "نام کامل صاحب کارت یا شرکت",
        )
    }
}

@Composable
private fun EditBankAccountSheet(
    card: BankAccountItem,
    busy: Boolean,
    onDismiss: () -> Unit,
    onSave: (ownerName: String, sheba: String, accNum: String?) -> Unit,
) {
    var ownerName by remember(card.id) { mutableStateOf(card.ownerName) }
    var sheba by remember(card.id) { mutableStateOf(card.fullSheba ?: card.maskedSheba) }
    var accNum by remember(card.id) { mutableStateOf(card.accountNumber.orEmpty()) }
    val formValid = ownerName.trim().length >= 2 && sheba.trim().startsWith("IR")

    TazhadBottomSheet(
        title = "ویرایش حساب بانکی",
        subtitle = "کارت ${PersianFormatters.ltrIsolate(card.maskedCard)} · ${card.bankNameFa}",
        onDismiss = onDismiss,
        primaryLabel = "ذخیره تغییرات",
        primaryEnabled = formValid,
        primaryLoading = busy,
        disabledReason = if (!formValid) "نام صاحب حساب و شماره شبا (با پیشوند IR) الزامی است." else null,
        onPrimaryClick = { onSave(ownerName.trim(), sheba.trim(), accNum.trim().ifBlank { null }) },
    ) {
        TazhadTextField(value = ownerName, onValueChange = { ownerName = it }, label = "نام صاحب حساب")
        TazhadTextField(value = sheba, onValueChange = { sheba = it.uppercase() }, label = "شماره شبا", ltrInput = true)
        TazhadTextField(value = accNum, onValueChange = { accNum = it }, label = "شماره حساب (اختیاری)", ltrInput = true)
    }
}

@Composable
private fun ShareCardStoresSheet(
    card: BankAccountItem,
    stores: List<StoreSummaryItem>,
    busy: Boolean,
    onDismiss: () -> Unit,
    onSave: (List<String>) -> Unit,
) {
    val selected = remember(card.id) {
        mutableStateListOf<String>().apply { addAll(card.sharedWithStores.map { it.first }) }
    }
    TazhadBottomSheet(
        title = "تخصیص کارت به فروشگاه‌ها",
        subtitle = "فروشگاه‌های انتخاب‌شده مجاز به استفاده از کارت ${PersianFormatters.ltrIsolate(card.maskedCard)} می‌شوند",
        onDismiss = onDismiss,
        primaryLabel = "ذخیره تخصیص",
        primaryLoading = busy,
        onPrimaryClick = { onSave(selected.toList()) },
    ) {
        Text(
            text = "تطبیق هر واریز در صورت اشتراک‌گذاری کارت همچنان بر اساس کد یکتای سفارش و فروشگاه مبدا انجام می‌شود.",
            style = MaterialTheme.typography.bodySmall,
            color = TazhadTheme.colors.mutedText,
        )
        stores.filter { it.id != card.owningMerchantId }.forEach { store ->
            val checked = selected.contains(store.id)
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { if (checked) selected.remove(store.id) else selected.add(store.id) }
                    .padding(vertical = 4.dp),
            ) {
                Checkbox(
                    checked = checked,
                    onCheckedChange = { if (it) selected.add(store.id) else selected.remove(store.id) },
                )
                Column(modifier = Modifier.weight(1f)) {
                    Text(store.name, style = MaterialTheme.typography.bodyMedium)
                    Text(
                        text = PersianFormatters.ltrIsolate(store.slug),
                        style = MaterialTheme.typography.bodySmall,
                        color = TazhadTheme.colors.mutedText,
                    )
                }
            }
        }
    }
}

@Composable
private fun PairNewDeviceSheet(
    stores: List<StoreSummaryItem>,
    cards: List<BankAccountItem>,
    busy: Boolean,
    onDismiss: () -> Unit,
    onGenerate: (merchantId: String, cardId: String, label: String, simLabel: String?) -> Unit,
) {
    var selectedStore by remember { mutableStateOf(stores.firstOrNull()?.id ?: "m-ava") }
    var selectedCard by remember { mutableStateOf(cards.firstOrNull()?.id ?: "card-1") }
    var label by remember { mutableStateOf("") }
    var simLabel by remember { mutableStateOf("همراه اول") }

    val storeOptions = stores.map { DropdownOption(it.id, it.name, it.slug) }
    val cardOptions = cards.map { DropdownOption(it.id, "${it.bankNameFa} · ${PersianFormatters.ltrIsolate(it.maskedCard)}", it.ownerName) }
    val formValid = label.trim().length >= 2

    TazhadBottomSheet(
        title = "اتصال دستگاه رله جدید",
        subtitle = "پس از صدور کد یک‌بارمصرف، اپلیکیشن رله را با این کد متصل کنید",
        onDismiss = onDismiss,
        primaryLabel = "صدور کد اتصال",
        primaryEnabled = formValid,
        primaryLoading = busy,
        disabledReason = if (!formValid) "نام دستگاه رله (حداقل ۲ کاراکتر) را وارد کنید." else null,
        onPrimaryClick = { onGenerate(selectedStore, selectedCard, label.trim(), simLabel.trim().ifBlank { null }) },
    ) {
        TazhadDropdownField(
            label = "فروشگاه هدف",
            selectedLabel = storeOptions.firstOrNull { it.value == selectedStore }?.label ?: "انتخاب فروشگاه",
            options = storeOptions,
            onSelect = { selectedStore = it.value },
            leadingIcon = Icons.Rounded.Storefront,
        )
        TazhadDropdownField(
            label = "کارت متصل",
            selectedLabel = cardOptions.firstOrNull { it.value == selectedCard }?.label ?: "انتخاب کارت",
            options = cardOptions,
            onSelect = { selectedCard = it.value },
            leadingIcon = Icons.Rounded.CreditCard,
        )
        TazhadTextField(
            value = label,
            onValueChange = { label = it },
            label = "نام دستگاه",
            placeholder = "مثلاً Relay-Phone-02",
        )
        TazhadTextField(
            value = simLabel,
            onValueChange = { simLabel = it },
            label = "سیم‌کارت / اپراتور (اختیاری)",
            placeholder = "مثلاً همراه اول",
        )
    }
}

@Composable
private fun AddWalletSheet(
    stores: List<StoreSummaryItem>,
    busy: Boolean,
    onDismiss: () -> Unit,
    onAdd: (asset: String, netName: String, netCode: String, addr: String, storeName: String?, confirmations: Int, notes: String?) -> Unit,
) {
    var asset by remember { mutableStateOf("USDT") }
    var networkOption by remember { mutableStateOf(Triple("TRC20", "شبکه ترون (TRC-20)", "19")) }
    var address by remember { mutableStateOf("") }
    var selectedStoreName by remember { mutableStateOf<String?>("عمومی پلتفرم") }
    var confirmations by remember { mutableStateOf("19") }
    var notes by remember { mutableStateOf("") }

    val assetOptions = listOf("USDT", "TON", "TRX").map { DropdownOption(it, it) }
    val networkOptions = listOf(
        DropdownOption(Triple("TRC20", "شبکه ترون (TRC-20)", "19"), "شبکه ترون (TRC-20)"),
        DropdownOption(Triple("TON", "شبکه تون (TON)", "1"), "شبکه تون (TON)"),
        DropdownOption(Triple("BEP20", "اسمارت چین (BEP-20)", "15"), "اسمارت چین (BEP-20)"),
    )
    val storeOptions = buildList<DropdownOption<String?>> {
        add(DropdownOption("عمومی پلتفرم", "عمومی پلتفرم"))
        stores.forEach { add(DropdownOption(it.name, it.name, it.slug)) }
    }

    val cleanAddress = address.trim()
    val addressValid = cleanAddress.length >= 16
    val confInt = PersianFormatters.normalizeDigits(confirmations).toIntOrNull() ?: 1

    TazhadBottomSheet(
        title = "افزودن کیف پول رمزارزی",
        subtitle = "پیکربندی آدرس واریز و حداقل تعداد تایید شبکه",
        onDismiss = onDismiss,
        primaryLabel = "افزودن کیف پول",
        primaryEnabled = addressValid,
        primaryLoading = busy,
        disabledReason = if (!addressValid) "آدرس کیف پول معتبر (حداقل ۱۶ کاراکتر) را وارد کنید." else null,
        onPrimaryClick = {
            onAdd(asset, networkOption.second, networkOption.first, cleanAddress, selectedStoreName, confInt, notes.trim().ifBlank { null })
        },
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            TazhadDropdownField(
                label = "دارایی",
                selectedLabel = asset,
                options = assetOptions,
                onSelect = { asset = it.value },
                modifier = Modifier.weight(0.9f),
            )
            TazhadDropdownField(
                label = "شبکه",
                selectedLabel = networkOption.second,
                options = networkOptions,
                onSelect = {
                    networkOption = it.value
                    confirmations = it.value.third
                },
                modifier = Modifier.weight(1.3f),
            )
        }
        TazhadTextField(
            value = address,
            onValueChange = { address = it },
            label = "آدرس عمومی کیف پول",
            placeholder = "TX9k...7mQp",
            errorText = if (address.isNotEmpty() && !addressValid) "طول آدرس نباید کمتر از ۱۶ کاراکتر باشد" else null,
            ltrInput = true,
        )
        TazhadDropdownField<String?>(
            label = "فروشگاه متصل",
            selectedLabel = selectedStoreName ?: "عمومی پلتفرم",
            options = storeOptions,
            onSelect = { selectedStoreName = it.value },
            leadingIcon = Icons.Rounded.Storefront,
        )
        TazhadTextField(
            value = confirmations,
            onValueChange = { confirmations = PersianFormatters.normalizeDigits(it).filter { c -> c.isDigit() }.take(3) },
            label = "حداقل تایید بلاک",
            ltrInput = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
        )
        TazhadTextField(
            value = notes,
            onValueChange = { notes = it },
            label = "یادداشت عملیاتی (اختیاری)",
            placeholder = "مثلاً حساب تسویه ربات",
        )
    }
}

@Composable
private fun WalletDetailSheet(
    wallet: WalletNetworkItem,
    currencyMode: ir.tazhadpay.core.format.CurrencyDisplayMode,
    canManage: Boolean,
    onToggle: () -> Unit,
    onDismiss: () -> Unit,
) {
    val context = LocalContext.current
    TazhadBottomSheet(
        title = wallet.networkName,
        subtitle = "${wallet.assetSymbol} · ${wallet.assignedStoreName ?: "عمومی پلتفرم"}",
        onDismiss = onDismiss,
        primaryLabel = if (canManage) (if (wallet.active) "غیرفعال‌سازی شبکه" else "فعال‌سازی شبکه") else null,
        primaryDestructive = wallet.active,
        onPrimaryClick = if (canManage) onToggle else null,
        secondaryLabel = "بستن",
        onSecondaryClick = onDismiss,
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            StatusBadge(text = if (wallet.active) "فعال" else "غیرفعال", tone = if (wallet.active) TazhadTone.Success else TazhadTone.Neutral)
            StatusBadge(
                text = wallet.verificationStateFa,
                tone = if (wallet.verificationStateFa == "تأییدشده") TazhadTone.Primary else TazhadTone.Warning,
            )
        }
        TazhadSectionCard {
            TazhadMaskedValueRow(
                label = "آدرس کامل (${wallet.networkCode})",
                maskedValue = wallet.maskedAddress,
                fullValue = wallet.fullAddress,
                allowReveal = true,
                allowCopy = true,
            )
            TazhadKeyValueRow("موجودی فعلی", wallet.balanceLabel, ltrValue = true, monospace = true)
            TazhadKeyValueRow("ارزش تقریبی", PersianFormatters.formatMoney(wallet.estimatedValueRial, currencyMode))
            TazhadKeyValueRow("حداقل تایید بلاک", PersianFormatters.toPersianDigits(wallet.confirmationsRequired))
            TazhadKeyValueRow("توضیحات", wallet.notes ?: "—", showDivider = false)
        }
        OutlinedButton(
            onClick = {
                val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                cm.setPrimaryClip(ClipData.newPlainText("Wallet Address", wallet.fullAddress))
                Toast.makeText(context, "آدرس کامل کیف پول کپی شد", Toast.LENGTH_SHORT).show()
            },
            shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
            modifier = Modifier.fillMaxWidth().height(TazhadSpacing.buttonHeight),
        ) {
            Icon(Icons.Rounded.ContentCopy, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(6.dp))
            Text("کپی آدرس کامل", style = MaterialTheme.typography.labelLarge)
        }
    }
}

@Composable
private fun SettlementReviewSheet(
    store: StoreSummaryItem,
    currencyMode: ir.tazhadpay.core.format.CurrencyDisplayMode,
    busy: Boolean,
    onDismiss: () -> Unit,
    onApprove: () -> Unit,
) {
    val feeAmount = (store.salesPeriodRial - store.settlementBalanceRial).coerceAtLeast(0L)
    TazhadBottomSheet(
        title = "بررسی و تایید تسویه فروشگاه",
        subtitle = store.name,
        onDismiss = onDismiss,
        primaryLabel = "تایید موارد بررسی تسویه",
        primaryLoading = busy,
        onPrimaryClick = onApprove,
        secondaryLabel = "انصراف",
        onSecondaryClick = onDismiss,
    ) {
        TazhadSectionCard {
            TazhadKeyValueRow("نام فروشگاه", store.name)
            TazhadKeyValueRow("فروش کل دوره", PersianFormatters.formatMoney(store.salesPeriodRial, currencyMode))
            TazhadKeyValueRow("کارمزد (${PersianFormatters.toPersianDigits(store.feePercent)}٪)", PersianFormatters.formatMoney(feeAmount, currencyMode))
            TazhadKeyValueRow("خالص قابل تسویه", PersianFormatters.formatMoney(store.settlementBalanceRial, currencyMode))
            TazhadKeyValueRow("سفارش‌های در انتظار", PersianFormatters.toPersianDigits(store.pendingOrderCount), showDivider = false)
        }
        Text(
            text = "تایید بررسی باعث نهایی‌شدن سفارش‌های نیازمند بازبینی این فروشگاه در دوره تسویه می‌شود. انتقال بانکی واقعی مطابق دستورالعمل تسویه پلتفرم انجام می‌گیرد.",
            style = MaterialTheme.typography.bodySmall,
            color = TazhadTheme.colors.mutedText,
        )
    }
}
