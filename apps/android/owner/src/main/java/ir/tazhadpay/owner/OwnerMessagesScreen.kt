package ir.tazhadpay.owner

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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.FilterList
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.MarkEmailRead
import androidx.compose.material.icons.rounded.Replay
import androidx.compose.material.icons.rounded.Storefront
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import ir.tazhadpay.core.domain.BankMessageItem
import ir.tazhadpay.core.domain.LoadableState
import ir.tazhadpay.core.domain.MessageFilterQuery
import ir.tazhadpay.core.domain.MessageProcessingStatus
import ir.tazhadpay.core.format.PersianFormatters
import ir.tazhadpay.core.security.SecureScreenEffect
import ir.tazhadpay.core.theme.TazhadSpacing
import ir.tazhadpay.core.theme.TazhadTheme
import ir.tazhadpay.core.ui.ConfirmationDialog
import ir.tazhadpay.core.ui.DropdownOption
import ir.tazhadpay.core.ui.EmptyState
import ir.tazhadpay.core.ui.FilterChipGroup
import ir.tazhadpay.core.ui.FilterChipSpec
import ir.tazhadpay.core.ui.MessageRow
import ir.tazhadpay.core.ui.SearchField
import ir.tazhadpay.core.ui.StatusBadge
import ir.tazhadpay.core.ui.TazhadAuditTimeline
import ir.tazhadpay.core.ui.TazhadBottomSheet
import ir.tazhadpay.core.ui.TazhadDropdownField
import ir.tazhadpay.core.ui.TazhadFilterChip
import ir.tazhadpay.core.ui.TazhadFilterSheet
import ir.tazhadpay.core.ui.TazhadKeyValueRow
import ir.tazhadpay.core.ui.TazhadMaskedValueRow
import ir.tazhadpay.core.ui.TazhadSectionCard
import ir.tazhadpay.core.ui.TazhadTextField
import ir.tazhadpay.core.ui.TazhadTone

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun OwnerMessagesScreen(
    state: OwnerUiState,
    viewModel: OwnerViewModel,
    unmatchedOnlyHeader: Boolean = false,
) {
    var showFilterSheet by remember { mutableStateOf(false) }
    val filter = state.messageFilter
    val stores = (state.storesState as? LoadableState.Ready)?.data.orEmpty()

    val selectedTabId = when {
        filter.onlyUnmatched || filter.status == MessageProcessingStatus.NEEDS_REVIEW -> "review"
        filter.onlyFailed || filter.status == MessageProcessingStatus.FAILED || filter.status == MessageProcessingStatus.INVALID -> "error"
        filter.status == MessageProcessingStatus.NEW -> "new"
        filter.status == MessageProcessingStatus.MATCHED -> "matched"
        else -> "all"
    }

    val filterTabs = listOf(
        FilterChipSpec("all", "همه"),
        FilterChipSpec("new", "جدید"),
        FilterChipSpec("matched", "تطبیق‌شده"),
        FilterChipSpec("review", "نیازمند بررسی"),
        FilterChipSpec("error", "خطا"),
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
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = TazhadTheme.colors.infoContainer,
                border = BorderStroke(TazhadSpacing.borderWidth, TazhadTheme.colors.infoBorder),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Icon(Icons.Rounded.Info, contentDescription = null, tint = TazhadTheme.colors.info, modifier = Modifier.size(18.dp))
                    Text(
                        text = if (unmatchedOnlyHeader) {
                            "نمایش واریزهای در انتظار تطبیق دستی؛ داده‌ها از کل رله‌ها یکتاسازی شده‌اند."
                        } else {
                            "صندوق متمرکز پیامک‌های سرور؛ پیامک‌های تکراری بین رله‌ها مسدود می‌شوند."
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = TazhadTheme.colors.onInfoContainer,
                    )
                }
            }
        }

        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                SearchField(
                    value = filter.search,
                    onValueChange = { viewModel.setMessageFilter(filter.copy(search = it)) },
                    placeholder = "جستجو در بانک، مبلغ، کارت یا فروشگاه…",
                    modifier = Modifier.weight(1f),
                )
                Surface(
                    shape = RoundedCornerShape(TazhadSpacing.inputRadius),
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(TazhadSpacing.borderWidth, MaterialTheme.colorScheme.outlineVariant),
                    modifier = Modifier.size(TazhadSpacing.inputHeight),
                ) {
                    IconButton(onClick = { showFilterSheet = true }) {
                        Icon(
                            imageVector = Icons.Rounded.FilterList,
                            contentDescription = "فیلترهای فروشگاه و تاریخ",
                            tint = if (filter.storeId != null || filter.fromJalali.isNotBlank() || filter.onlyDuplicates) {
                                MaterialTheme.colorScheme.primary
                            } else {
                                MaterialTheme.colorScheme.onSurfaceVariant
                            },
                        )
                    }
                }
            }
        }

        item {
            FilterChipGroup(
                chips = filterTabs,
                selectedId = selectedTabId,
                onSelect = { id ->
                    val next = when (id) {
                        "new" -> filter.copy(status = MessageProcessingStatus.NEW, onlyUnmatched = false, onlyFailed = false)
                        "matched" -> filter.copy(status = MessageProcessingStatus.MATCHED, onlyUnmatched = false, onlyFailed = false)
                        "review" -> filter.copy(status = MessageProcessingStatus.NEEDS_REVIEW, onlyUnmatched = true, onlyFailed = false)
                        "error" -> filter.copy(status = null, onlyUnmatched = false, onlyFailed = true)
                        else -> filter.copy(status = null, onlyUnmatched = false, onlyFailed = false)
                    }
                    viewModel.setMessageFilter(next)
                },
            )
            val activeStoreName = stores.firstOrNull { it.id == filter.storeId }?.name
            if (activeStoreName != null || filter.fromJalali.isNotBlank() || filter.toJalali.isNotBlank()) {
                Spacer(Modifier.height(8.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (activeStoreName != null) {
                        StatusBadge(text = "فروشگاه: $activeStoreName", tone = TazhadTone.Primary, showDot = false)
                    }
                    if (filter.fromJalali.isNotBlank() || filter.toJalali.isNotBlank()) {
                        StatusBadge(
                            text = "بازه: ${PersianFormatters.toPersianDigits(filter.fromJalali.ifBlank { "..." })} تا ${PersianFormatters.toPersianDigits(filter.toJalali.ifBlank { "..." })}",
                            tone = TazhadTone.Neutral,
                            showDot = false,
                        )
                    }
                }
            }
        }

        item {
            OwnerLoadableContainer(
                state = state.messagesState,
                onRetry = viewModel::loadMessages,
                onReLogin = { viewModel.signOut(false) },
                skeletonCount = 3,
                isPreviewEmptyOverride = state.isPreviewEmptyActive(),
                emptyTitle = "پیامکی یافت نشد",
                emptyDescription = "نتیجه‌ای با فیلتر انتخاب‌شده وجود ندارد.",
                emptyIcon = Icons.Rounded.MarkEmailRead,
                onResetEmptyState = {
                    if (state.isPreviewEmptyActive()) viewModel.setPreviewStateOverride(PreviewStateOverride.NONE)
                    else viewModel.setMessageFilter(MessageFilterQuery())
                },
            ) { list ->
                if (list.isEmpty()) {
                    EmptyState(
                        title = "پیامکی با این مشخصات یافت نشد",
                        description = "عبارت جستجو، فروشگاه یا فیلتر وضعیت را تغییر دهید.",
                        icon = Icons.Rounded.MarkEmailRead,
                        actionLabel = "نمایش همه پیام‌ها",
                        onAction = { viewModel.setMessageFilter(MessageFilterQuery()) },
                    )
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(TazhadSpacing.smallSectionSpacing)) {
                        list.forEach { msg ->
                            val isReview = msg.status == MessageProcessingStatus.NEEDS_REVIEW
                            MessageRow(
                                senderOrBank = "${msg.bankNameFa} · ${PersianFormatters.ltrIsolate(msg.maskedSender)}",
                                maskedCard = msg.maskedCardOrAccount,
                                amountText = msg.amountRial?.let { PersianFormatters.formatMoney(it, state.currencyMode) } ?: "مبلغ نامشخص",
                                receivedTimeText = PersianFormatters.formatJalaliDateTime(msg.receivedAtIso),
                                storeName = msg.storeCandidateName,
                                matchingLabel = if (msg.isDuplicate) "تکراری" else msg.status.labelFa,
                                matchingTone = msg.status.tone,
                                showReviewAction = isReview,
                                onClick = { viewModel.selectMessage(msg) },
                                onReviewClick = { viewModel.selectMessage(msg) },
                            )
                        }
                    }
                }
            }
        }
    }

    if (showFilterSheet) {
        var draft by remember(filter) { mutableStateOf(filter) }
        val storeOptions = buildList<DropdownOption<String?>> {
            add(DropdownOption(null, "همه فروشگاه‌ها"))
            stores.forEach { add(DropdownOption(it.id, it.name, it.slug)) }
        }
        val selectedStoreLabel = storeOptions.firstOrNull { it.value == draft.storeId }?.label ?: "همه فروشگاه‌ها"
        TazhadFilterSheet(
            title = "فیلتر پیامک‌ها (فروشگاه و تاریخ)",
            onDismiss = { showFilterSheet = false },
            onReset = { draft = MessageFilterQuery() },
            onApply = {
                viewModel.setMessageFilter(draft)
                showFilterSheet = false
            },
        ) {
            TazhadDropdownField<String?>(
                label = "فروشگاه",
                selectedLabel = selectedStoreLabel,
                options = storeOptions,
                onSelect = { draft = draft.copy(storeId = it.value) },
                leadingIcon = Icons.Rounded.Storefront,
            )
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                TazhadTextField(
                    value = draft.fromJalali,
                    onValueChange = { draft = draft.copy(fromJalali = it) },
                    label = "از تاریخ شمسی",
                    placeholder = "1405/10/01",
                    ltrInput = true,
                    modifier = Modifier.weight(1f),
                )
                TazhadTextField(
                    value = draft.toJalali,
                    onValueChange = { draft = draft.copy(toJalali = it) },
                    label = "تا تاریخ شمسی",
                    placeholder = "1405/10/10",
                    ltrInput = true,
                    modifier = Modifier.weight(1f),
                )
            }
            TazhadFilterChip(
                selected = draft.onlyDuplicates,
                label = "فقط پیامک‌های تکراری (مسدودشده)",
                onClick = { draft = draft.copy(onlyDuplicates = !draft.onlyDuplicates) },
            )
        }
    }

    val selected = state.selectedMessage
    if (selected != null) {
        MessageDetailBottomSheet(
            message = selected,
            rawMessage = state.revealedRawMessage?.takeIf { it.id == selected.id },
            state = state,
            onDismiss = { viewModel.selectMessage(null) },
            onRevealRaw = { viewModel.revealRawMessage(selected.id) },
            onConfirmOrder = { orderId -> viewModel.confirmMessageOrder(selected.id, orderId) },
            onIgnore = { reason -> viewModel.ignoreMessage(selected.id, reason) },
            onReplay = { viewModel.replayMessage(selected.id) },
        )
    }
}

