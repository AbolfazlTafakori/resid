package ir.tazhadpay.core.ui

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Block
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.Inbox
import androidx.compose.material.icons.rounded.LockClock
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Update
import androidx.compose.material.icons.rounded.WarningAmber
import androidx.compose.material.icons.rounded.WifiOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import ir.tazhadpay.core.R
import ir.tazhadpay.core.format.CurrencyDisplayMode
import ir.tazhadpay.core.theme.TazhadSpacing
import ir.tazhadpay.core.theme.TazhadTheme

enum class TazhadTone {
    Neutral,
    Primary,
    Success,
    Warning,
    Danger,
}

@Composable
fun tazhadToneColors(tone: TazhadTone): Triple<Color, Color, Color> {
    val semantic = TazhadTheme.colors
    return when (tone) {
        TazhadTone.Primary -> Triple(semantic.infoContainer, semantic.onInfoContainer, semantic.infoBorder)
        TazhadTone.Success -> Triple(semantic.successContainer, semantic.onSuccessContainer, semantic.successBorder)
        TazhadTone.Warning -> Triple(semantic.warningContainer, semantic.onWarningContainer, semantic.warningBorder)
        TazhadTone.Danger -> Triple(semantic.dangerContainer, semantic.onDangerContainer, semantic.dangerBorder)
        TazhadTone.Neutral -> Triple(
            MaterialTheme.colorScheme.surfaceContainer,
            MaterialTheme.colorScheme.onSurfaceVariant,
            MaterialTheme.colorScheme.outlineVariant,
        )
    }
}

@Composable
fun tazhadToneAccent(tone: TazhadTone): Color {
    val semantic = TazhadTheme.colors
    return when (tone) {
        TazhadTone.Primary -> semantic.info
        TazhadTone.Success -> semantic.success
        TazhadTone.Warning -> semantic.warning
        TazhadTone.Danger -> semantic.danger
        TazhadTone.Neutral -> MaterialTheme.colorScheme.onSurfaceVariant
    }
}

/**
 * Official TazhadPAY full logo lockup. Wraps with subtle light backing in dark mode so
 * the deep-navy "Tazhad" wordmark remains legible against dark surfaces without redrawing.
 */
@Composable
fun TazhadLogo(
    modifier: Modifier = Modifier,
    height: Dp = 36.dp,
    darkSurface: Boolean = false,
) {
    val containerModifier = if (darkSurface) {
        modifier
            .clip(RoundedCornerShape(10.dp))
            .background(Color(0xFFF8FAFC).copy(alpha = 0.96f))
            .padding(horizontal = 10.dp, vertical = 5.dp)
    } else {
        modifier
    }
    Box(modifier = containerModifier, contentAlignment = Alignment.Center) {
        Image(
            painter = painterResource(id = R.drawable.ic_tazhadpay_logo),
            contentDescription = stringResource(R.string.cd_brand_logo),
            contentScale = ContentScale.Fit,
            modifier = Modifier.height(height),
        )
    }
}

@Composable
fun TazhadEmblem(
    modifier: Modifier = Modifier,
    size: Dp = 32.dp,
) {
    Image(
        painter = painterResource(id = R.drawable.ic_tazhadpay_emblem),
        contentDescription = stringResource(R.string.cd_brand_emblem),
        contentScale = ContentScale.Fit,
        modifier = modifier.height(size),
    )
}

@Composable
fun TazhadStatusBadge(
    text: String,
    tone: TazhadTone,
    modifier: Modifier = Modifier,
    icon: ImageVector? = null,
    showDot: Boolean = icon == null,
) {
    val (bg, fg, border) = tazhadToneColors(tone)
    val accent = tazhadToneAccent(tone)
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(TazhadSpacing.badgeRadius),
        color = bg,
        border = BorderStroke(1.dp, border),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp),
        ) {
            if (icon != null) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = accent,
                    modifier = Modifier.size(13.dp),
                )
            } else if (showDot) {
                Box(
                    modifier = Modifier
                        .size(6.dp)
                        .clip(CircleShape)
                        .background(accent),
                )
            }
            Text(
                text = text,
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.SemiBold,
                color = fg,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
fun TazhadSectionCard(
    modifier: Modifier = Modifier,
    shape: Shape = RoundedCornerShape(TazhadSpacing.cardRadius),
    containerColor: Color = MaterialTheme.colorScheme.surface,
    borderColor: Color = MaterialTheme.colorScheme.outlineVariant,
    contentPadding: PaddingValues = PaddingValues(TazhadSpacing.md),
    content: @Composable ColumnScope.() -> Unit,
) {
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = shape,
        color = containerColor,
        border = BorderStroke(1.dp, borderColor),
        tonalElevation = 0.dp,
        shadowElevation = 0.dp,
    ) {
        Column(
            modifier = Modifier.padding(contentPadding),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            content = content,
        )
    }
}

