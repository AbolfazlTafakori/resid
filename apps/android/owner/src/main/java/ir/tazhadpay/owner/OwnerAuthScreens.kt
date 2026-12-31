package ir.tazhadpay.owner

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Fingerprint
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import ir.tazhadpay.core.data.AppMode
import ir.tazhadpay.core.domain.AppRole
import ir.tazhadpay.core.domain.LoadableState
import ir.tazhadpay.core.format.PersianFormatters
import ir.tazhadpay.core.security.SecureScreenEffect
import ir.tazhadpay.core.theme.TazhadSpacing
import ir.tazhadpay.core.theme.TazhadTheme
import ir.tazhadpay.core.ui.ErrorState
import ir.tazhadpay.core.ui.GroupedSettingsCard
import ir.tazhadpay.core.ui.LoadingSkeleton
import ir.tazhadpay.core.ui.PrimaryFormButton
import ir.tazhadpay.core.ui.StatusBadge
import ir.tazhadpay.core.ui.TazhadFilterChip
import ir.tazhadpay.core.ui.TazhadKeyValueRow
import ir.tazhadpay.core.ui.TazhadLabeledTextField
import ir.tazhadpay.core.ui.TazhadLogo
import ir.tazhadpay.core.ui.TazhadMaskedValueRow
import ir.tazhadpay.core.ui.TazhadPermissionDeniedState
import ir.tazhadpay.core.ui.TazhadReauthDialog
import ir.tazhadpay.core.ui.TazhadSectionCard
import ir.tazhadpay.core.ui.TazhadTone

