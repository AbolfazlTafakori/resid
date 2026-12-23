package ir.resid.app.ui

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.BarChart
import androidx.compose.material.icons.rounded.BatteryChargingFull
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.Security
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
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
    onOpenChannels: () -> Unit = {},
    onOpenDiagnostics: () -> Unit,
    onAccountantOnly: () -> Unit,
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
    val ltrTextStyle = LocalTextStyle.current.copy(
        textDirection = TextDirection.Ltr,
        textAlign = TextAlign.Left,
    )

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text(
                    text = "راه‌اندازی گوشی رله رسید",
                    style = MaterialTheme.typography.headlineSmall,
                    color = MaterialTheme.colorScheme.onSurface,
                )
                ResidStatusPill(
                    text = "مرحله $step از 4",
                    tone = ResidStatusTone.Success,
                    showDot = false,
                )
            }
            ResidStepProgressBar(
                currentStep = step,
                labels = listOf("اتصال", "مجوزها", "باتری", "آماده"),
            )
        }

        when (step) {
            1 -> {
                ResidSectionCard {
                    ResidSectionHeader(
                        title = "1. جفت‌سازی با پنل مدیریت",
                        subtitle = "کد 8 رقمی یک‌بارمصرف پنل (معتبر برای 10 دقیقه)",
                        icon = Icons.Rounded.Security,
                        iconTone = ResidStatusTone.Success,
                    )

                    OutlinedTextField(
                        value = baseUrl,
                        onValueChange = { baseUrl = it },
                        label = { Text("آدرس سرور API") },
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
                                text = urlValidation.reasonFa ?: "در نسخه نهایی فقط آدرس امن https:// مجاز است.",
                                color = ResidTheme.colors.onDangerContainer,
                                style = MaterialTheme.typography.bodySmall,
                                modifier = Modifier.padding(10.dp),
                            )
                        }
                    }

                    if (!BuildConfig.ALLOW_CLEARTEXT) {
                        TextButton(
                            onClick = { devOverrideExpanded = !devOverrideExpanded },
                            shape = RoundedCornerShape(10.dp),
                        ) {
                            Text(
                                if (devOverrideExpanded) {
                                    "بستن تنظیمات HTTP توسعه‌دهنده"
                                } else {
                                    "حالت توسعه‌دهنده مالک (اتصال http:// به IP شبکه محلی)"
                                },
                                style = MaterialTheme.typography.labelLarge,
                            )
                        }

                        if (devOverrideExpanded) {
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
                                        text = "هشدار: فقط گوشی تست مالک — هرگز روی گوشی فروشگاه فعال نشود",
                                        color = ResidTheme.colors.onWarningContainer,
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
                    }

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
                        label = { Text("کد جفت‌سازی (دقیقاً 8 رقم)") },
                        placeholder = {
                            Text(
                                text = "00000000",
                                style = LocalTextStyle.current.copy(
                                    fontFamily = FontFamily.Monospace,
                                    letterSpacing = 3.sp,
                                ),
                            )
                        },
                        textStyle = LocalTextStyle.current.copy(
                            textDirection = TextDirection.Ltr,
                            textAlign = TextAlign.Center,
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.Bold,
                            fontSize = 18.sp,
                            letterSpacing = 4.sp,
                        ),
                        shape = RoundedCornerShape(14.dp),
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        singleLine = true,
                        modifier = Modifier
                            .fillMaxWidth()
                            .semantics { contentDescription = "کد جفت‌سازی هشت رقمی" },
                    )

                    OutlinedTextField(
                        value = label,
                        onValueChange = { label = it },
                        label = { Text("برچسب گوشی (مثلاً گوشی صندوق 1)") },
                        shape = RoundedCornerShape(14.dp),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )

                    if (!uiState.pairingError.isNullOrBlank()) {
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = ResidTheme.colors.dangerContainer,
                            border = BorderStroke(1.dp, ResidTheme.colors.dangerBorder),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text(
                                text = uiState.pairingError,
                                color = ResidTheme.colors.onDangerContainer,
                                style = MaterialTheme.typography.bodySmall,
                                modifier = Modifier.padding(10.dp),
                            )
                        }
                    }

                    Button(
                        onClick = { onPair(baseUrl, pairingCode, label, devOverrideEnabled, devOverrideCode) },
                        enabled = !uiState.isPairing && pairingCode.length == 8 && !releaseHttpsViolation,
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 50.dp),
                    ) {
                        if (uiState.isPairing) {
                            CircularProgressIndicator(
                                strokeWidth = 2.dp,
                                color = MaterialTheme.colorScheme.onPrimary,
                                modifier = Modifier.size(20.dp),
                            )
                            Spacer(Modifier.width(8.dp))
                            Text("در حال جفت‌سازی...")
                        } else {
                            Text("اتصال و ادامه")
                        }
                    }
                }

                ResidSectionCard {
                    ResidSectionHeader(
                        title = "فقط می‌خواهید فروش را ببینید؟",
                        subtitle = "این گوشی پیامکی نمی‌خواند و هیچ دسترسی‌ای نمی‌خواهد",
                        icon = Icons.Rounded.BarChart,
                        iconTone = ResidStatusTone.Info,
                    )
                    OutlinedButton(
                        onClick = onAccountantOnly,
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 48.dp),
                    ) {
                        Text("حالت حسابداری")
                    }
                }
            }

            2 -> {
                ResidSectionCard {
                    ResidSectionHeader(
                        title = "2. دسترسی دریافت پیامک و اعلان",
                        subtitle = "بدون دسترسی به آرشیو پیامک‌ها",
                        icon = Icons.Rounded.NotificationsActive,
                        iconTone = if (diagnostics.receiveSmsGranted && diagnostics.notificationListenerEnabled) {
                            ResidStatusTone.Success
                        } else {
                            ResidStatusTone.Warning
                        },
                    )

                    Text(
                        text = "برنامه هرگز به آرشیو پیامک‌های قدیمی (READ_SMS) یا مخاطبین گوشی دسترسی ندارد. پس از فعال‌سازی RECEIVE_SMS، در تب «فیلتر پیامک» فقط گفتگوها و فرستنده‌های بانکی دلخواه را انتخاب می‌کنید تا از این به بعد تنها همان پیامک‌های جدید خوانده و ارسال شوند.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )

                    PairingChecklistActionRow(
                        title = "دریافت پیامک لحظه‌ای (RECEIVE_SMS)",
                        subtitle = "تشخیص آنی پیامک‌های واریز بانکی",
                        granted = diagnostics.receiveSmsGranted,
                        actionLabel = "اعطای دسترسی RECEIVE_SMS",
                        grantedLabel = "دسترسی دریافت پیامک فعال شد",
                        onClick = { smsLauncher.launch(Manifest.permission.RECEIVE_SMS) },
                    )

                    PairingChecklistActionRow(
                        title = "شنود اعلان برنامه‌های بانکی",
                        subtitle = "پشتیبانی از اعلان اپ‌هایی مانند بلو و وب‌بانک",
                        granted = diagnostics.notificationListenerEnabled,
                        actionLabel = "باز کردن تنظیمات دسترسی اعلان‌ها",
                        grantedLabel = "دسترسی خواندن اعلان بانکی فعال است",
                        onClick = {
                            context.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
                        },
                    )

                    Button(
                        onClick = { onStepChange(3) },
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 48.dp),
                    ) {
                        Text("مرحله بعد: تنظیم باتری پس‌زمینه")
                    }
                }
            }

            3 -> {
                ResidSectionCard {
                    ResidSectionHeader(
                        title = "3. معافیت از بهینه‌سازی باتری",
                        subtitle = "پایداری رله در پس‌زمینه • ${uiState.oemGuidance.vendor.labelFa}",
                        icon = Icons.Rounded.BatteryChargingFull,
                        iconTone = if (diagnostics.ignoringBatteryOptimizations) {
                            ResidStatusTone.Success
                        } else {
                            ResidStatusTone.Warning
                        },
                    )

                    Text(
                        text = "برای اینکه سیستم‌عامل اندروید سرویس رله را در زمان قفل‌بودن صفحه متوقف نکند، برنامه را از بهینه‌سازی باتری مستثنی کنید (${uiState.oemGuidance.vendor.labelFa}).",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )

                    PairingChecklistActionRow(
                        title = "معافیت بهینه‌سازی باتری",
                        subtitle = "جلوگیری از توقف سرویس هنگام قفل صفحه",
                        granted = diagnostics.ignoringBatteryOptimizations,
                        actionLabel = "غیرفعال‌سازی محدودیت باتری",
                        grantedLabel = "معافیت باتری فعال است",
                        onClick = {
                            val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                                data = Uri.parse("package:${context.packageName}")
                            }
                            context.startActivity(intent)
                        },
                    )

                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        OutlinedButton(
                            onClick = {
                                val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                                    data = Uri.parse("package:${context.packageName}")
                                }
                                context.startActivity(intent)
                            },
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(min = 48.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Settings,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp),
                            )
                            Spacer(Modifier.width(8.dp))
                            Text("تنظیمات برنامه (Allow restricted settings اندروید 13+)")
                        }
                    }

                    Button(
                        onClick = { onStepChange(4) },
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = 48.dp),
                    ) {
                        Text("ادامه و تکمیل راه‌اندازی")
                    }
                }
            }

            else -> {
                ResidHeroBanner(
                    title = "دستگاه آماده پایش هوشمند است",
                    subtitle = "سرویس پس‌زمینه رله فعال شد. برای حفاظت از حریم خصوصی، در حالت پیش‌فرض فقط پیامک‌های جدید گفتگوهای انتخاب‌شده در تب «فیلتر پیامک» به سرور ارسال می‌شوند.",
                    tone = ResidStatusTone.Success,
                    icon = Icons.Rounded.CheckCircle,
                    trailingPillText = "راه‌اندازی تکمیل",
                    footer = {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                onClick = {
                                    onFinishOnboarding()
                                    onOpenChannels()
                                },
                                shape = RoundedCornerShape(14.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(min = 50.dp),
                            ) {
                                Text("انتخاب گفتگوهای مجاز پیامک")
                            }
                            OutlinedButton(
                                onClick = onFinishOnboarding,
                                shape = RoundedCornerShape(14.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(min = 46.dp),
                            ) {
                                Text("ورود به صفحه وضعیت")
                            }
                        }
                    },
                )
            }
        }

        OutlinedButton(
            onClick = onOpenDiagnostics,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 48.dp),
        ) {
            Text("مشاهده چک‌لیست دسترسی‌ها و عیب‌یابی")
        }

        Spacer(modifier = Modifier.height(8.dp))
    }
}

@Composable
private fun PairingChecklistActionRow(
    title: String,
    subtitle: String,
    granted: Boolean,
    actionLabel: String,
    grantedLabel: String,
    onClick: () -> Unit,
) {
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = if (granted) ResidTheme.colors.successContainer else MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(
            width = 1.dp,
            color = if (granted) ResidTheme.colors.successBorder else MaterialTheme.colorScheme.outlineVariant,
        ),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Column(modifier = Modifier.weight(1f)) {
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
                Spacer(Modifier.width(8.dp))
                ResidStatusPill(
                    text = if (granted) "فعال" else "نیازمند تایید",
                    tone = if (granted) ResidStatusTone.Success else ResidStatusTone.Warning,
                )
            }
            OutlinedButton(
                onClick = onClick,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(min = 44.dp),
            ) {
                Text(if (granted) "✓ $grantedLabel" else actionLabel)
            }
        }
    }
}