@Composable
fun TazhadMetricCard(
    title: String,
    value: String,
    icon: ImageVector,
    tone: TazhadTone,
    modifier: Modifier = Modifier,
    supportingText: String? = null,
    onClick: (() -> Unit)? = null,
) {
    val (bg, _, border) = tazhadToneColors(tone)
    val accent = tazhadToneAccent(tone)
    Surface(
        modifier = modifier,
        onClick = onClick ?: {},
        enabled = onClick != null,
        shape = RoundedCornerShape(TazhadSpacing.cardRadius),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
                Spacer(Modifier.width(8.dp))
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = bg,
                    border = BorderStroke(1.dp, border),
                    modifier = Modifier.size(32.dp),
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            imageVector = icon,
                            contentDescription = null,
                            tint = accent,
                            modifier = Modifier.size(17.dp),
                        )
                    }
                }
            }
            Text(
                text = value,
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.ExtraBold,
                color = MaterialTheme.colorScheme.onSurface,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
            if (!supportingText.isNullOrBlank()) {
                Text(
                    text = supportingText,
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}

@Composable
fun TazhadCurrencySelector(
    selected: CurrencyDisplayMode,
    onSelect: (CurrencyDisplayMode) -> Unit,
    modifier: Modifier = Modifier,
) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(12.dp),
        color = MaterialTheme.colorScheme.surfaceContainer,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Row(
            modifier = Modifier.padding(3.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            listOf(
                CurrencyDisplayMode.TOMAN to "تومان",
                CurrencyDisplayMode.RIAL to "ریال",
            ).forEach { (mode, label) ->
                val active = selected == mode
                Surface(
                    onClick = { onSelect(mode) },
                    shape = RoundedCornerShape(9.dp),
                    color = if (active) MaterialTheme.colorScheme.primary else Color.Transparent,
                    modifier = Modifier.defaultMinSize(minHeight = 40.dp),
                ) {
                    Box(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(
                            text = label,
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                            color = if (active) Color.White else MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun TazhadEmptyState(
    title: String,
    description: String,
    modifier: Modifier = Modifier,
    icon: ImageVector = Icons.Rounded.Inbox,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null,
) {
    TazhadSectionCard(modifier = modifier) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 20.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Surface(
                shape = CircleShape,
                color = MaterialTheme.colorScheme.surfaceContainer,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                modifier = Modifier.size(52.dp),
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        imageVector = icon,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(26.dp),
                    )
                }
            }
            Text(
                text = title,
                style = MaterialTheme.typography.titleMedium,
                textAlign = TextAlign.Center,
                color = MaterialTheme.colorScheme.onSurface,
            )
            Text(
                text = description,
                style = MaterialTheme.typography.bodySmall,
                textAlign = TextAlign.Center,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            if (!actionLabel.isNullOrBlank() && onAction != null) {
                Spacer(Modifier.height(4.dp))
                OutlinedButton(
                    onClick = onAction,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.defaultMinSize(minHeight = TazhadSpacing.touchTargetMin),
                ) {
                    Text(actionLabel)
                }
            }
        }
    }
}

@Composable
fun TazhadErrorBanner(
    title: String,
    message: String,
    modifier: Modifier = Modifier,
    onRetry: (() -> Unit)? = null,
) {
    val semantic = TazhadTheme.colors
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(TazhadSpacing.cardRadius),
        color = semantic.dangerContainer,
        border = BorderStroke(1.dp, semantic.dangerBorder),
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Icon(
                imageVector = Icons.Rounded.ErrorOutline,
                contentDescription = null,
                tint = semantic.danger,
                modifier = Modifier.size(22.dp),
            )
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(title, style = MaterialTheme.typography.titleSmall, color = semantic.onDangerContainer)
                Text(message, style = MaterialTheme.typography.bodySmall, color = semantic.onDangerContainer)
            }
            if (onRetry != null) {
                OutlinedButton(
                    onClick = onRetry,
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.defaultMinSize(minHeight = TazhadSpacing.touchTargetMin),
                ) {
                    Icon(Icons.Rounded.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("تلاش مجدد")
                }
            }
        }
    }
}

@Composable
fun TazhadOfflineBanner(
    modifier: Modifier = Modifier,
    detail: String = "اتصال اینترنت برقرار نیست؛ در حال نمایش آخرین داده‌های ذخیره‌شده.",
) {
    val semantic = TazhadTheme.colors
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(12.dp),
        color = semantic.warningContainer,
        border = BorderStroke(1.dp, semantic.warningBorder),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Icon(Icons.Rounded.WifiOff, contentDescription = null, tint = semantic.warning, modifier = Modifier.size(18.dp))
            Text(detail, style = MaterialTheme.typography.bodySmall, color = semantic.onWarningContainer)
        }
    }
}

@Composable
fun TazhadStaleBanner(
    lastUpdatedText: String,
    modifier: Modifier = Modifier,
    onRefresh: (() -> Unit)? = null,
) {
    val semantic = TazhadTheme.colors
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(12.dp),
        color = semantic.infoContainer,
        border = BorderStroke(1.dp, semantic.infoBorder),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(
                modifier = Modifier.weight(1f),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Icon(Icons.Rounded.Update, contentDescription = null, tint = semantic.info, modifier = Modifier.size(18.dp))
                Text(
                    text = "به‌روزرسانی قبلی: $lastUpdatedText (داده ممکن است قدیمی باشد)",
                    style = MaterialTheme.typography.bodySmall,
                    color = semantic.onInfoContainer,
                )
            }
            if (onRefresh != null) {
                TextButton(
                    onClick = onRefresh,
                    modifier = Modifier.defaultMinSize(minHeight = TazhadSpacing.touchTargetMin),
                ) {
                    Text("به‌روزرسانی")
                }
            }
        }
    }
}