@Composable
fun OwnerLoginScreen(
    state: OwnerUiState,
    onUpdateFields: (serverUrl: String, email: String, password: String, totp: String, rememberMe: Boolean) -> Unit,
    onSignInLive: () -> Unit,
    onEnterPreview: (AppRole) -> Unit,
) {
    SecureScreenEffect(enabled = true)
    var showPassword by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .statusBarsPadding()
            .navigationBarsPadding()
            .imePadding()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = TazhadSpacing.screenHorizontal, vertical = TazhadSpacing.smMd),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Column(
            modifier = Modifier.widthIn(max = 480.dp).fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(10.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            TazhadLogo(
                height = 36.dp,
                darkSurface = TazhadTheme.colors.isDark,
            )
            Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    text = "کنسول عملیات TazhadPAY",
                    style = MaterialTheme.typography.headlineMedium,
                    color = MaterialTheme.colorScheme.onBackground,
                    textAlign = TextAlign.Center,
                )
                Text(
                    text = "ورود ویژه مالک سامانه، مدیر عملیات و پشتیبان مالی",
                    style = MaterialTheme.typography.bodySmall,
                    color = TazhadTheme.colors.mutedText,
                    textAlign = TextAlign.Center,
                )
            }

            TazhadSectionCard(
                contentPadding = androidx.compose.foundation.layout.PaddingValues(TazhadSpacing.cardPadding),
            ) {
                Text("احراز هویت سرور", style = MaterialTheme.typography.titleLarge)
                if (state.authError != null) {
                    ErrorState(title = "خطا در ورود", message = state.authError)
                }
                TazhadLabeledTextField(
                    value = state.serverUrl,
                    onValueChange = { onUpdateFields(it, state.loginEmail, state.loginPassword, state.loginTotp, state.rememberMe) },
                    label = "نشانی سرور API",
                    placeholder = "https://api.tazhadpay.example",
                    ltrInput = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
                )
                TazhadLabeledTextField(
                    value = state.loginEmail,
                    onValueChange = { onUpdateFields(state.serverUrl, it, state.loginPassword, state.loginTotp, state.rememberMe) },
                    label = "ایمیل سازمانی",
                    placeholder = "owner@tazhadpay.ir",
                    ltrInput = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                )
                TazhadLabeledTextField(
                    value = state.loginPassword,
                    onValueChange = { onUpdateFields(state.serverUrl, state.loginEmail, it, state.loginTotp, state.rememberMe) },
                    label = "رمز عبور",
                    placeholder = "••••••••••••",
                    ltrInput = true,
                    visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                    trailingContent = {
                        IconButton(onClick = { showPassword = !showPassword }, modifier = Modifier.size(36.dp)) {
                            Icon(
                                imageVector = if (showPassword) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility,
                                contentDescription = "نمایش رمز",
                                modifier = Modifier.size(20.dp),
                            )
                        }
                    },
                )
                TazhadLabeledTextField(
                    value = state.loginTotp,
                    onValueChange = { onUpdateFields(state.serverUrl, state.loginEmail, state.loginPassword, it, state.rememberMe) },
                    label = "کد شش‌رقمی TOTP",
                    placeholder = "123456",
                    helperText = "در صورت فعال بودن احراز دو مرحله‌ای وارد شود",
                    ltrInput = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                )
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Checkbox(
                        checked = state.rememberMe,
                        onCheckedChange = { onUpdateFields(state.serverUrl, state.loginEmail, state.loginPassword, state.loginTotp, it) },
                    )
                    Text(
                        text = "ذخیره نشست رمزنگاری‌شده روی این دستگاه",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                PrimaryFormButton(
                    text = if (state.authBusy) "در حال ورود…" else "ورود به پنل مدیریت",
                    onClick = onSignInLive,
                    enabled = !state.authBusy,
                )
            }

            TazhadSectionCard(
                containerColor = MaterialTheme.colorScheme.surfaceContainer,
                contentPadding = androidx.compose.foundation.layout.PaddingValues(TazhadSpacing.cardPadding),
            ) {
                Text("ورود در حالت پیش‌نمایش طراحی", style = MaterialTheme.typography.titleMedium)
                Text(
                    text = "مشاهده کامل صفحات عملیات با داده‌های نمونه بدون نیاز به سرور زنده:",
                    style = MaterialTheme.typography.bodySmall,
                    color = TazhadTheme.colors.mutedText,
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    OutlinedButton(
                        onClick = { onEnterPreview(AppRole.OWNER) },
                        shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                        modifier = Modifier.weight(1f).height(TazhadSpacing.buttonHeight),
                    ) {
                        Text("مالک", style = MaterialTheme.typography.labelLarge)
                    }
                    OutlinedButton(
                        onClick = { onEnterPreview(AppRole.ADMIN) },
                        shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                        modifier = Modifier.weight(1f).height(TazhadSpacing.buttonHeight),
                    ) {
                        Text("مدیر", style = MaterialTheme.typography.labelLarge)
                    }
                    OutlinedButton(
                        onClick = { onEnterPreview(AppRole.SUPPORT) },
                        shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                        modifier = Modifier.weight(1f).height(TazhadSpacing.buttonHeight),
                    ) {
                        Text("پشتیبان", style = MaterialTheme.typography.labelLarge)
                    }
                }
            }
        }
    }
}

