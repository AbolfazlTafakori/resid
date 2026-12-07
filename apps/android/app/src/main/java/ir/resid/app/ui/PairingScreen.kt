package ir.resid.app.ui

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.BatteryChargingFull
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.NotificationsActive
import androidx.compose.material.icons.filled.Security
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import ir.resid.app.BuildConfig
import ir.resid.app.data.net.CryptoUtils
import ir.resid.app.data.net.UrlPolicy

@Composable
fun PairingScreen(
    uiState: RelayUiState,
    diagnostics: DiagnosticsState,
    onPair: (baseUrl: String, code: String, label: String, devOverrideEnabled: Boolean, devOverrideCode: String) -> Unit,
    onStepChange: (Int) -> Unit,
    onFinishOnboarding: () -> Unit,
    onRefreshDiagnostics: () -> Unit,
    onOpenDiagnostics: () -> Unit,
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current

    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                onRefreshDiagnostics()
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    val smsLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { onRefreshDiagnostics() }

    val defaultBaseUrl = if (BuildConfig.ALLOW_CLEARTEXT) "http://10.0.2.2:3001" else "https://"
    val step = uiState.onboardingWizardStep.coerceIn(1, 4)
    var baseUrl by remember { mutableStateOf(uiState.config?.baseUrl ?: defaultBaseUrl) }
    var pairingCode by remember { mutableStateOf("") }
    var label by remember { mutableStateOf(uiState.deviceLabel.ifEmpty { "گوشی صندوق" }) }
    var devOverrideExpanded by remember { mutableStateOf(uiState.config?.devOverrideEnabled == true) }
    var devOverrideEnabled by remember { mutableStateOf(uiState.config?.devOverrideEnabled == true) }
    var devOverrideCode by remember { mutableStateOf(uiState.config?.devOverrideCode ?: "") }
    var autoSubmittedCode by remember { mutableStateOf("") }
    val urlValidation = UrlPolicy.validate(
        rawUrl = baseUrl,
        allowCleartextBuild = BuildConfig.ALLOW_CLEARTEXT,
        devOverrideEnabled = devOverrideEnabled,
        devOverrideCode = devOverrideCode,
    )
    val releaseHttpsViolation = baseUrl.trim().isNotEmpty() && !urlValidation.allowed

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(
                text = "راه‌اندازی گوشی رله رسید",
                style = MaterialTheme.typography.headlineSmall,
            )
            Text(
                text = "مرحله ${CryptoUtils.toPersianDigits(step.toString())} از ۴",
                style = MaterialTheme.typography.labelLarge,
                color = MaterialTheme.colorScheme.primary,
            )
            LinearProgressIndicator(
                progress = { step / 4f },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(6.dp),
            )
        }

        when (step) {
            1 -> {
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Icon(Icons.Default.Security, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                            Text("۱. جفت‌سازی با پنل مدیریت", style = MaterialTheme.typography.titleMedium)
                        }
                        Text(
                            text = "کد ۸ رقمی یک‌بارمصرف نمایش‌داده‌شده در پنل ادمین را وارد کنید (اعتبار کد ۱۰ دقیقه است و فقط یک بار نمایش داده می‌شود).",
                            style = MaterialTheme.typography.bodyMedium,
                        )

                        CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                            OutlinedTextField(
                                value = baseUrl,
                                onValueChange = { baseUrl = it },
                                label = { Text("آدرس سرور API") },
                                isError = releaseHttpsViolation,
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }

                        if (releaseHttpsViolation) {
                            Text(
                                text = urlValidation.reasonFa ?: "در نسخه نهایی فقط آدرس امن https:// مجاز است.",
                                color = MaterialTheme.colorScheme.error,
                                style = MaterialTheme.typography.bodySmall,
                            )
                        }

                        if (!BuildConfig.ALLOW_CLEARTEXT) {
                            TextButton(
                                onClick = { devOverrideExpanded = !devOverrideExpanded },
                            ) {
                                Text(
                                    if (devOverrideExpanded) {
                                        "بستن تنظیمات HTTP توسعه‌دهنده"
                                    } else {
                                        "حالت توسعه‌دهنده مالک (اتصال http:// به IP شبکه محلی)"
                                    },
                                )
                            }

                            if (devOverrideExpanded) {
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
                                            text = "هشدار: فقط گوشی تست مالک — هرگز روی گوشی فروشگاه فعال نشود",
                                            color = MaterialTheme.colorScheme.error,
                                            style = MaterialTheme.typography.labelMedium,
                                        )
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                        ) {
                                            Text(
                                                text = "اجازه اتصال http:// به IP محلی",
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
                        }

                        CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                            OutlinedTextField(
                                value = pairingCode,
                                onValueChange = { raw ->
                                    val digits = CryptoUtils.normalizeInputDigits(raw)
                                        .filter { it.isDigit() }
                                        .take(8)
                                    pairingCode = digits
                                    if (digits.length == 8 && !uiState.isPairing && !releaseHttpsViolation && autoSubmittedCode != digits) {
                                        autoSubmittedCode = digits
                                        onPair(baseUrl, digits, label, devOverrideEnabled, devOverrideCode)
                                    }
                                },
                                label = { Text("کد جفت‌سازی (دقیقاً ۸ رقم)") },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                singleLine = true,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .semantics { contentDescription = "کد جفت‌سازی هشت رقمی" },
                            )
                        }

                        OutlinedTextField(
                            value = label,
                            onValueChange = { label = it },
                            label = { Text("برچسب گوشی (مثلاً گوشی صندوق ۱)") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )

                        if (!uiState.pairingError.isNullOrBlank()) {
                            Text(
                                text = uiState.pairingError,
                                color = MaterialTheme.colorScheme.error,
                                style = MaterialTheme.typography.bodySmall,
                            )
                        }

                        Button(
                            onClick = { onPair(baseUrl, pairingCode, label, devOverrideEnabled, devOverrideCode) },
                            enabled = !uiState.isPairing && pairingCode.length == 8 && !releaseHttpsViolation,
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(min = 48.dp),
                        ) {
                            if (uiState.isPairing) {
                                CircularProgressIndicator(
                                    strokeWidth = 2.dp,
                                    color = MaterialTheme.colorScheme.onPrimary,
                                )
                            } else {
                                Text("اتصال و ادامه")
                            }
                        }
                    }
                }
            }

            2 -> {
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Icon(Icons.Default.NotificationsActive, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                            Text("۲. دسترسی دریافت پیامک و اعلان", style = MaterialTheme.typography.titleMedium)
                        }
                        Text(
                            text = "برای تایید سریع پرداخت‌های کارت‌به‌کارت، برنامه فقط پیامک‌های جدید بانکی هنگام دریافت (RECEIVE_SMS) و اعلان اپلیکیشن‌های بانکی مجاز را به سرور ارسال می‌کند و هرگز به آرشیو پیامک‌ها دسترسی ندارد.",
                            style = MaterialTheme.typography.bodyMedium,
                        )

                        OutlinedButton(
                            onClick = { smsLauncher.launch(Manifest.permission.RECEIVE_SMS) },
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(min = 48.dp),
                        ) {
                            Text(
                                if (diagnostics.receiveSmsGranted) "✓ دسترسی دریافت پیامک فعال شد" else "اعطای دسترسی RECEIVE_SMS",
                            )
                        }

                        OutlinedButton(
                            onClick = {
                                context.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
                            },
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(min = 48.dp),
                        ) {
                            Text(
                                if (diagnostics.notificationListenerEnabled) "✓ دسترسی خواندن اعلان بانکی فعال است" else "باز کردن تنظیمات دسترسی اعلان‌ها",
                            )
                        }

                        Button(
                            onClick = { onStepChange(3) },
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(min = 48.dp),
                        ) {
                            Text("مرحله بعد: تنظیم باتری پس‌زمینه")
                        }
                    }
                }
            }

            3 -> {
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Icon(Icons.Default.BatteryChargingFull, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                            Text("۳. معافیت از بهینه‌سازی باتری", style = MaterialTheme.typography.titleMedium)
                        }
                        Text(
                            text = "برای اینکه سیستم‌عامل اندروید سرویس رله را در زمان قفل‌بودن صفحه متوقف نکند، برنامه را از بهینه‌سازی باتری مستثنی کنید (${uiState.oemGuidance.vendor.labelFa}).",
                            style = MaterialTheme.typography.bodyMedium,
                        )

                        OutlinedButton(
                            onClick = {
                                val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                                    data = Uri.parse("package:${context.packageName}")
                                }
                                context.startActivity(intent)
                            },
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(min = 48.dp),
                        ) {
                            Text(
                                if (diagnostics.ignoringBatteryOptimizations) "✓ معافیت باتری فعال است" else "غیرفعال‌سازی محدودیت باتری",
                            )
                        }

                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                            OutlinedButton(
                                onClick = {
                                    val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                                        data = Uri.parse("package:${context.packageName}")
                                    }
                                    context.startActivity(intent)
                                },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(min = 48.dp),
                            ) {
                                Text("تنظیمات برنامه (Allow restricted settings اندروید ۱۳+)")
                            }
                        }

                        Button(
                            onClick = { onStepChange(4) },
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(min = 48.dp),
                        ) {
                            Text("ادامه و تکمیل راه‌اندازی")
                        }
                    }
                }
            }

            else -> {
                Card(
                    colors = CardDefaults.cardColors(
                        containerColor = MaterialTheme.colorScheme.primaryContainer,
                    ),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Column(
                        modifier = Modifier.padding(20.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Icon(
                                Icons.Default.CheckCircle,
                                contentDescription = "راه‌اندازی تکمیل شد",
                                tint = MaterialTheme.colorScheme.primary,
                            )
                            Text(
                                text = "دستگاه آماده پایش و ارسال پیامک‌ها است",
                                style = MaterialTheme.typography.titleMedium,
                            )
                        }
                        Text(
                            text = "سرویس پس‌زمینه رله با موفقیت فعال شد. تمام پیامک‌ها و اعلان‌های بانکی بدون پردازش محلی، به‌صورت رمزنگاری‌شده برای سرور ارسال می‌شوند.",
                            style = MaterialTheme.typography.bodyMedium,
                        )
                        Button(
                            onClick = onFinishOnboarding,
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(min = 48.dp),
                        ) {
                            Text("ورود به صفحه وضعیت")
                        }
                    }
                }
            }
        }

        OutlinedButton(
            onClick = onOpenDiagnostics,
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 48.dp),
        ) {
            Text("مشاهده چک‌لیست کامل عیب‌یابی")
        }

        Spacer(modifier = Modifier.height(8.dp))
    }
}