@Composable
fun TazhadPartialDataNotice(
    text: String,
    modifier: Modifier = Modifier,
) {
    val semantic = TazhadTheme.colors
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(12.dp),
        color = semantic.warningContainer,
        border = BorderStroke(1.dp, semantic.warningBorder),
    ) {
        Row(
            modifier = Modifier.padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Icon(Icons.Rounded.WarningAmber, contentDescription = null, tint = semantic.warning, modifier = Modifier.size(18.dp))
            Text(text, style = MaterialTheme.typography.bodySmall, color = semantic.onWarningContainer)
        }
    }
}

@Composable
fun TazhadPermissionDeniedState(
    requiredRoleLabel: String,
    modifier: Modifier = Modifier,
) {
    TazhadEmptyState(
        title = "محدودیت سطح دسترسی",
        description = "برای مشاهده یا انجام این بخش، نقش «$requiredRoleLabel» مورد نیاز است. تصمیم نهایی دسترسی توسط سرور اعمال می‌شود.",
        icon = Icons.Rounded.Block,
        modifier = modifier,
    )
}

@Composable
fun TazhadSessionExpiredState(
    onReLogin: () -> Unit,
    modifier: Modifier = Modifier,
) {
    TazhadEmptyState(
        title = "نشست شما منقضی شده است",
        description = "برای ادامه عملیات مالی، لطفاً دوباره وارد حساب کاربری خود شوید.",
        icon = Icons.Rounded.LockClock,
        actionLabel = "ورود مجدد",
        onAction = onReLogin,
        modifier = modifier,
    )
}

@Composable
fun TazhadSkeletonList(
    count: Int = 4,
    modifier: Modifier = Modifier,
) {
    val transition = rememberInfiniteTransition(label = "tazhad_skeleton")
    val alpha by transition.animateFloat(
        initialValue = 0.45f,
        targetValue = 0.85f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 850, easing = LinearEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "skeleton_alpha",
    )
    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        repeat(count) {
            Surface(
                shape = RoundedCornerShape(TazhadSpacing.cardRadius),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth(0.48f)
                                .height(16.dp)
                                .clip(RoundedCornerShape(6.dp))
                                .background(MaterialTheme.colorScheme.surfaceContainer.copy(alpha = alpha)),
                        )
                        Box(
                            modifier = Modifier
                                .width(58.dp)
                                .height(20.dp)
                                .clip(RoundedCornerShape(8.dp))
                                .background(MaterialTheme.colorScheme.surfaceContainer.copy(alpha = alpha)),
                        )
                    }
                    Box(
                        modifier = Modifier
                            .fillMaxWidth(0.76f)
                            .height(12.dp)
                            .clip(RoundedCornerShape(6.dp))
                            .background(MaterialTheme.colorScheme.surfaceContainer.copy(alpha = alpha)),
                    )
                    Box(
                        modifier = Modifier
                            .fillMaxWidth(0.36f)
                            .height(18.dp)
                            .clip(RoundedCornerShape(6.dp))
                            .background(MaterialTheme.colorScheme.surfaceContainer.copy(alpha = alpha)),
                    )
                }
            }
        }
    }
}