@Composable
private fun MessageDetailBottomSheet(
    message: BankMessageItem,
    rawMessage: BankMessageItem?,
    state: OwnerUiState,
    onDismiss: () -> Unit,
    onRevealRaw: () -> Unit,
    onConfirmOrder: (String) -> Unit,
    onIgnore: (String) -> Unit,
    onReplay: () -> Unit,
) {
    SecureScreenEffect(enabled = rawMessage != null)
    var orderIdInput by remember(message.id) { mutableStateOf(message.matchedOrderId.orEmpty()) }
    var ignoreReason by remember(message.id) { mutableStateOf("") }
    var pendingConfirm by remember { mutableStateOf<Pair<String, () -> Unit>?>(null) }
    val canOperate = OwnerAccessPolicy.isAllowed(state.activeRole, OwnerSensitiveAction.CONFIRM_ORDER_MATCH)

    TazhadBottomSheet(
        title = "جزئیات و بررسی پیامک",
        subtitle = "${message.bankNameFa} · ${message.storeCandidateName}",
        onDismiss = onDismiss,
        primaryLabel = if (canOperate) "تأیید تطبیق با سفارش" else null,
        primaryEnabled = orderIdInput.isNotBlank() && !state.actionBusy,
        primaryLoading = state.actionBusy,
        disabledReason = if (canOperate && orderIdInput.isBlank()) "برای تطبیق دستی، شناسه سفارش (مانند ord-4095) را وارد کنید." else null,
        onPrimaryClick = if (canOperate) {
            { pendingConfirm = "تطبیق واریز با سفارش ${PersianFormatters.ltrIsolate(orderIdInput.trim())}" to { onConfirmOrder(orderIdInput.trim()) } }
        } else {
            null
        },
        secondaryLabel = "بستن",
        onSecondaryClick = onDismiss,
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("وضعیت فعلی پردازش", style = MaterialTheme.typography.titleMedium)
            StatusBadge(text = message.status.labelFa, tone = message.status.tone)
        }

        TazhadSectionCard {
            TazhadKeyValueRow("فروشگاه", message.storeCandidateName)
            TazhadKeyValueRow("بانک و فرستنده", "${message.bankNameFa} (${PersianFormatters.ltrIsolate(message.maskedSender)})")
            TazhadKeyValueRow("مبلغ", message.amountRial?.let { PersianFormatters.formatMoney(it, state.currencyMode) } ?: "نامشخص")
            TazhadKeyValueRow("دستگاه رله", message.sourceDeviceName)
            TazhadKeyValueRow("وضعیت یکتاسازی", message.duplicateStatusText ?: "یکتا (تایید شده)")
            TazhadKeyValueRow("سفارش متصل", message.matchedOrderRef ?: "تطبیق‌نشده", showDivider = false)
        }

        TazhadSectionCard {
            TazhadMaskedValueRow(label = "کارت / حساب", maskedValue = message.maskedCardOrAccount, fullValue = null)
            TazhadMaskedValueRow(label = "شناسه یکتاسازی", maskedValue = PersianFormatters.maskSecret(message.dedupeHash), fullValue = null)
            if (rawMessage != null) {
                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                Text("متن کامل دریافتی:", style = MaterialTheme.typography.labelMedium, color = TazhadTheme.colors.warning)
                Text(rawMessage.previewSnippet, style = MaterialTheme.typography.bodySmall)
            } else if (canOperate) {
                OutlinedButton(
                    onClick = onRevealRaw,
                    shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                    modifier = Modifier.fillMaxWidth().height(TazhadSpacing.buttonHeight),
                ) {
                    Icon(Icons.Rounded.Visibility, contentDescription = null, modifier = Modifier.size(TazhadSpacing.iconSm))
                    Spacer(Modifier.width(6.dp))
                    Text("نمایش متن خام پیامک (ممیزی‌شده)", style = MaterialTheme.typography.labelLarge)
                }
            }
        }

        if (message.timeline.isNotEmpty()) {
            TazhadSectionCard {
                Text("مراحل پردازش", style = MaterialTheme.typography.titleMedium)
                TazhadAuditTimeline(steps = message.timeline)
            }
        }

        if (canOperate) {
            TazhadSectionCard {
                Text("بررسی و اقدام دستی", style = MaterialTheme.typography.titleMedium)
                TazhadTextField(
                    value = orderIdInput,
                    onValueChange = { orderIdInput = it },
                    label = "شناسه سفارش (Order ID)",
                    placeholder = "ord-4095",
                    ltrInput = true,
                )
                TazhadTextField(
                    value = ignoreReason,
                    onValueChange = { ignoreReason = it },
                    label = "علت نادیده‌گرفتن (اختیاری)",
                    placeholder = "مثلاً واریز غیرمرتبط",
                )
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(
                        onClick = onReplay,
                        enabled = !state.actionBusy,
                        shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                        modifier = Modifier.weight(1f).height(TazhadSpacing.buttonHeight),
                    ) {
                        Icon(Icons.Rounded.Replay, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("بازپردازش", style = MaterialTheme.typography.labelLarge)
                    }
                    OutlinedButton(
                        onClick = { pendingConfirm = "نادیده‌گرفتن این پیامک" to { onIgnore(ignoreReason) } },
                        enabled = !state.actionBusy,
                        shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = TazhadTheme.colors.danger),
                        modifier = Modifier.weight(1f).height(TazhadSpacing.buttonHeight),
                    ) {
                        Text("نادیده‌گرفتن", style = MaterialTheme.typography.labelLarge)
                    }
                }
            }
        }
    }

    val confirm = pendingConfirm
    if (confirm != null) {
        ConfirmationDialog(
            title = "تأیید عملیات",
            description = "آیا از اجرای «${confirm.first}» اطمینان دارید؟",
            confirmLabel = "تأیید و اجرا",
            onConfirm = {
                val fn = confirm.second
                pendingConfirm = null
                fn()
            },
            onDismiss = { pendingConfirm = null },
        )
    }
}
