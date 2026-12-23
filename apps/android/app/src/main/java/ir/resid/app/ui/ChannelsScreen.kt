package ir.resid.app.ui

import android.app.Activity
import android.content.Intent
import android.provider.ContactsContract
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AccountBalance
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Contacts
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.FilterAlt
import androidx.compose.material.icons.rounded.MarkChatRead
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.RadioButtonChecked
import androidx.compose.material.icons.rounded.RadioButtonUnchecked
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material.icons.rounded.SimCard
import androidx.compose.material.icons.rounded.Sms
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import ir.resid.app.data.db.AllowedSmsSenderEntity
import ir.resid.app.data.db.SeenSmsSenderEntity
import ir.resid.app.data.net.CryptoUtils
import ir.resid.app.data.sms.BankSmsPreset
import ir.resid.app.data.sms.SmsSenderMatcher

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ChannelsScreen(
    uiState: RelayUiState,
    diagnostics: DiagnosticsState,
    onSetRestrictSms: (Boolean) -> Unit,
    onAddSender: (pattern: String, displayName: String) -> Unit,
    onAddBankPreset: (BankSmsPreset) -> Unit,
    onRemoveSender: (normalizedKey: String) -> Unit,
    onClearSeenSenders: () -> Unit,
    onSetWatchedSimSlot: (Int) -> Unit,
    onOpenPermissions: () -> Unit,
) {
    val context = LocalContext.current
    val restrictToSelected = uiState.config?.restrictSmsToSelected != false
    val watchedSlot = uiState.config?.watchedSimSlot ?: -1

    var showAddDialog by remember { mutableStateOf(false) }
    var customPattern by remember { mutableStateOf("") }
    var customLabel by remember { mutableStateOf("") }

    // Uses system Phone picker with one-time URI read grant (no READ_CONTACTS permission needed)
    val contactPickerLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult(),
    ) { result ->
        if (result.resultCode != Activity.RESULT_OK) return@rememberLauncherForActivityResult
        val uri = result.data?.data ?: return@rememberLauncherForActivityResult
        val picked = runCatching {
            context.contentResolver.query(
                uri,
                arrayOf(
                    ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                    ContactsContract.CommonDataKinds.Phone.NUMBER,
                ),
                null,
                null,
                null,
            )?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val name = cursor.getString(0)?.trim().orEmpty()
                    val number = cursor.getString(1)?.trim().orEmpty()
                    name to number
                } else {
                    null
                }
            }
        }.getOrNull()

        if (picked != null && SmsSenderMatcher.buildStorageKey(picked.second).length >= 3) {
            onAddSender(picked.second, picked.first.ifEmpty { picked.second })
            Toast.makeText(
                context,
                "گفتگوی «${picked.first.ifEmpty { picked.second }}» به فهرست مجاز اضافه شد",
                Toast.LENGTH_SHORT,
            ).show()
        } else {
            Toast.makeText(context, "شماره معتبری از مخاطب دریافت نشد", Toast.LENGTH_SHORT).show()
        }
    }

    val openSmsApp: () -> Unit = {
        val launched = runCatching {
            val intent = Intent.makeMainSelectorActivity(
                Intent.ACTION_MAIN,
                Intent.CATEGORY_APP_MESSAGING,
            ).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        }.isSuccess
        if (!launched) {
            val fallbackLaunched = runCatching {
                val fallback = Intent(Intent.ACTION_MAIN).apply {
                    addCategory(Intent.CATEGORY_APP_MESSAGING)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(fallback)
            }.isSuccess
            if (!fallbackLaunched) {
                Toast.makeText(context, "برنامه پیامک سیستم یافت نشد", Toast.LENGTH_SHORT).show()
            }
        }
    }

    val bannerTone = when {
        !restrictToSelected -> ResidStatusTone.Warning
        uiState.allowedSmsSenders.isEmpty() -> ResidStatusTone.Warning
        else -> ResidStatusTone.Success
    }
    val bannerTitle = when {
        !restrictToSelected -> "حالت پایش عمومی (همه پیامک‌های ورودی جدید)"
        uiState.allowedSmsSenders.isEmpty() -> "حالت انحصاری فعال است (گفتگویی انتخاب نشده)"
        else -> "فیلتر انحصاری فعال برای ${uiState.allowedSmsSenders.size} سرشماره/گفتگو"
    }
    val bannerSubtitle = when {
        !restrictToSelected -> "تمام پیامک‌های ورودی جدید پس از این لحظه به سرور ارسال می‌شوند. برای حفظ حریم خصوصی، حالت «فقط گفتگوهای انتخابی» توصیه می‌شود."
        uiState.allowedSmsSenders.isEmpty() -> "برای جلوگیری از ارسال پیامک‌های متفرقه، فعلاً هیچ پیامکی ارسال نمی‌شود. دست‌کم یک گفتگو یا بانک را از پایین انتخاب کنید."
        else -> "برنامه بدون دسترسی READ_SMS فقط پیامک‌های جدید گفتگوهای تاییدشده زیر را می‌بیند و سایر پیامک‌ها مسدود می‌شوند."
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text(
                    text = "فیلتر گفتگوها و کانال‌های دریافت",
                    style = MaterialTheme.typography.headlineSmall,
                    color = MaterialTheme.colorScheme.onSurface,
                    modifier = Modifier.weight(1f),
                )
                Spacer(Modifier.width(8.dp))
                ResidStatusPill(
                    text = "بدون READ_SMS",
                    tone = ResidStatusTone.Success,
                    showDot = false,
                )
            }
        }

        item {
            ResidHeroBanner(
                title = bannerTitle,
                subtitle = bannerSubtitle,
                tone = bannerTone,
                icon = Icons.Rounded.Shield,
                trailingPillText = if (restrictToSelected) "حریم خصوصی" else "عمومی",
            )
        }

        // Category 1: Privacy Scope Selector
        item {
            ResidSectionCard {
                ResidSectionHeader(
                    title = "1. سطح دسترسی به پیامک‌های ورودی",
                    subtitle = "تاریخچه پیامک‌های قبلی گوشی هرگز خوانده نمی‌شود",
                    icon = Icons.Rounded.FilterAlt,
                    iconTone = ResidStatusTone.Success,
                )

                FilterModeOptionRow(
                    title = "فقط گفتگوها و سرشماره‌های انتخاب‌شده (پیشنهادی)",
                    subtitle = "فقط پیامک‌های جدیدی که از فرستنده‌های مجاز زیر برسند ثبت می‌شوند؛ سایر پیامک‌ها بلافاصله روی گوشی مسدود می‌شوند.",
                    selected = restrictToSelected,
                    onClick = { onSetRestrictSms(true) },
                )

                FilterModeOptionRow(
                    title = "همه پیامک‌های ورودی جدید",
                    subtitle = "مناسب گوشی‌های اختصاصی صندوق بدون پیامک شخصی؛ تمام پیامک‌های دریافتی جدید بررسی می‌شوند.",
                    selected = !restrictToSelected,
                    onClick = { onSetRestrictSms(false) },
                )
            }
        }

        // Category 2: Selected Conversations & Quick Pickers
        item {
            ResidSectionCard {
                ResidSectionHeader(
                    title = "2. انتخاب گفتگوی خاص یا سرشماره بانکی",
                    subtitle = "${uiState.allowedSmsSenders.size} مورد مجاز ثبت شده",
                    icon = Icons.Rounded.MarkChatRead,
                    iconTone = ResidStatusTone.Info,
                )

                Text(
                    text = "به‌دلیل محدودیت امنیتی اندروید بدون دسترسی به کل آرشیو (READ_SMS)، می‌توانید سرشماره یا شماره گفتگوی مورد نظر را از یکی از 3 روش سریع زیر انتخاب کنید:",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Button(
                        onClick = { showAddDialog = true },
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .weight(1f)
                            .heightIn(min = 48.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Add,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp),
                        )
                        Spacer(Modifier.width(6.dp))
                        Text("افزودن / بانک")
                    }

                    OutlinedButton(
                        onClick = {
                            val opened = runCatching {
                                val pickIntent = Intent(
                                    Intent.ACTION_PICK,
                                    ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                                )
                                contactPickerLauncher.launch(pickIntent)
                            }.isSuccess
                            if (!opened) {
                                Toast.makeText(
                                    context,
                                    "انتخابگر مخاطبین در دسترس نیست",
                                    Toast.LENGTH_SHORT,
                                ).show()
                            }
                        },
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .weight(1f)
                            .heightIn(min = 48.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Contacts,
                            contentDescription = null,
                            modifier = Modifier.size(17.dp),
                        )
                        Spacer(Modifier.width(6.dp))
                        Text("مخاطب")
                    }
                }

                OutlinedButton(
                    onClick = openSmsApp,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 48.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Sms,
                        contentDescription = null,
                        modifier = Modifier.size(17.dp),
                    )
                    Spacer(Modifier.width(8.dp))
                    Text("باز کردن لیست پیامک‌های گوشی (برای کپی شماره/سرشماره)")
                }

                if (uiState.allowedSmsSenders.isEmpty()) {
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = MaterialTheme.colorScheme.surfaceContainerLow,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text(
                            text = "هنوز گفتگویی انتخاب نشده است. روی «افزودن / بانک» بزنید یا پس از دریافت اولین پیامک از بانک، آن را از بخش فرستنده‌های دیده‌شده تایید کنید.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(12.dp),
                        )
                    }
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        uiState.allowedSmsSenders.forEach { sender ->
                            AllowedSenderRow(
                                item = sender,
                                onDelete = { onRemoveSender(sender.normalizedKey) },
                            )
                        }
                    }
                }
            }
        }

        // Category 3: Recently Seen Incoming Senders (Discovery without body storage)
        if (uiState.seenSmsSenders.isNotEmpty()) {
            item {
                ResidSectionCard {
                    ResidSectionHeader(
                        title = "3. فرستنده‌های پیامک جدید روی گوشی",
                        subtitle = "بدون ذخیره متن پیامک — فقط برای انتخاب 1-کلیکی گفتگو",
                        icon = Icons.Rounded.CheckCircle,
                        iconTone = ResidStatusTone.Warning,
                        trailing = {
                            TextButton(onClick = onClearSeenSenders) {
                                Text("پاک‌سازی")
                            }
                        },
                    )

                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        uiState.seenSmsSenders.take(10).forEach { seen ->
                            val alreadyAllowed = uiState.allowedSmsSenders.any {
                                SmsSenderMatcher.matchesSingle(seen.sender, it.senderPattern)
                            }
                            SeenSenderRow(
                                item = seen,
                                alreadyAllowed = alreadyAllowed,
                                onAllow = { onAddSender(seen.sender, seen.sender) },
                            )
                        }
                    }
                }
            }
        }

        // Category 4: Dual-SIM Watch Filter
        item {
            ResidSectionCard {
                ResidSectionHeader(
                    title = "فیلتر سیم‌کارت (پشتیبانی دو سیم‌کارت)",
                    subtitle = "تعداد شیار شناسایی‌شده: ${uiState.simCount} عدد",
                    icon = Icons.Rounded.SimCard,
                    iconTone = ResidStatusTone.Success,
                )
                Text(
                    text = "مشخص کنید پیامک‌های بانکی کدام سیم‌کارت پایش شوند.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                val chipColors = FilterChipDefaults.filterChipColors(
                    selectedContainerColor = MaterialTheme.colorScheme.primaryContainer,
                    selectedLabelColor = MaterialTheme.colorScheme.onPrimaryContainer,
                )
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    FilterChip(
                        selected = watchedSlot == -1,
                        onClick = { onSetWatchedSimSlot(-1) },
                        colors = chipColors,
                        label = { Text("همه سیم‌کارت‌ها") },
                    )
                    FilterChip(
                        selected = watchedSlot == 0,
                        onClick = { onSetWatchedSimSlot(0) },
                        colors = chipColors,
                        label = { Text("سیم 1") },
                    )
                    FilterChip(
                        selected = watchedSlot == 1,
                        onClick = { onSetWatchedSimSlot(1) },
                        colors = chipColors,
                        label = { Text("سیم 2") },
                    )
                }
            }
        }

        // Category 5: Notification Listener Bank App Channels
        item {
            ResidSectionCard {
                ResidSectionHeader(
                    title = "کانال اعلان اپلیکیشن‌های بانکی",
                    subtitle = "${uiState.allowedPackages.size} اپلیکیشن بانکی همگام‌سازی‌شده از سرور",
                    icon = Icons.Rounded.NotificationsActive,
                    iconTone = if (diagnostics.notificationListenerEnabled) ResidStatusTone.Success else ResidStatusTone.Warning,
                    trailing = {
                        ResidStatusPill(
                            text = if (diagnostics.notificationListenerEnabled) "فعال" else "غیرفعال",
                            tone = if (diagnostics.notificationListenerEnabled) ResidStatusTone.Success else ResidStatusTone.Warning,
                        )
                    },
                )
                if (!diagnostics.notificationListenerEnabled) {
                    OutlinedButton(
                        onClick = onOpenPermissions,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 48.dp),
                    ) {
                        Text("فعال‌سازی دسترسی اعلان در تب دسترسی‌ها")
                    }
                }
                if (uiState.allowedPackages.isEmpty()) {
                    Text(
                        text = "هنوز پکیج بانکی فعالی دریافت نشده است؛ پس از همگام‌سازی با سرور نمایش داده می‌شوند.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                } else {
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        uiState.allowedPackages.forEach { pkg ->
                            ResidStatusPill(
                                text = pkg,
                                tone = ResidStatusTone.Neutral,
                                showDot = false,
                            )
                        }
                    }
                }
            }
        }
    }

    if (showAddDialog) {
        val ltrTextStyle = LocalTextStyle.current.copy(
            textDirection = TextDirection.Ltr,
            textAlign = TextAlign.Left,
        )
        ResidRtlDialog(
            onDismissRequest = { showAddDialog = false },
            title = {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        text = "افزودن گفتگوی مجاز",
                        style = MaterialTheme.typography.titleMedium,
                    )
                    Text(
                        text = "شماره فرستنده یا سرشماره بانک را وارد کنید یا از بانک‌های آماده زیر انتخاب نمایید.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            },
            text = {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(max = 420.dp)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    OutlinedTextField(
                        value = customPattern,
                        onValueChange = { customPattern = it },
                        label = { Text("شماره یا سرشماره گفتگو") },
                        placeholder = {
                            Text(
                                text = "BankMelli or 09121234567",
                                style = ltrTextStyle.copy(fontFamily = FontFamily.Monospace),
                            )
                        },
                        textStyle = ltrTextStyle.copy(fontFamily = FontFamily.Monospace),
                        shape = RoundedCornerShape(12.dp),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    if (SmsSenderMatcher.isPersonalMobileSender(customPattern)) {
                        PersonalMobileWarning()
                    }
                    OutlinedTextField(
                        value = customLabel,
                        onValueChange = { customLabel = it },
                        label = { Text("نام دلخواه گفتگو (اختیاری)") },
                        shape = RoundedCornerShape(12.dp),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )

                    Text(
                        text = "افزودن سریع سرشماره بانک‌های ایران:",
                        style = MaterialTheme.typography.labelLarge,
                        color = MaterialTheme.colorScheme.onSurface,
                    )
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        SmsSenderMatcher.PRESET_BANKS.forEach { preset ->
                            FilterChip(
                                selected = false,
                                onClick = {
                                    onAddBankPreset(preset)
                                    showAddDialog = false
                                    Toast.makeText(
                                        context,
                                        "${preset.titleFa} اضافه شد",
                                        Toast.LENGTH_SHORT,
                                    ).show()
                                },
                                leadingIcon = {
                                    Icon(
                                        imageVector = Icons.Rounded.AccountBalance,
                                        contentDescription = null,
                                        modifier = Modifier.size(15.dp),
                                    )
                                },
                                label = { Text(preset.titleFa) },
                            )
                        }
                    }
                }
            },
            confirmButton = {
                Button(
                    enabled = SmsSenderMatcher.buildStorageKey(customPattern).length >= 3,
                    onClick = {
                        onAddSender(customPattern, customLabel)
                        customPattern = ""
                        customLabel = ""
                        showAddDialog = false
                    },
                    shape = RoundedCornerShape(12.dp),
                ) {
                    Text("افزودن گفتگو")
                }
            },
            dismissButton = {
                TextButton(onClick = { showAddDialog = false }) {
                    Text("بستن")
                }
            },
        )
    }
}