@Composable
fun TazhadConfirmDialog(
    title: String,
    description: String,
    confirmLabel: String,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit,
    destructive: Boolean = false,
    requireExplicitPhrase: String? = null,
) {
    var phraseInput by remember { mutableStateOf("") }
    val phraseOk = requireExplicitPhrase == null || phraseInput.trim() == requireExplicitPhrase
    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false),
    ) {
        CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
            Surface(
                shape = RoundedCornerShape(TazhadSpacing.sheetRadius),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(TazhadSpacing.borderWidth, MaterialTheme.colorScheme.outlineVariant),
                modifier = Modifier
                    .fillMaxWidth(0.92f)
                    .imePadding()
                    .padding(vertical = 16.dp),
            ) {
                Column(
                    modifier = Modifier
                        .verticalScroll(rememberScrollState())
                        .padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Text(title, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                    Text(description, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    if (!requireExplicitPhrase.isNullOrBlank()) {
                        TazhadTextField(
                            value = phraseInput,
                            onValueChange = { phraseInput = it },
                            label = "تأیید عبارت",
                            placeholder = requireExplicitPhrase,
                            helperText = "برای تأیید عبارت «$requireExplicitPhrase» را بنویسید",
                            errorText = if (phraseInput.isNotBlank() && !phraseOk) "عبارت واردشده مطابقت ندارد" else null,
                        )
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        OutlinedButton(
                            onClick = onDismiss,
                            shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                            border = BorderStroke(TazhadSpacing.borderWidth, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier
                                .weight(1f)
                                .height(TazhadSpacing.buttonHeight),
                        ) {
                            Text("انصراف", style = MaterialTheme.typography.labelLarge)
                        }
                        Button(
                            onClick = onConfirm,
                            enabled = phraseOk,
                            shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                            colors = if (destructive) {
                                ButtonDefaults.buttonColors(
                                    containerColor = TazhadTheme.colors.danger,
                                    contentColor = Color.White,
                                )
                            } else {
                                ButtonDefaults.buttonColors(
                                    containerColor = TazhadTheme.colors.actionBlue,
                                    contentColor = Color.White,
                                )
                            },
                            modifier = Modifier
                                .weight(1f)
                                .height(TazhadSpacing.buttonHeight),
                        ) {
                            Text(confirmLabel, style = MaterialTheme.typography.labelLarge)
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun TazhadReauthDialog(
    actionTitle: String,
    hasPin: Boolean,
    onAuthenticated: () -> Unit,
    onDismiss: () -> Unit,
    verifyPin: (String) -> Boolean,
    onRequestBiometric: ((onSuccess: () -> Unit) -> Unit)? = null,
) {
    var pinInput by remember { mutableStateOf("") }
    var errorText by remember { mutableStateOf<String?>(null) }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false),
    ) {
        CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
            Surface(
                shape = RoundedCornerShape(TazhadSpacing.sheetRadius),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(TazhadSpacing.borderWidth, MaterialTheme.colorScheme.outlineVariant),
                modifier = Modifier
                    .fillMaxWidth(0.92f)
                    .imePadding(),
            ) {
                Column(
                    modifier = Modifier
                        .verticalScroll(rememberScrollState())
                        .padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Text("تأیید هویت مجدد", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                    Text(
                        text = "برای انجام عملیات حساس «$actionTitle»، لطفاً پین امنیتی یا اثر انگشت خود را تأیید کنید.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    if (onRequestBiometric != null) {
                        OutlinedButton(
                            onClick = { onRequestBiometric(onAuthenticated) },
                            shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                            border = BorderStroke(TazhadSpacing.borderWidth, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(TazhadSpacing.buttonHeight),
                        ) {
                            Text("تأیید با حسگر بیومتریک", style = MaterialTheme.typography.labelLarge)
                        }
                    }
                    if (hasPin) {
                        TazhadTextField(
                            value = pinInput,
                            onValueChange = {
                                pinInput = it
                                errorText = null
                            },
                            label = "پین امنیتی دستگاه",
                            placeholder = "پین عددی",
                            errorText = errorText,
                            ltrInput = true,
                            keyboardOptions = KeyboardOptions(keyboardType = androidx.compose.ui.text.input.KeyboardType.NumberPassword),
                            visualTransformation = PasswordVisualTransformation(),
                        )
                    } else if (errorText != null) {
                        Text(errorText.orEmpty(), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        OutlinedButton(
                            onClick = onDismiss,
                            shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                            border = BorderStroke(TazhadSpacing.borderWidth, MaterialTheme.colorScheme.outlineVariant),
                            modifier = Modifier
                                .weight(1f)
                                .height(TazhadSpacing.buttonHeight),
                        ) {
                            Text("لغو", style = MaterialTheme.typography.labelLarge)
                        }
                        Button(
                            onClick = {
                                if (!hasPin || verifyPin(pinInput)) {
                                    onAuthenticated()
                                } else {
                                    errorText = "پین واردشده نادرست است"
                                }
                            },
                            shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = TazhadTheme.colors.actionBlue,
                                contentColor = Color.White,
                            ),
                            modifier = Modifier
                                .weight(1f)
                                .height(TazhadSpacing.buttonHeight),
                        ) {
                            Text("تأیید و ادامه", style = MaterialTheme.typography.labelLarge)
                        }
                    }
                }
            }
        }
    }
}
