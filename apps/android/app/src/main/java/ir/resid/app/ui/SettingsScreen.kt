package ir.resid.app.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CloudQueue
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.LinkOff
import androidx.compose.material.icons.rounded.PowerSettingsNew
import androidx.compose.material.icons.rounded.SystemUpdate
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.unit.dp
import ir.resid.app.BuildConfig
import ir.resid.app.data.net.UrlPolicy

@Composable
fun SettingsScreen(
    uiState: RelayUiState,
    onSaveSettings: (baseUrl: String, label: String, devOverrideEnabled: Boolean, devOverrideCode: String) -> Unit,
    onTestConnection: (baseUrl: String, devOverrideEnabled: Boolean, devOverrideCode: String) -> Unit,
    onCheckUpdates: () -> Unit,
    onStartService: () -> Unit,
    onUnpair: () -> Unit,
) {
    val context = LocalContext.current
    val defaultUrl = if (BuildConfig.ALLOW_CLEARTEXT) "http://10.0.2.2:3001" else "https://"
    var serverUrl by remember { mutableStateOf(uiState.config?.baseUrl ?: defaultUrl) }
    var deviceLabel by remember { mutableStateOf(uiState.deviceLabel) }
    var devOverrideEnabled by remember { mutableStateOf(uiState.config?.devOverrideEnabled == true) }
    var devOverrideCode by remember { mutableStateOf(uiState.config?.devOverrideCode ?: "") }
    var confirmUnpair by remember { mutableStateOf(false) }

    val urlValidation = UrlPolicy.validate(
        rawUrl = serverUrl,
        allowCleartextBuild = BuildConfig.ALLOW_CLEARTEXT,
        devOverrideEnabled = devOverrideEnabled,
        devOverrideCode = devOverrideCode,
    )
    val releaseHttpsViolation = serverUrl.trim().isNotEmpty() && !urlValidation.allowed
    val ltrTextStyle = LocalTextStyle.current.copy(
        textDirection = TextDirection.Ltr,
        textAlign = TextAlign.Left,
    )

    LaunchedEffect(
        uiState.config?.baseUrl,
        uiState.deviceLabel,
        uiState.config?.devOverrideEnabled,
        uiState.config?.devOverrideCode,
    ) {
        if (!uiState.config?.baseUrl.isNullOrBlank()) {
            serverUrl = uiState.config?.baseUrl ?: serverUrl
        }
        deviceLabel = uiState.deviceLabel
        if (uiState.config != null) {
            devOverrideEnabled = uiState.config.devOverrideEnabled
            if (!uiState.config.devOverrideCode.isNullOrBlank()) {
                devOverrideCode = uiState.config.devOverrideCode
            }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(
                text = "تنظیمات سیستم و حساب دستگاه",
                style = MaterialTheme.typography.headlineSmall,
                color = MaterialTheme.colorScheme.onSurface,
            )
            ResidStatusPill(
                text = if (BuildConfig.ALLOW_CLEARTEXT) "Debug" else "HTTPS",
                tone = if (BuildConfig.ALLOW_CLEARTEXT) ResidStatusTone.Warning else ResidStatusTone.Success,
                showDot = false,
            )
        }

        // Category 1: Server Connection & Identity
        ResidSectionCard {
            ResidSectionHeader(
                title = "1. اتصال سرور و هویت دستگاه",
                subtitle = "نشانی API پنل و برچسب نمایشی گوشی",
                icon = Icons.Rounded.CloudQueue,
                iconTone = ResidStatusTone.Info,
            )

            OutlinedTextField(
                value = serverUrl,
                onValueChange = { serverUrl = it },
                label = { Text("نشانی سرور API") },
                trailingIcon = {
                    if (serverUrl.isNotBlank()) {
                        IconButton(
                            onClick = {
                                val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
                                cm?.setPrimaryClip(ClipData.newPlainText("Resid API URL", serverUrl))
                                Toast.makeText(context, "نشانی سرور کپی شد", Toast.LENGTH_SHORT).show()
                            },
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.ContentCopy,
                                contentDescription = "کپی نشانی سرور",
                                modifier = Modifier.size(18.dp),
                            )
                        }
                    }
                },
                textStyle = ltrTextStyle,
                shape = RoundedCornerShape(14.dp),
                isError = releaseHttpsViolation,
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )

            if (releaseHttpsViolation) {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = ResidTheme.colors.dangerContainer,
                    border = BorderStroke(1.dp, ResidTheme.colors.dangerBorder),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = urlValidation.reasonFa ?: "در نسخه نهایی فقط نشانی امن https:// مجاز است.",
                        color = ResidTheme.colors.onDangerContainer,
                        style = MaterialTheme.typography.bodySmall,
                        modifier = Modifier.padding(10.dp),
                    )
                }
            }

            OutlinedTextField(
                value = deviceLabel,
                onValueChange = { deviceLabel = it },
                label = { Text("نام نمایشی دستگاه") },
                shape = RoundedCornerShape(14.dp),
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )

            if (uiState.config?.isPaired == true) {
                ResidKeyValueRow(
                    label = "شناسه دستگاه (Device ID)",
                    value = uiState.config.deviceId ?: "—",
                    isLtrValue = true,
                    monospace = true,
                )
            }

            if (!BuildConfig.ALLOW_CLEARTEXT) {
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = ResidTheme.colors.warningContainer,
                    border = BorderStroke(1.dp, ResidTheme.colors.warningBorder),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Text(
                            text = "حالت توسعه‌دهنده مالک (فقط تست LAN — هرگز روی گوشی فروشگاه فعال نشود)",
                            color = ResidTheme.colors.onWarningContainer,
                            style = MaterialTheme.typography.labelMedium,
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Text(
                                text = "فعال‌سازی http:// برای IP شبکه محلی",
                                style = MaterialTheme.typography.bodySmall,
                                color = ResidTheme.colors.onWarningContainer,
                            )
                            Switch(
                                checked = devOverrideEnabled,
                                onCheckedChange = { devOverrideEnabled = it },
                            )
                        }
                        if (devOverrideEnabled) {
                            OutlinedTextField(
                                value = devOverrideCode,
                                onValueChange = { devOverrideCode = it.trim().take(32) },
                                label = { Text("کد 32 کاراکتری پنل ادمین") },
                                textStyle = ltrTextStyle.copy(fontFamily = FontFamily.Monospace),
                                shape = RoundedCornerShape(12.dp),
                                singleLine = true,
                                isError = devOverrideCode.isNotEmpty() && !UrlPolicy.isValidOverrideCode(devOverrideCode),
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Button(
                    onClick = { onSaveSettings(serverUrl, deviceLabel, devOverrideEnabled, devOverrideCode) },
                    enabled = !releaseHttpsViolation,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .weight(1f)
                        .heightIn(min = 48.dp),
                ) {
                    Text("ذخیره تنظیمات")
                }
                OutlinedButton(
                    onClick = { onTestConnection(serverUrl, devOverrideEnabled, devOverrideCode) },
                    enabled = !uiState.connectionTest.testing && !releaseHttpsViolation,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .weight(1f)
                        .heightIn(min = 48.dp),
                ) {
                    if (uiState.connectionTest.testing) {
                        CircularProgressIndicator(
                            strokeWidth = 2.dp,
                            modifier = Modifier.size(18.dp),
                        )
                    } else {
                        Text("آزمایش اتصال")
                    }
                }
            }

            uiState.connectionTest.message?.let { msg ->
                val ok = uiState.connectionTest.ok == true
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = if (ok) ResidTheme.colors.successContainer else ResidTheme.colors.dangerContainer,
                    border = BorderStroke(
                        width = 1.dp,
                        color = if (ok) ResidTheme.colors.successBorder else ResidTheme.colors.dangerBorder,
                    ),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = msg,
                        color = if (ok) ResidTheme.colors.onSuccessContainer else ResidTheme.colors.onDangerContainer,
                        style = MaterialTheme.typography.bodySmall,
                        modifier = Modifier.padding(10.dp),
                    )
                }
            }
        }

        // Category 2: App Version, Self-Update & Background Service
        ResidSectionCard {
            ResidSectionHeader(
                title = "2. بروزرسانی و سرویس پس‌زمینه",
                subtitle = "نسخه نصب‌شده و کنترل موتور همگام‌سازی",
                icon = Icons.Rounded.SystemUpdate,
                iconTone = ResidStatusTone.Success,
            )
            Column {
                ResidKeyValueRow(
                    label = "نسخه نصب‌شده",
                    value = "\u2066${BuildConfig.VERSION_NAME}\u2069 (کد ${BuildConfig.VERSION_CODE})",
                    showDividerBelow = true,
                )
                ResidKeyValueRow(
                    label = "پروفایل امنیتی",
                    value = if (BuildConfig.ALLOW_CLEARTEXT) "نسخه آزمایشی Debug" else "نسخه نهایی HTTPS-Only",
                    showDividerBelow = false,
                )
            }
            OutlinedButton(
                onClick = onCheckUpdates,
                enabled = uiState.updateUiState !is UpdateUiState.Checking && uiState.config?.isPaired == true,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 48.dp),
            ) {
                Text(
                    if (uiState.updateUiState is UpdateUiState.Checking) "در حال بررسی..." else "بررسی نسخه جدید",
                )
            }
            if (uiState.updateUiState is UpdateUiState.UpToDate && uiState.updateUiState.manualNotice) {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = ResidTheme.colors.successContainer,
                    border = BorderStroke(1.dp, ResidTheme.colors.successBorder),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = "برنامه به‌روز است و نسخه جدیدتری منتشر نشده است.",
                        color = ResidTheme.colors.onSuccessContainer,
                        style = MaterialTheme.typography.bodySmall,
                        modifier = Modifier.padding(10.dp),
                    )
                }
            }
            OutlinedButton(
                onClick = onStartService,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 48.dp),
            ) {
                Icon(
                    imageVector = Icons.Rounded.PowerSettingsNew,
                    contentDescription = null,
                    modifier = Modifier.size(18.dp),
                )
                Spacer(Modifier.width(8.dp))
                Text("شروع مجدد سرویس پس‌زمینه")
            }
        }

        // Category 3: Security & Unpairing
        if (uiState.config?.isPaired == true) {
            ResidSectionCard(
                containerColor = ResidTheme.colors.dangerContainer.copy(alpha = 0.25f),
                borderColor = ResidTheme.colors.dangerBorder,
            ) {
                ResidSectionHeader(
                    title = "3. امنیت و لغو اتصال",
                    subtitle = "پاک‌کردن کلید جفت‌سازی از این گوشی",
                    icon = Icons.Rounded.LinkOff,
                    iconTone = ResidStatusTone.Danger,
                )
                OutlinedButton(
                    onClick = { confirmUnpair = true },
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, ResidTheme.colors.dangerBorder),
                    colors = ButtonDefaults.outlinedButtonColors(
                        contentColor = MaterialTheme.colorScheme.error,
                    ),
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 48.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.LinkOff,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp),
                    )
                    Spacer(Modifier.width(8.dp))
                    Text("لغو اتصال دستگاه")
                }
            }
        }
    }

    if (confirmUnpair) {
        ResidRtlDialog(
            onDismissRequest = { confirmUnpair = false },
            title = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    ResidStatusPill(text = "اقدام حساس", tone = ResidStatusTone.Danger)
                    Text("لغو اتصال گوشی", style = MaterialTheme.typography.titleMedium)
                }
            },
            text = {
                Text(
                    text = "آیا مطمئن هستید؟ کلید امنیتی این گوشی پاک می‌شود و برای ادامه باید کد جفت‌سازی جدید دریافت کنید.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        confirmUnpair = false
                        onUnpair()
                    },
                    shape = RoundedCornerShape(12.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = MaterialTheme.colorScheme.error,
                        contentColor = MaterialTheme.colorScheme.onError,
                    ),
                ) {
                    Text("بله، لغو شود")
                }
            },
            dismissButton = {
                TextButton(onClick = { confirmUnpair = false }) {
                    Text("انصراف")
                }
            },
        )
    }
}
