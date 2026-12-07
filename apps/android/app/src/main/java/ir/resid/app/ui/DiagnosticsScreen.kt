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
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import ir.resid.app.R
import ir.resid.app.data.db.EventLogEntity
import ir.resid.app.data.net.CryptoUtils
import ir.resid.app.oem.OemGuidance
import ir.resid.app.oem.OemHelper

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

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Text(
                text = "چک‌لیست دسترسی‌ها، پایداری و گزارش رویداد",
                style = MaterialTheme.typography.headlineSmall,
            )
        }

        if (devOverrideActive) {
            item {
                Card(
                    colors = CardDefaults.cardColors(
                        containerColor = MaterialTheme.colorScheme.errorContainer,
                    ),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        modifier = Modifier.padding(14.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(
                            imageVector = Icons.Default.Warning,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.error,
                        )
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                text = "حالت HTTP توسعه‌دهنده فعال است (dev_override)",
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.error,
                            )
                            Text(
                                text = "فقط برای گوشی تست مالک در شبکه محلی (LAN)؛ هرگز در دستگاه فروشگاه استفاده نکنید.",
                                style = MaterialTheme.typography.bodySmall,
                            )
                        }
                    }
                }
            }
        }

        if (serverUrl.isNotBlank()) {
            item {
                Card(modifier = Modifier.fillMaxWidth()) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("نشانی سرور API فعلی", style = MaterialTheme.typography.labelMedium)
                            Text(
                                text = serverUrl,
                                style = MaterialTheme.typography.bodySmall,
                                fontFamily = FontFamily.Monospace,
                            )
                        }
                        OutlinedButton(
                            onClick = {
                                val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
                                cm?.setPrimaryClip(ClipData.newPlainText("Resid API URL", serverUrl))
                                Toast.makeText(context, "نشانی سرور کپی شد", Toast.LENGTH_SHORT).show()
                            },
                        ) {
                            Icon(Icons.Default.ContentCopy, contentDescription = null)
                            Text(" کپی")
                        }
                    }
                }
            }
        }

        // OEM Keep-Alive Guidance Card (D1)
        item {
            Card(
                colors = CardDefaults.cardColors(
                    containerColor = MaterialTheme.colorScheme.tertiaryContainer,
                ),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(
                        text = "بهینه‌سازی پایداری اختصاصی گوشی: ${oemGuidance.vendor.labelFa}",
                        style = MaterialTheme.typography.titleSmall,
                    )
                    Text(
                        text = "مدل شناسایی‌شده: ${oemGuidance.manufacturerRaw} ${oemGuidance.modelRaw}",
                        style = MaterialTheme.typography.labelMedium,
                    )
                    oemGuidance.steps.forEach { stepText ->
                        Text(text = stepText, style = MaterialTheme.typography.bodySmall)
                    }
                    Text(
                        text = oemGuidance.deepLinkVerifiedNote,
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Button(
                        onClick = { OemHelper.openOemSettingsWithFallback(context) },
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 48.dp),
                    ) {
                        Text(oemGuidance.deepLinkLabel)
                    }
                }
            }
        }

        item {
            Card(
                colors = CardDefaults.cardColors(
                    containerColor = MaterialTheme.colorScheme.secondaryContainer,
                ),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(
                        text = "راهنمای مهم اندروید ۱۳ به بالا (نصب مستقیم APK)",
                        style = MaterialTheme.typography.titleSmall,
                    )
                    Text(
                        text = "اگر برنامه را خارج از فروشگاه نصب کرده‌اید، اندروید ۱۳+ دسترسی به اعلان‌ها و پیامک را به‌صورت پیش‌فرض محدود می‌کند. وارد «اطلاعات برنامه» شوید و از منوی سه‌نقطه بالا گزینه «Allow restricted settings» را فعال کنید.",
                        style = MaterialTheme.typography.bodySmall,
                    )
                    OutlinedButton(
                        onClick = { OemHelper.openAppDetailsFallback(context) },
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 48.dp),
                    ) {
                        Text("باز کردن صفحه اطلاعات برنامه")
                    }
                }
            }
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
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = "لاگ رویدادهای داخلی (${CryptoUtils.toPersianDigits(eventLogs.size.toString())} / ۵۰۰)",
                            style = MaterialTheme.typography.titleSmall,
                        )
                        OutlinedButton(onClick = { onExportLogs(logFilter) }) {
                            Icon(Icons.Default.Share, contentDescription = null)
                            Text(" ارسال فایل لاگ")
                        }
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf(
                            null to "همه",
                            "INFO" to "INFO",
                            "WARN" to "WARN",
                            "ERROR" to "ERROR",
                        ).forEach { (level, labelText) ->
                            FilterChip(
                                selected = logFilter == level,
                                onClick = { logFilter = level },
                                label = { Text(labelText) },
                            )
                        }
                    }
                }
            }
        }

        if (filteredLogs.isEmpty()) {
            item {
                Card(modifier = Modifier.fillMaxWidth()) {
                    Text(
                        text = "هنوز رویدادی با این فیلتر ثبت نشده است.",
                        modifier = Modifier.padding(14.dp),
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
            }
        } else {
            items(filteredLogs, key = { it.id }) { entry ->
                val isError = entry.level == "ERROR"
                val isWarn = entry.level == "WARN"
                Card(
                    colors = CardDefaults.cardColors(
                        containerColor = when {
                            isError -> MaterialTheme.colorScheme.errorContainer
                            isWarn -> MaterialTheme.colorScheme.secondaryContainer
                            else -> MaterialTheme.colorScheme.surface
                        },
                    ),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        modifier = Modifier.padding(10.dp),
                        verticalArrangement = Arrangement.spacedBy(2.dp),
                    ) {
                        Text(
                            text = "[${entry.level}] ${entry.category} • ${CryptoUtils.formatRelativeSecondsFa(entry.tsMs)}",
                            style = MaterialTheme.typography.labelMedium,
                            color = if (isError) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary,
                        )
                        Text(text = entry.message, style = MaterialTheme.typography.bodySmall)
                        if (!entry.detail.isNullOrBlank()) {
                            Text(
                                text = entry.detail,
                                style = MaterialTheme.typography.labelSmall,
                                fontFamily = FontFamily.Monospace,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }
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

    Card(modifier = Modifier.fillMaxWidth()) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Icon(
                    imageVector = if (ok) Icons.Default.CheckCircle else Icons.Default.Warning,
                    contentDescription = statusDescription,
                    tint = if (ok) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error,
                )
                Text(
                    text = title,
                    color = if (ok) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error,
                    style = MaterialTheme.typography.titleSmall,
                )
            }
            Text(text = description, style = MaterialTheme.typography.bodySmall)
            if (!ok) {
                Button(
                    onClick = onAction,
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 48.dp),
                ) {
                    Text(actionLabel)
                }
            }
        }
    }
}
