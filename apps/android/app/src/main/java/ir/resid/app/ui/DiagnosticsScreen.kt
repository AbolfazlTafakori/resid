package ir.resid.app.ui

import android.Manifest
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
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
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Cloud
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.PhoneAndroid
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material.icons.rounded.Terminal
import androidx.compose.material.icons.rounded.WarningAmber
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import ir.resid.app.R
import ir.resid.app.data.db.EventLogEntity
import ir.resid.app.data.net.CryptoUtils
import ir.resid.app.oem.OemGuidance
import ir.resid.app.oem.OemHelper

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun DiagnosticsScreen(
    diagnostics: DiagnosticsState,
    oemGuidance: OemGuidance,
    eventLogs: List<EventLogEntity>,
    serverUrl: String,
    devOverrideActive: Boolean,
    onRefresh: () -> Unit,
    onExportLogs: (levelFilter: String?) -> Unit,
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    var logFilter by remember { mutableStateOf<String?>(null) }

    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                onRefresh()
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    val smsLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { onRefresh() }

    val notifPermLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { onRefresh() }

    val filteredLogs = remember(eventLogs, logFilter) {
        eventLogs.filter { logFilter == null || it.level == logFilter }.take(100)
    }

    val readyCount = listOf(
        diagnostics.receiveSmsGranted,
        diagnostics.notificationListenerEnabled,
        diagnostics.ignoringBatteryOptimizations,
        diagnostics.exactAlarmAllowed,
        Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || diagnostics.postNotifsGranted,
    ).count { it }
    val totalChecks = 5

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text(
                    text = "سلامت، مجوزها و گزارش رویداد",
                    style = MaterialTheme.typography.headlineSmall,
                    color = MaterialTheme.colorScheme.onSurface,
                    modifier = Modifier.weight(1f),
                )
                Spacer(Modifier.width(8.dp))
                ResidStatusPill(
                    text = "${CryptoUtils.toPersianDigits(readyCount.toString())} از ${CryptoUtils.toPersianDigits(totalChecks.toString())} آماده",
                    tone = if (readyCount == totalChecks) ResidStatusTone.Success else ResidStatusTone.Warning,
                )
            }
        }

        if (devOverrideActive) {
            item {
                ResidHeroBanner(
                    title = "حالت HTTP توسعه‌دهنده فعال است (dev_override)",
                    subtitle = "فقط برای گوشی تست مالک در شبکه محلی (LAN)؛ هرگز در دستگاه فروشگاه استفاده نکنید.",
                    tone = ResidStatusTone.Danger,
                    icon = Icons.Rounded.WarningAmber,
                    trailingPillText = "تست محلی",
                )
            }
        }

        if (serverUrl.isNotBlank()) {
            item {
                ResidSectionCard(contentPadding = PaddingValues(14.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Row(
                            modifier = Modifier.weight(1f),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = ResidTheme.colors.infoContainer,
                                border = BorderStroke(1.dp, ResidTheme.colors.infoBorder),
                                modifier = Modifier.size(34.dp),
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(
                                        imageVector = Icons.Rounded.Cloud,
                                        contentDescription = null,
                                        tint = ResidTheme.colors.info,
                                        modifier = Modifier.size(18.dp),
                                    )
                                }
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "نشانی سرور API فعلی",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                                CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                                    Text(
                                        text = serverUrl,
                                        style = MaterialTheme.typography.bodySmall,
                                        fontFamily = FontFamily.Monospace,
                                        color = MaterialTheme.colorScheme.onSurface,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                            }
                        }
                        Spacer(Modifier.width(8.dp))
                        OutlinedButton(
                            onClick = {
                                val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
                                cm?.setPrimaryClip(ClipData.newPlainText("Resid API URL", serverUrl))
                                Toast.makeText(context, "نشانی سرور کپی شد", Toast.LENGTH_SHORT).show()
                            },
                            shape = RoundedCornerShape(10.dp),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.ContentCopy,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp),
                            )
                            Spacer(Modifier.width(6.dp))
                            Text("کپی")
                        }
                    }
                }
            }
        }

        // OEM Keep-Alive Guidance Card (D1)
        item {
            ResidSectionCard {
                ResidSectionHeader(
                    title = "بهینه‌سازی پایداری اختصاصی: ${oemGuidance.vendor.labelFa}",
                    subtitle = "${oemGuidance.manufacturerRaw} ${oemGuidance.modelRaw}",
                    icon = Icons.Rounded.PhoneAndroid,
                    iconTone = ResidStatusTone.Warning,
                )

                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    oemGuidance.steps.forEachIndexed { idx, stepText ->
                        Row(
                            verticalAlignment = Alignment.Top,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Box(
                                modifier = Modifier
                                    .padding(top = 2.dp)
                                    .size(20.dp)
                                    .clip(CircleShape)
                                    .background(ResidTheme.colors.warningContainer),
                                contentAlignment = Alignment.Center,
                            ) {
                                Text(
                                    text = CryptoUtils.toPersianDigits((idx + 1).toString()),
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = ResidTheme.colors.onWarningContainer,
                                )
                            }
                            Text(
                                text = stepText,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurface,
                                modifier = Modifier.weight(1f),
                            )
                        }
                    }
                }

                Text(
                    text = oemGuidance.deepLinkVerifiedNote,
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )

                Button(
                    onClick = { OemHelper.openOemSettingsWithFallback(context) },
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 48.dp),
                ) {
                    Text(oemGuidance.deepLinkLabel)
                }
            }
        }

        item {
            ResidHeroBanner(
                title = "راهنمای مهم اندروید ۱۳ به بالا (نصب مستقیم APK)",
                subtitle = "اگر برنامه را خارج از فروشگاه نصب کرده‌اید، اندروید ۱۳+ دسترسی به اعلان‌ها و پیامک را به‌صورت پیش‌فرض محدود می‌کند. وارد «اطلاعات برنامه» شوید و از منوی سه‌نقطه بالا گزینه «Allow restricted settings» را فعال کنید.",
                tone = ResidStatusTone.Info,
                icon = Icons.Rounded.Info,
                footer = {
                    OutlinedButton(
                        onClick = { OemHelper.openAppDetailsFallback(context) },
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 46.dp),
                    ) {
                        Text("باز کردن صفحه اطلاعات برنامه")
                    }
                },
            )
        }

        item {
            DiagnosticItemCard(
                title = "دسترسی دریافت پیامک (RECEIVE_SMS)",
                ok = diagnostics.receiveSmsGranted,
                description = "فقط پیامک‌های جدید هنگام دریافت خوانده می‌شوند و برنامه دسترسی READ_SMS ندارد.",
                actionLabel = "اعطای دسترسی پیامک",
                onAction = { smsLauncher.launch(Manifest.permission.RECEIVE_SMS) },
            )
        }

        item {
            DiagnosticItemCard(
                title = "دسترسی خواندن اعلان‌های بانکی (Notification Listener)",
                ok = diagnostics.notificationListenerEnabled,
                description = "برای دریافت اعلان اپلیکیشن‌های بانکی مانند بلوبانک و همراه‌بانک ضروری است.",
                actionLabel = "باز کردن تنظیمات دسترسی اعلان‌ها",
                onAction = {
                    context.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
                },
            )
        }

        item {
            DiagnosticItemCard(
                title = "معافیت از بهینه‌سازی باتری (Doze / Battery)",
                ok = diagnostics.ignoringBatteryOptimizations,
                description = "جلوگیری از توقف سرویس رله در پس‌زمینه توسط سیستم‌عامل.",
                actionLabel = "غیرفعال‌سازی محدودیت باتری",
                onAction = {
                    val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                        data = Uri.parse("package:${context.packageName}")
                    }
                    context.startActivity(intent)
                },
            )
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            item {
                DiagnosticItemCard(
                    title = "مجوز نمایش اعلان سرویس (POST_NOTIFICATIONS)",
                    ok = diagnostics.postNotifsGranted,
                    description = "برای نمایش اعلان بی‌صدا و پایدار سرویس رله در نوار وضعیت.",
                    actionLabel = "اعطای مجوز اعلان",
                    onAction = { notifPermLauncher.launch(Manifest.permission.POST_NOTIFICATIONS) },
                )
            }
        }

        item {
            DiagnosticItemCard(
                title = "مجوز زمان‌بندی دقیق (Exact Alarm)",
                ok = diagnostics.exactAlarmAllowed,
                description = "اطمینان از ارسال منظم ضربان قلب ۹۰ ثانیه‌ای.",
                actionLabel = "تنظیم مجوز Exact Alarm",
                onAction = {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        val intent = Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
                            data = Uri.parse("package:${context.packageName}")
                        }
                        context.startActivity(intent)
                    }
                },
            )
        }

        // In-App Ring Buffer Event Log Viewer (D4)
        item {
            ResidSectionCard {
                ResidSectionHeader(
                    title = "لاگ رویدادهای داخلی (${CryptoUtils.toPersianDigits(eventLogs.size.toString())} / ۵۰۰)",
                    subtitle = "ثبت رخدادهای پایش، همگام‌سازی و سیم‌کارت",
                    icon = Icons.Rounded.Terminal,
                    iconTone = ResidStatusTone.Neutral,
                    trailing = {
                        OutlinedButton(
                            onClick = { onExportLogs(logFilter) },
                            shape = RoundedCornerShape(10.dp),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Share,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp),
                            )
                            Spacer(Modifier.width(6.dp))
                            Text("خروجی لاگ")
                        }
                    },
                )

                val chipColors = FilterChipDefaults.filterChipColors(
                    selectedContainerColor = MaterialTheme.colorScheme.primaryContainer,
                    selectedLabelColor = MaterialTheme.colorScheme.onPrimaryContainer,
                )
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    listOf(
                        null to "همه",
                        "INFO" to "INFO",
                        "WARN" to "WARN",
                        "ERROR" to "ERROR",
                    ).forEach { (level, labelText) ->
                        FilterChip(
                            selected = logFilter == level,
                            onClick = { logFilter = level },
                            colors = chipColors,
                            label = { Text(labelText) },
                        )
                    }
                }
            }
        }

        if (filteredLogs.isEmpty()) {
            item {
                ResidSectionCard(
                    containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
                ) {
                    Text(
                        text = "هنوز رویدادی با این فیلتر ثبت نشده است.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        } else {
            items(filteredLogs, key = { it.id }) { entry ->
                EventLogCard(entry = entry)
            }
        }
    }
}

@Composable
private fun DiagnosticItemCard(
    title: String,
    ok: Boolean,
    description: String,
    actionLabel: String,
    onAction: () -> Unit,
) {
    val statusDescription = if (ok) {
        stringResource(R.string.cd_permission_ok)
    } else {
        stringResource(R.string.cd_permission_missing)
    }
    val tone = if (ok) ResidStatusTone.Success else ResidStatusTone.Danger
    val accent = toneAccentColor(tone)
    val badgeBg = if (ok) ResidTheme.colors.successContainer else ResidTheme.colors.dangerContainer
    val badgeBorder = if (ok) ResidTheme.colors.successBorder else ResidTheme.colors.dangerBorder

    ResidSectionCard(contentPadding = PaddingValues(14.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Surface(
                shape = RoundedCornerShape(10.dp),
                color = badgeBg,
                border = BorderStroke(1.dp, badgeBorder),
                modifier = Modifier.size(34.dp),
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        imageVector = if (ok) Icons.Rounded.CheckCircle else Icons.Rounded.WarningAmber,
                        contentDescription = statusDescription,
                        tint = accent,
                        modifier = Modifier.size(18.dp),
                    )
                }
            }
            Text(
                text = title,
                color = MaterialTheme.colorScheme.onSurface,
                style = MaterialTheme.typography.titleSmall,
                modifier = Modifier.weight(1f),
            )
            ResidStatusPill(
                text = if (ok) "فعال" else "نیازمند تنظیم",
                tone = tone,
                showDot = false,
            )
        }
        Text(
            text = description,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (!ok) {
            Button(
                onClick = onAction,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 46.dp),
            ) {
                Text(actionLabel)
            }
        }
    }
}