@Composable
fun OwnerSecuritySetupScreen(
    state: OwnerUiState,
    onChangePassword: (current: String, new: String) -> Unit,
    onBeginTotp: () -> Unit,
    onVerifyTotp: (String) -> Unit,
    onSignOut: () -> Unit,
) {
    SecureScreenEffect(enabled = true)
    var currentPass by remember { mutableStateOf("") }
    var newPass by remember { mutableStateOf("") }
    var totpCode by remember { mutableStateOf("") }
    val user = state.user

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .statusBarsPadding()
            .navigationBarsPadding()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = TazhadSpacing.screenHorizontal, vertical = TazhadSpacing.lg),
        verticalArrangement = Arrangement.spacedBy(TazhadSpacing.md),
    ) {
        TazhadLogo(height = 34.dp, darkSurface = MaterialTheme.colorScheme.background.luminanceIsDark())
        Text("تکمیل الزامی امنیت حساب", style = MaterialTheme.typography.headlineMedium)
        Text(
            text = "پیش از دسترسی به عملیات مالی، تغییر رمز عبور و فعال‌سازی تایید دو مرحله‌ای الزامی است.",
            style = MaterialTheme.typography.bodySmall,
            color = TazhadTheme.colors.mutedText,
        )

        if (user?.mustChangePassword == true) {
            TazhadSectionCard {
                Text("۱. تغییر رمز عبور موقت", style = MaterialTheme.typography.titleMedium)
                TazhadLabeledTextField(
                    value = currentPass,
                    onValueChange = { currentPass = it },
                    label = "رمز فعلی",
                    ltrInput = true,
                    visualTransformation = PasswordVisualTransformation(),
                )
                TazhadLabeledTextField(
                    value = newPass,
                    onValueChange = { newPass = it },
                    label = "رمز عبور جدید",
                    helperText = "حداقل ۸ کاراکتر",
                    errorText = if (newPass.isNotEmpty() && newPass.length < 8) "رمز جدید باید حداقل ۸ کاراکتر باشد" else null,
                    ltrInput = true,
                    visualTransformation = PasswordVisualTransformation(),
                )
                PrimaryFormButton(
                    text = "ثبت رمز جدید",
                    onClick = { onChangePassword(currentPass, newPass) },
                    enabled = !state.actionBusy && currentPass.isNotBlank() && newPass.length >= 8,
                )
            }
        }

        if (user?.totpEnabled != true) {
            TazhadSectionCard {
                Text("۲. تایید دو مرحله‌ای (TOTP)", style = MaterialTheme.typography.titleMedium)
                val setup = state.totpSetup
                if (setup == null) {
                    PrimaryFormButton(
                        text = "دریافت کلید TOTP",
                        onClick = onBeginTotp,
                        enabled = !state.actionBusy,
                    )
                } else {
                    TazhadMaskedValueRow(
                        label = "کلید TOTP",
                        maskedValue = setup.secretMasked,
                        fullValue = setup.secretRaw,
                        allowReveal = true,
                        allowCopy = true,
                    )
                    TazhadLabeledTextField(
                        value = totpCode,
                        onValueChange = { totpCode = PersianFormatters.normalizeDigits(it).filter { c -> c.isDigit() }.take(6) },
                        label = "کد ۶ رقمی اپلیکیشن Authenticator",
                        ltrInput = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    )
                    PrimaryFormButton(
                        text = "تایید و فعال‌سازی",
                        onClick = { onVerifyTotp(totpCode) },
                        enabled = totpCode.length == 6 && !state.actionBusy,
                    )
                }
            }
        }

        OutlinedButton(
            onClick = onSignOut,
            shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
            modifier = Modifier.fillMaxWidth().height(TazhadSpacing.buttonHeight),
        ) {
            Text("بازگشت به صفحه ورود", style = MaterialTheme.typography.labelLarge)
        }
    }
}