@Composable
private fun FilterModeOptionRow(
    title: String,
    subtitle: String,
    selected: Boolean,
    onClick: () -> Unit,
) {
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = if (selected) ResidTheme.colors.successContainer else MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(
            width = 1.dp,
            color = if (selected) ResidTheme.colors.successBorder else MaterialTheme.colorScheme.outlineVariant,
        ),
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick),
    ) {
        Row(
            modifier = Modifier.padding(12.dp),
            verticalAlignment = Alignment.Top,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Icon(
                imageVector = if (selected) Icons.Rounded.RadioButtonChecked else Icons.Rounded.RadioButtonUnchecked,
                contentDescription = null,
                tint = if (selected) ResidTheme.colors.success else MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier
                    .padding(top = 2.dp)
                    .size(20.dp),
            )
            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(3.dp),
            ) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleSmall,
                    color = MaterialTheme.colorScheme.onSurface,
                )
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
private fun AllowedSenderRow(
    item: AllowedSmsSenderEntity,
    onDelete: () -> Unit,
) {
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Column(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(2.dp),
                ) {
                    Text(
                        text = item.displayName,
                        style = MaterialTheme.typography.titleSmall,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                        Text(
                            text = item.senderPattern,
                            style = MaterialTheme.typography.labelSmall,
                            fontFamily = FontFamily.Monospace,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
                IconButton(onClick = onDelete) {
                    Icon(
                        imageVector = Icons.Rounded.DeleteOutline,
                        contentDescription = "حذف گفتگو",
                        tint = MaterialTheme.colorScheme.error,
                    )
                }
            }
            if (SmsSenderMatcher.isPersonalMobileSender(item.senderPattern)) {
                PersonalMobileWarning()
            }
        }
    }
}

@Composable
private fun PersonalMobileWarning() {
    ResidToneNote(
        title = "شماره موبایل شخصی است، نه بانک",
        detail = "سرور واریز پیامک‌های این فرستنده را خودکار تأیید نمی‌کند؛ هر مورد باید دستی بررسی شود.",
        tone = ResidStatusTone.Warning,
    )
}

@Composable
private fun SeenSenderRow(
    item: SeenSmsSenderEntity,
    alreadyAllowed: Boolean,
    onAllow: () -> Unit,
) {
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                    Text(
                        text = item.sender,
                        style = MaterialTheme.typography.titleSmall,
                        fontFamily = FontFamily.Monospace,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                Text(
                    text = "${CryptoUtils.formatRelativeSecondsEnFa(item.lastSeenMs)} • مسدودشده: ${item.blockedCount}",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            Spacer(Modifier.width(8.dp))
            if (alreadyAllowed) {
                ResidStatusPill(text = "مجاز", tone = ResidStatusTone.Success)
            } else {
                OutlinedButton(
                    onClick = onAllow,
                    shape = RoundedCornerShape(10.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                ) {
                    Text("افزودن", fontWeight = FontWeight.SemiBold)
                }
            }
        }
    }
}