@Composable
private fun EventLogCard(entry: EventLogEntity) {
    val (tone, bgColor, borderColor) = when (entry.level) {
        "ERROR" -> Triple(
            ResidStatusTone.Danger,
            ResidTheme.colors.dangerContainer.copy(alpha = 0.45f),
            ResidTheme.colors.dangerBorder,
        )
        "WARN" -> Triple(
            ResidStatusTone.Warning,
            ResidTheme.colors.warningContainer.copy(alpha = 0.45f),
            ResidTheme.colors.warningBorder,
        )
        else -> Triple(
            ResidStatusTone.Info,
            MaterialTheme.colorScheme.surface,
            MaterialTheme.colorScheme.outlineVariant,
        )
    }

    ResidSectionCard(
        containerColor = bgColor,
        borderColor = borderColor,
        contentPadding = PaddingValues(12.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.weight(1f),
            ) {
                ResidStatusPill(text = entry.level, tone = tone, showDot = false)
                Text(
                    text = entry.category,
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Text(
                text = CryptoUtils.formatRelativeSecondsFa(entry.tsMs),
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        Text(
            text = entry.message,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurface,
        )
        if (!entry.detail.isNullOrBlank()) {
            Surface(
                shape = RoundedCornerShape(10.dp),
                color = MaterialTheme.colorScheme.surfaceContainerLow,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                modifier = Modifier.fillMaxWidth(),
            ) {
                CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                    Text(
                        text = entry.detail,
                        style = MaterialTheme.typography.labelSmall,
                        fontFamily = FontFamily.Monospace,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(8.dp),
                    )
                }
            }
        }
    }
}
