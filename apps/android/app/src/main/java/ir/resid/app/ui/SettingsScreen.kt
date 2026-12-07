package ir.resid.app.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import ir.resid.app.BuildConfig
import ir.resid.app.data.net.CryptoUtils
import ir.resid.app.data.net.UrlPolicy

@Composable
fun SettingsScreen(
    uiState: RelayUiState,
    onSaveSettings: (baseUrl: String, label: String, devOverrideEnabled: Boolean, devOverrideCode: String) -> Unit,
    onTestConnection: (baseUrl: String, devOverrideEnabled: Boolean, devOverrideCode: String) -> Unit,
    onSetWatchedSimSlot: (Int) -> Unit,
    onCheckUpdates: () -> Unit,
    onStartService: () -> Unit,
    onUnpair: () -> Unit,
) {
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
        Text(
            text = "تنظیمات اتصال، دو سیم‌کارت و بروزرسانی",
            style = MaterialTheme.typography.headlineSmall,
        )

        Card(modifier = Modifier.fillMaxWidth()) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                    OutlinedTextField(
                        value = serverUrl,
                        onValueChange = { serverUrl = it },
                        label = { Text("نشانی سرور API") },
                        isError = releaseHttpsViolation,
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }

                if (releaseHttpsViolation) {
                    Text(
                        text = urlValidation.reasonFa ?: "در نسخه نهایی فقط نشانی امن https:// مجاز است.",
                        color = MaterialTheme.colorScheme.error,
                        style = MaterialTheme.typography.bodySmall,
                    )
                }

                OutlinedTextField(
                    value = deviceLabel,
                    onValueChange = { deviceLabel = it },
                    label = { Text("نام نمایشی دستگاه") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )

                if (!BuildConfig.ALLOW_CLEARTEXT) {
                    Card(
                        colors = CardDefaults.cardColors(
                            containerColor = MaterialTheme.colorScheme.tertiaryContainer,
                        ),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            modifier = Modifier.padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Text(
                                text = "حالت توسعه‌دهنده مالک (فقط تست LAN — هرگز روی گوشی فروشگاه فعال نشود)",
                                color = MaterialTheme.colorScheme.error,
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
                                )
                                Switch(
                                    checked = devOverrideEnabled,
                                    onCheckedChange = { devOverrideEnabled = it },
                                )
                            }
                            if (devOverrideEnabled) {
                                CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                                    OutlinedTextField(
                                        value = devOverrideCode,
                                        onValueChange = { devOverrideCode = it.trim().take(32) },
                                        label = { Text("کد ۳۲ کاراکتری پنل ادمین") },
                                        singleLine = true,
                                        isError = devOverrideCode.isNotEmpty() && !UrlPolicy.isValidOverrideCode(devOverrideCode),
                                        modifier = Modifier.fillMaxWidth(),
                                    )
                                }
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
                        modifier = Modifier
                            .weight(1f)
                            .heightIn(min = 48.dp),
                    ) {
                        Text("ذخیره تنظیمات")
                    }
                    OutlinedButton(
                        onClick = { onTestConnection(serverUrl, devOverrideEnabled, devOverrideCode) },
                        enabled = !uiState.connectionTest.testing && !releaseHttpsViolation,
                        modifier = Modifier
                            .weight(1f)
                            .heightIn(min = 48.dp),
                    ) {
                        if (uiState.connectionTest.testing) {
                            CircularProgressIndicator(strokeWidth = 2.dp)
                        } else {
                            Text("آزمایش اتصال")
                        }
                    }
                }

                uiState.connectionTest.message?.let { msg ->
                    Text(
                        text = msg,
                        color = if (uiState.connectionTest.ok == true) {
                            MaterialTheme.colorScheme.primary
                        } else {
                            MaterialTheme.colorScheme.error
                        },
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
            }
        }

        // Dual-SIM Watch Filter Card (D6)
        Card(modifier = Modifier.fillMaxWidth()) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                val watchedSlot = uiState.config?.watchedSimSlot ?: -1
                Text("فیلتر سیم‌کارت (پشتیبانی دو سیم‌کارت)", style = MaterialTheme.typography.titleSmall)
                Text(
                    text = "تعداد شیار سیم‌کارت شناسایی‌شده: ${CryptoUtils.toPersianDigits(uiState.simCount.toString())} عدد. تمام فیلدهای Intent در لاگ رویداد ثبت می‌شوند.",
                    style = MaterialTheme.typography.bodySmall,
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(
                        selected = watchedSlot == -1,
                        onClick = { onSetWatchedSimSlot(-1) },
                        label = { Text("همه سیم‌کارت‌ها") },
                    )
                    FilterChip(
                        selected = watchedSlot == 0,
                        onClick = { onSetWatchedSimSlot(0) },
                        label = { Text("سیم ۱") },
                    )
                    FilterChip(
                        selected = watchedSlot == 1,
                        onClick = { onSetWatchedSimSlot(1) },
                        label = { Text("سیم ۲") },
                    )
                }
            }
        }

        // App Version & Self-Update Check Card (A6/A7)
        Card(modifier = Modifier.fillMaxWidth()) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text("نسخه برنامه و بروزرسانی خودکار", style = MaterialTheme.typography.titleSmall)
                Text(
                    text = "نسخه نصب‌شده: ${BuildConfig.VERSION_NAME} (کد ${CryptoUtils.toPersianDigits(BuildConfig.VERSION_CODE.toString())}) • ${
                        if (BuildConfig.ALLOW_CLEARTEXT) "نسخه آزمایشی Debug" else "نسخه نهایی HTTPS-Only"
                    }",
                    style = MaterialTheme.typography.bodySmall,
                )
                OutlinedButton(
                    onClick = onCheckUpdates,
                    enabled = uiState.updateUiState !is UpdateUiState.Checking && uiState.config?.isPaired == true,
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 48.dp),
                ) {
                    Text(
                        if (uiState.updateUiState is UpdateUiState.Checking) "در حال بررسی..." else "بررسی نسخه جدید",
                    )
                }
                if (uiState.updateUiState is UpdateUiState.UpToDate && uiState.updateUiState.manualNotice) {
                    Text(
                        text = "برنامه به‌روز است و نسخه جدیدتری منتشر نشده است.",
                        color = MaterialTheme.colorScheme.primary,
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
            }
        }

        Card(modifier = Modifier.fillMaxWidth()) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text("سرویس پس‌زمینه و لغو جفت‌سازی", style = MaterialTheme.typography.titleSmall)
                if (uiState.config?.isPaired == true) {
                    Text(
                        text = "شناسه دستگاه: ${uiState.config.deviceId ?: "—"}",
                        style = MaterialTheme.typography.bodySmall,
                    )
                }

                OutlinedButton(
                    onClick = onStartService,
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 48.dp),
                ) {
                    Text("شروع مجدد سرویس پس‌زمینه")
                }

                if (uiState.config?.isPaired == true) {
                    OutlinedButton(
                        onClick = { confirmUnpair = true },
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 48.dp),
                    ) {
                        Text("لغو اتصال دستگاه", color = MaterialTheme.colorScheme.error)
                    }
                }
            }
        }
    }

    if (confirmUnpair) {
        AlertDialog(
            onDismissRequest = { confirmUnpair = false },
            title = { Text("لغو اتصال گوشی") },
            text = { Text("آیا مطمئن هستید؟ کلید امنیتی این گوشی پاک می‌شود و برای ادامه باید کد جفت‌سازی جدید دریافت کنید.") },
            confirmButton = {
                TextButton(
                    onClick = {
                        confirmUnpair = false
                        onUnpair()
                    },
                ) {
                    Text("بله، لغو شود", color = MaterialTheme.colorScheme.error)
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