@Composable
fun OwnerAppLockOverlay(
    state: OwnerUiState,
    onUnlockPin: (String) -> Boolean,
    onUnlockBiometric: () -> Unit,
    onSignOut: () -> Unit,
) {
    SecureScreenEffect(enabled = true)
    val context = LocalContext.current
    var pinInput by remember { mutableStateOf("") }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .statusBarsPadding()
            .navigationBarsPadding()
            .padding(TazhadSpacing.lg),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        TazhadLogo(height = 38.dp, darkSurface = MaterialTheme.colorScheme.background.luminanceIsDark())
        Spacer(Modifier.height(16.dp))
        Text("قفل امنیتی پنل مالک", style = MaterialTheme.typography.headlineMedium)
        Spacer(Modifier.height(6.dp))
        Text(
            text = "برای ادامه مشاهده اطلاعات مالی، هویت خود را تایید کنید.",
            style = MaterialTheme.typography.bodySmall,
            color = TazhadTheme.colors.mutedText,
            textAlign = TextAlign.Center,
        )
        Spacer(Modifier.height(20.dp))

        if (state.biometricEnabled && OwnerBiometricHelper.isDeviceBiometricCapable(context)) {
            Button(
                onClick = {
                    OwnerBiometricHelper.authenticate(
                        context = context,
                        title = "تأیید هویت تژاد پی",
                        subtitle = "باز کردن قفل سامانه عملیات مالک",
                        onSuccess = onUnlockBiometric,
                        onFallbackOrError = { msg -> errorMsg = msg },
                    )
                },
                shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                modifier = Modifier.fillMaxWidth().height(TazhadSpacing.buttonHeight),
            ) {
                Icon(Icons.Rounded.Fingerprint, contentDescription = null, modifier = Modifier.size(TazhadSpacing.iconSm))
                Spacer(Modifier.width(8.dp))
                Text("ورود با اثر انگشت یا چهره", style = MaterialTheme.typography.labelLarge)
            }
            Spacer(Modifier.height(12.dp))
        }

        if (state.hasPinLock) {
            TazhadLabeledTextField(
                value = pinInput,
                onValueChange = {
                    pinInput = PersianFormatters.normalizeDigits(it).filter { c -> c.isDigit() }.take(8)
                    errorMsg = null
                },
                label = "پین امنیتی محلی",
                placeholder = "••••",
                errorText = errorMsg,
                ltrInput = true,
                visualTransformation = PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
            )
            Spacer(Modifier.height(12.dp))
            PrimaryFormButton(
                text = "باز کردن قفل با پین",
                onClick = {
                    if (!onUnlockPin(pinInput)) {
                        errorMsg = "پین واردشده نادرست است"
                    }
                },
                enabled = pinInput.length >= 4,
            )
        } else if (!state.biometricEnabled) {
            PrimaryFormButton(text = "ادامه نشست", onClick = onUnlockBiometric)
        }

        if (errorMsg != null && !state.hasPinLock) {
            Spacer(Modifier.height(10.dp))
            Text(errorMsg.orEmpty(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
        }

        Spacer(Modifier.height(12.dp))
        OutlinedButton(
            onClick = onSignOut,
            shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
            modifier = Modifier.fillMaxWidth().height(TazhadSpacing.buttonHeight),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Icon(Icons.Rounded.Lock, contentDescription = null, modifier = Modifier.size(18.dp))
                Text("خروج کامل از حساب", style = MaterialTheme.typography.labelLarge)
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun OwnerSecurityAndApiSettingsScreen(
    state: OwnerUiState,
    viewModel: OwnerViewModel,
    isApiStatusPage: Boolean,
) {
    SecureScreenEffect(enabled = true)
    val context = LocalContext.current
    var pendingPinDraft by remember { mutableStateOf("") }
    var currentPass by remember { mutableStateOf("") }
    var newPass by remember { mutableStateOf("") }
    var reauthPromptAction by remember { mutableStateOf<Pair<String, () -> Unit>?>(null) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = TazhadSpacing.screenHorizontal, vertical = TazhadSpacing.md),
        verticalArrangement = Arrangement.spacedBy(TazhadSpacing.mainSectionSpacing),
    ) {
        if (isApiStatusPage) {
            when (val statusState = state.integrationStatusState) {
                is LoadableState.Loading -> LoadingSkeleton(3)
                is LoadableState.Error -> ErrorState(
                    title = "خطا در دریافت وضعیت سرویس",
                    message = statusState.message,
                    onRetry = { viewModel.loadIntegrationStatus() },
                )
                is LoadableState.Ready -> {
                    val info = statusState.data
                    GroupedSettingsCard("وضعیت سرویس و وب‌هوک‌ها") {
                        Column(modifier = Modifier.padding(TazhadSpacing.cardPadding)) {
                            TazhadKeyValueRow("وضعیت API", info.apiReachableLabel)
                            TazhadKeyValueRow("پلن‌های فعال", PersianFormatters.toPersianDigits(info.activePlansCount))
                            TazhadKeyValueRow("الگوهای بانک", PersianFormatters.toPersianDigits(info.loadedBankPatternsCount))
                            TazhadKeyValueRow("وب‌هوک‌های فعال", PersianFormatters.toPersianDigits(info.activeEndpointsCount))
                            TazhadKeyValueRow("تحویل‌های ناموفق", PersianFormatters.toPersianDigits(info.failedDeliveriesCount), showDivider = false)
                        }
                    }
                }
            }
            return
        }

        GroupedSettingsCard("حساب و نشست فعال") {
            Column(modifier = Modifier.padding(TazhadSpacing.cardPadding)) {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("محافظت اسکرین‌شات (FLAG_SECURE)", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    StatusBadge("فعال", TazhadTone.Success)
                }
                TazhadKeyValueRow("ایمیل حساب", state.user?.email ?: "—", ltrValue = true)
                TazhadKeyValueRow("نقش", state.activeRole.labelFa)
                TazhadKeyValueRow("تایید دو مرحله‌ای (TOTP)", if (state.user?.totpEnabled == true) "فعال" else "غیرفعال", showDivider = false)
            }
        }

        GroupedSettingsCard("قفل برنامه و تایم‌اوت") {
            Column(modifier = Modifier.padding(TazhadSpacing.cardPadding), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("باز کردن با حسگر بیومتریک", style = MaterialTheme.typography.titleMedium)
                        Text(
                            text = if (OwnerBiometricHelper.isDeviceBiometricCapable(context)) "سخت‌افزار آماده استفاده است" else "حسگر بیومتریک پشتیبانی نمی‌شود",
                            style = MaterialTheme.typography.bodySmall,
                            color = TazhadTheme.colors.mutedText,
                        )
                    }
                    Switch(checked = state.biometricEnabled, onCheckedChange = viewModel::setBiometricLock)
                }

                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)

                TazhadLabeledTextField(
                    value = pendingPinDraft,
                    onValueChange = { pendingPinDraft = PersianFormatters.normalizeDigits(it).filter { c -> c.isDigit() }.take(8) },
                    label = if (state.hasPinLock) "تغییر پین پشتیبان" else "تنظیم پین پشتیبان",
                    placeholder = "۴ تا ۸ رقم",
                    errorText = if (pendingPinDraft.isNotEmpty() && pendingPinDraft.length < 4) "پین باید حداقل ۴ رقم باشد" else null,
                    ltrInput = true,
                    visualTransformation = PasswordVisualTransformation(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                )

                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        onClick = {
                            viewModel.setPinCode(pendingPinDraft)
                            pendingPinDraft = ""
                        },
                        enabled = pendingPinDraft.length >= 4,
                        shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = TazhadTheme.colors.actionBlue,
                            contentColor = Color.White,
                        ),
                        modifier = Modifier.weight(1f).height(TazhadSpacing.buttonHeight),
                    ) {
                        Text("ذخیره پین", style = MaterialTheme.typography.labelLarge)
                    }
                    if (state.hasPinLock) {
                        OutlinedButton(
                            onClick = { reauthPromptAction = "حذف پین امنیتی" to { viewModel.clearPinCode() } },
                            shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                            modifier = Modifier.weight(1f).height(TazhadSpacing.buttonHeight),
                        ) {
                            Text("حذف پین", style = MaterialTheme.typography.labelLarge)
                        }
                    }
                }

                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                Text("مهلت قفل خودکار نشست", style = MaterialTheme.typography.labelMedium)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf(5, 15, 30, 60).forEach { mins ->
                        TazhadFilterChip(
                            selected = state.sessionTimeoutMinutes == mins,
                            onClick = { viewModel.setSessionTimeoutMinutes(mins) },
                            label = "${PersianFormatters.toPersianDigits(mins)} دقیقه",
                        )
                    }
                }
            }
        }

        if (!OwnerAccessPolicy.isAllowed(state.activeRole, OwnerSensitiveAction.CHANGE_SECURITY_POLICY)) {
            TazhadPermissionDeniedState(requiredRoleLabel = "مدیر عملیات یا مالک")
        } else {
            GroupedSettingsCard("تغییر رمز عبور") {
                Column(modifier = Modifier.padding(TazhadSpacing.cardPadding), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    TazhadLabeledTextField(
                        value = currentPass,
                        onValueChange = { currentPass = it },
                        label = "رمز عبور فعلی",
                        ltrInput = true,
                        visualTransformation = PasswordVisualTransformation(),
                    )
                    TazhadLabeledTextField(
                        value = newPass,
                        onValueChange = { newPass = it },
                        label = "رمز عبور جدید",
                        helperText = "حداقل ۸ کاراکتر",
                        errorText = if (newPass.isNotEmpty() && newPass.length < 8) "رمز عبور جدید باید حداقل ۸ کاراکتر باشد" else null,
                        ltrInput = true,
                        visualTransformation = PasswordVisualTransformation(),
                    )
                    PrimaryFormButton(
                        text = "تغییر رمز با تأیید هویت",
                        onClick = {
                            reauthPromptAction = "تغییر رمز عبور" to {
                                viewModel.changePassword(currentPass, newPass)
                                currentPass = ""
                                newPass = ""
                            }
                        },
                        enabled = currentPass.isNotBlank() && newPass.length >= 8 && !state.actionBusy,
                    )
                }
            }
        }

        GroupedSettingsCard("ظاهر و نشست‌ها") {
            Column(modifier = Modifier.padding(TazhadSpacing.cardPadding), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("حالت نمایش", style = MaterialTheme.typography.labelMedium)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    TazhadFilterChip(selected = state.darkModeOverride == null, onClick = { viewModel.setDarkModeOverride(null) }, label = "سیستم")
                    TazhadFilterChip(selected = state.darkModeOverride == false, onClick = { viewModel.setDarkModeOverride(false) }, label = "روشن")
                    TazhadFilterChip(selected = state.darkModeOverride == true, onClick = { viewModel.setDarkModeOverride(true) }, label = "تیره")
                }
                if (state.appMode == AppMode.DESIGN_PREVIEW) {
                    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                    Text("شبیه‌سازی وضعیت‌های UI (فقط پیش‌نمایش):", style = MaterialTheme.typography.labelMedium)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        PreviewStateOverride.entries.forEach { ov ->
                            TazhadFilterChip(
                                selected = state.previewStateOverride == ov,
                                onClick = { viewModel.setPreviewStateOverride(ov) },
                                label = ov.labelFa,
                            )
                        }
                    }
                }
                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(
                        onClick = { viewModel.signOut(false) },
                        shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                        modifier = Modifier.weight(1f).height(TazhadSpacing.buttonHeight),
                    ) {
                        Text("خروج از دستگاه", style = MaterialTheme.typography.labelLarge)
                    }
                    Button(
                        onClick = { reauthPromptAction = "لغو همه نشست‌ها" to { viewModel.signOut(true) } },
                        colors = androidx.compose.material3.ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error, contentColor = Color.White),
                        shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                        modifier = Modifier.weight(1f).height(TazhadSpacing.buttonHeight),
                    ) {
                        Text("لغو همه نشست‌ها", style = MaterialTheme.typography.labelLarge)
                    }
                }
            }
        }
    }

    val pending = reauthPromptAction
    if (pending != null) {
        TazhadReauthDialog(
            actionTitle = pending.first,
            hasPin = state.hasPinLock,
            onAuthenticated = {
                val fn = pending.second
                reauthPromptAction = null
                fn()
            },
            onDismiss = { reauthPromptAction = null },
            verifyPin = { viewModel.verifyPinForReauth(it) },
            onRequestBiometric = if (state.biometricEnabled && OwnerBiometricHelper.isDeviceBiometricCapable(context)) {
                { granted ->
                    OwnerBiometricHelper.authenticate(
                        context = context,
                        title = "تأیید هویت مجدد",
                        subtitle = pending.first,
                        onSuccess = granted,
                        onFallbackOrError = {},
                    )
                }
            } else {
                null
            },
        )
    }
}

private fun Color.luminanceIsDark(): Boolean = (0.299f * red + 0.587f * green + 0.114f * blue) < 0.5f
