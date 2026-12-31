package ir.tazhadpay.core.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.BatteryAlert
import androidx.compose.material.icons.rounded.BatteryChargingFull
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.NotificationsOff
import androidx.compose.material.icons.rounded.PhoneAndroid
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material.icons.rounded.Storefront
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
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
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import ir.tazhadpay.core.R
import ir.tazhadpay.core.format.PersianFormatters
import ir.tazhadpay.core.theme.TazhadSpacing
import ir.tazhadpay.core.theme.TazhadTheme

@Composable
fun TazhadKeyValueRow(
    label: String,
    value: String,
    modifier: Modifier = Modifier,
    ltrValue: Boolean = false,
    monospace: Boolean = false,
    showDivider: Boolean = true,
    valueColor: Color = MaterialTheme.colorScheme.onSurface,
) {
    Column(modifier = modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(
                text = label,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.weight(0.45f),
            )
            Spacer(Modifier.width(8.dp))
            val style = if (monospace) {
                MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace)
            } else {
                MaterialTheme.typography.bodyMedium
            }
            CompositionLocalProvider(
                LocalLayoutDirection provides if (ltrValue) LayoutDirection.Ltr else LocalLayoutDirection.current,
            ) {
                Text(
                    text = value,
                    style = style,
                    fontWeight = FontWeight.Medium,
                    color = valueColor,
                    textAlign = if (ltrValue) TextAlign.Left else TextAlign.End,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(0.55f),
                )
            }
        }
        if (showDivider) {
            HorizontalDivider(thickness = 0.75.dp, color = MaterialTheme.colorScheme.outlineVariant)
        }
    }
}

/**
 * Masked-by-default sensitive row. Prevents exposing full card PANs, SHEBA, or keys in list views
 * unless the user explicitly toggles reveal (which can be paired with re-auth when enabled).
 */
@Composable
fun TazhadMaskedValueRow(
    label: String,
    maskedValue: String,
    fullValue: String?,
    modifier: Modifier = Modifier,
    allowReveal: Boolean = false,
    allowCopy: Boolean = false,
    onRequestReveal: ((onGranted: () -> Unit) -> Unit)? = null,
) {
    val context = LocalContext.current
    var revealed by remember(maskedValue, fullValue) { mutableStateOf(false) }
    val shown = if (revealed && !fullValue.isNullOrBlank()) fullValue else maskedValue

    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(label, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                Text(
                    text = shown,
                    style = MaterialTheme.typography.bodyMedium.copy(fontFamily = FontFamily.Monospace),
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            if (allowReveal && !fullValue.isNullOrBlank()) {
                IconButton(
                    onClick = {
                        if (revealed) {
                            revealed = false
                        } else if (onRequestReveal != null) {
                            onRequestReveal { revealed = true }
                        } else {
                            revealed = true
                        }
                    },
                    modifier = Modifier.size(TazhadSpacing.touchTargetMin),
                ) {
                    Icon(
                        imageVector = if (revealed) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility,
                        contentDescription = stringResource(R.string.cd_masked_value_toggle),
                    )
                }
            }
            if (allowCopy && !fullValue.isNullOrBlank()) {
                IconButton(
                    onClick = {
                        val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                        cm.setPrimaryClip(ClipData.newPlainText(label, fullValue))
                        Toast.makeText(context, "$label کپی شد", Toast.LENGTH_SHORT).show()
                    },
                    modifier = Modifier.size(TazhadSpacing.touchTargetMin),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.ContentCopy,
                        contentDescription = stringResource(R.string.cd_copy_value),
                    )
                }
            }
        }
    }
}

data class AuditTimelineStep(
    val title: String,
    val detail: String,
    val timestampText: String,
    val tone: TazhadTone,
    val completed: Boolean = true,
)

@Composable
fun TazhadAuditTimeline(
    steps: List<AuditTimelineStep>,
    modifier: Modifier = Modifier,
) {
    Column(modifier = modifier.fillMaxWidth()) {
        steps.forEachIndexed { index, step ->
            val accent = tazhadToneAccent(step.tone)
            val isLast = index == steps.lastIndex
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    modifier = Modifier.width(20.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .padding(top = 4.dp)
                            .size(12.dp)
                            .clip(CircleShape)
                            .background(if (step.completed) accent else MaterialTheme.colorScheme.outlineVariant),
                    )
                    if (!isLast) {
                        Box(
                            modifier = Modifier
                                .width(2.dp)
                                .height(42.dp)
                                .background(MaterialTheme.colorScheme.outlineVariant),
                        )
                    }
                }
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .padding(bottom = if (isLast) 0.dp else 12.dp),
                    verticalArrangement = Arrangement.spacedBy(2.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = step.title,
                            style = MaterialTheme.typography.titleSmall,
                            color = MaterialTheme.colorScheme.onSurface,
                        )
                        Text(
                            text = step.timestampText,
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Text(
                        text = step.detail,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun TazhadStoreCard(
    name: String,
    slug: String,
    statusText: String,
    statusTone: TazhadTone,
    salesSummary: String,
    paymentsCountText: String,
    pendingAndUnmatchedText: String,
    cardsAndDevicesText: String,
    webhookHealthText: String,
    webhookHealthy: Boolean,
    lastActivityText: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(TazhadSpacing.cardRadius),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Top,
            ) {
                Row(
                    modifier = Modifier.weight(1f),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = TazhadTheme.colors.infoContainer,
                        border = BorderStroke(1.dp, TazhadTheme.colors.infoBorder),
                        modifier = Modifier.size(40.dp),
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(Icons.Rounded.Storefront, contentDescription = null, tint = TazhadTheme.colors.info)
                        }
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(name, style = MaterialTheme.typography.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                            Text(
                                text = slug,
                                style = MaterialTheme.typography.labelSmall.copy(fontFamily = FontFamily.Monospace),
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                }
                TazhadStatusBadge(text = statusText, tone = statusTone)
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = salesSummary,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.ExtraBold,
                    color = MaterialTheme.colorScheme.primary,
                )
                Text(
                    text = paymentsCountText,
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }

            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                TazhadStatusBadge(text = pendingAndUnmatchedText, tone = TazhadTone.Neutral, showDot = false)
                TazhadStatusBadge(text = cardsAndDevicesText, tone = TazhadTone.Primary, showDot = false)
                TazhadStatusBadge(
                    text = webhookHealthText,
                    tone = if (webhookHealthy) TazhadTone.Success else TazhadTone.Warning,
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = "آخرین فعالیت: $lastActivityText",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Text(
                    text = "مشاهده جزئیات",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.primary,
                )
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun TazhadDeviceHealthRow(
    deviceName: String,
    storeName: String,
    healthLabel: String,
    healthTone: TazhadTone,
    batteryPercent: Int?,
    networkLabel: String,
    notifPermissionOk: Boolean,
    queueDepth: Int,
    lastHeartbeatText: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(TazhadSpacing.cardRadius),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(
            width = 1.dp,
            color = if (healthTone == TazhadTone.Danger) TazhadTheme.colors.dangerBorder else MaterialTheme.colorScheme.outlineVariant,
        ),
        modifier = modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(
                    modifier = Modifier.weight(1f),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(Icons.Rounded.PhoneAndroid, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                    Column(modifier = Modifier.weight(1f)) {
                        Text(deviceName, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(storeName, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
                TazhadStatusBadge(text = healthLabel, tone = healthTone)
            }
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                val lowBat = batteryPercent != null && batteryPercent < 20
                TazhadStatusBadge(
                    text = batteryPercent?.let { "باتری ${PersianFormatters.toPersianDigits(it)}٪" } ?: "باتری نامشخص",
                    tone = if (lowBat) TazhadTone.Danger else TazhadTone.Neutral,
                    icon = if (lowBat) Icons.Rounded.BatteryAlert else Icons.Rounded.BatteryChargingFull,
                )
                TazhadStatusBadge(text = networkLabel.ifBlank { "شبکه نامشخص" }, tone = TazhadTone.Neutral, showDot = false)
                TazhadStatusBadge(
                    text = if (notifPermissionOk) "اعلان فعال" else "اعلان غیرفعال",
                    tone = if (notifPermissionOk) TazhadTone.Success else TazhadTone.Danger,
                    icon = if (notifPermissionOk) Icons.Rounded.NotificationsActive else Icons.Rounded.NotificationsOff,
                )
                if (queueDepth > 0) {
                    TazhadStatusBadge(
                        text = "${PersianFormatters.toPersianDigits(queueDepth)} در صف ارسال",
                        tone = TazhadTone.Warning,
                        icon = Icons.Rounded.Schedule,
                    )
                }
            }
            Text(
                text = "آخرین ضربان قلب: $lastHeartbeatText",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun TazhadMessageRow(
    bankName: String,
    maskedSender: String,
    maskedCard: String,
    amountText: String,
    receivedTimeText: String,
    sourceDeviceName: String,
    storeCandidateName: String,
    statusLabel: String,
    statusTone: TazhadTone,
    confidenceLabel: String,
    duplicateStatusLabel: String?,
    orderRef: String?,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(TazhadSpacing.cardRadius),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        modifier = modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(bankName, style = MaterialTheme.typography.titleSmall)
                    Text(
                        text = "$storeCandidateName · دستگاه: $sourceDeviceName",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                TazhadStatusBadge(text = statusLabel, tone = statusTone)
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = amountText,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.ExtraBold,
                    color = MaterialTheme.colorScheme.primary,
                )
                Text(
                    text = receivedTimeText,
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }

            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                TazhadStatusBadge(text = "فرستنده: $maskedSender", tone = TazhadTone.Neutral, showDot = false)
                TazhadStatusBadge(text = "کارت: $maskedCard", tone = TazhadTone.Neutral, showDot = false)
                TazhadStatusBadge(text = confidenceLabel, tone = TazhadTone.Primary, showDot = false)
                if (!duplicateStatusLabel.isNullOrBlank()) {
                    TazhadStatusBadge(text = duplicateStatusLabel, tone = TazhadTone.Warning)
                }
                if (!orderRef.isNullOrBlank()) {
                    TazhadStatusBadge(text = "سفارش: $orderRef", tone = TazhadTone.Success, icon = Icons.Rounded.CheckCircle)
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TazhadFilterSheet(
    title: String,
    onDismiss: () -> Unit,
    onReset: (() -> Unit)? = null,
    onApply: (() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    TazhadBottomSheet(
        title = title,
        onDismiss = onDismiss,
        primaryLabel = if (onApply != null) "اعمال فیلتر" else null,
        onPrimaryClick = onApply,
        secondaryLabel = if (onReset != null) "پاک‌سازی" else "بستن",
        onSecondaryClick = {
            if (onReset != null) onReset() else onDismiss()
        },
        content = content,
    )
}

enum class PeriodPreset(val days: Int, val labelFa: String) {
    TODAY(1, "امروز"),
    SEVEN_DAYS(7, "۷ روز"),
    THIRTY_DAYS(30, "۳۰ روز"),
    CUSTOM(0, "بازه دلخواه"),
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun TazhadJalaliDateRangePicker(
    preset: PeriodPreset,
    customFromJalali: String,
    customToJalali: String,
    onSelectPreset: (PeriodPreset) -> Unit,
    onApplyCustom: (from: String, to: String) -> Unit,
    onDismiss: () -> Unit,
) {
    var draftFrom by remember(customFromJalali) { mutableStateOf(customFromJalali) }
    var draftTo by remember(customToJalali) { mutableStateOf(customToJalali) }
    var validationError by remember { mutableStateOf<String?>(null) }
    val jalaliRegex = Regex("""^1[34]\d{2}/(0[1-9]|1[0-2])/(0[1-9]|[12]\d|3[01])$""")

    TazhadBottomSheet(
        title = "انتخاب بازه زمانی",
        subtitle = "تقویم شمسی · انتخاب بازه آماده یا سفارشی",
        onDismiss = onDismiss,
        errorSummary = validationError,
        primaryLabel = "اعمال بازه شمسی",
        onPrimaryClick = {
            val f = PersianFormatters.normalizeDigits(draftFrom.trim())
            val t = PersianFormatters.normalizeDigits(draftTo.trim())
            if (!jalaliRegex.matches(f) || !jalaliRegex.matches(t)) {
                validationError = "فرمت تاریخ باید YYYY/MM/DD باشد (مثال: 1405/10/01)"
            } else if (f > t) {
                validationError = "تاریخ شروع نمی‌تواند از تاریخ پایان بزرگ‌تر باشد"
            } else {
                onApplyCustom(f, t)
                onDismiss()
            }
        },
        secondaryLabel = "انصراف",
        onSecondaryClick = onDismiss,
    ) {
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            listOf(PeriodPreset.TODAY, PeriodPreset.SEVEN_DAYS, PeriodPreset.THIRTY_DAYS).forEach { p ->
                TazhadFilterChip(
                    selected = preset == p,
                    label = p.labelFa,
                    onClick = {
                        onSelectPreset(p)
                        onDismiss()
                    },
                )
            }
        }
        HorizontalDivider(thickness = TazhadSpacing.borderWidth, color = MaterialTheme.colorScheme.outlineVariant)
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            TazhadTextField(
                value = draftFrom,
                onValueChange = {
                    draftFrom = it
                    validationError = null
                },
                label = "از تاریخ (شمسی)",
                placeholder = "1405/10/01",
                ltrInput = true,
                modifier = Modifier.weight(1f),
            )
            TazhadTextField(
                value = draftTo,
                onValueChange = {
                    draftTo = it
                    validationError = null
                },
                label = "تا تاریخ (شمسی)",
                placeholder = "1405/10/10",
                ltrInput = true,
                modifier = Modifier.weight(1f),
            )
        }
    }
}

data class ChartPoint(
    val labelFa: String,
    val value: Long,
)

@Composable
fun TazhadCompactLineChart(
    points: List<ChartPoint>,
    modifier: Modifier = Modifier,
    lineColor: Color = MaterialTheme.colorScheme.primary,
) {
    if (points.isEmpty()) {
        TazhadEmptyState(
            title = "داده‌ای برای نمودار موجود نیست",
            description = "در بازه انتخاب‌شده تراکنش ثبت‌شده‌ای وجود ندارد.",
            modifier = modifier,
        )
        return
    }
    val maxVal = (points.maxOfOrNull { it.value } ?: 0L).coerceAtLeast(1L)
    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Canvas(
            modifier = Modifier
                .fillMaxWidth()
                .height(140.dp),
        ) {
            val w = size.width
            val h = size.height
            val stepX = if (points.size <= 1) w else w / (points.size - 1)
            val coords = points.mapIndexed { idx, pt ->
                val ratio = pt.value.toFloat() / maxVal.toFloat()
                Offset(
                    x = if (points.size == 1) w / 2f else idx * stepX,
                    y = h - (ratio * (h - 24f)) - 12f,
                )
            }
            val linePath = Path().apply {
                coords.forEachIndexed { idx, offset ->
                    if (idx == 0) moveTo(offset.x, offset.y) else lineTo(offset.x, offset.y)
                }
            }
            val fillPath = Path().apply {
                addPath(linePath)
                coords.lastOrNull()?.let { lineTo(it.x, h) }
                coords.firstOrNull()?.let { lineTo(it.x, h) }
                close()
            }
            drawPath(
                path = fillPath,
                brush = Brush.verticalGradient(
                    listOf(lineColor.copy(alpha = 0.22f), lineColor.copy(alpha = 0.01f)),
                ),
            )
            drawPath(
                path = linePath,
                color = lineColor,
                style = Stroke(width = 6f, cap = StrokeCap.Round),
            )
            coords.forEach { pt ->
                drawCircle(color = Color.White, radius = 9f, center = pt)
                drawCircle(color = lineColor, radius = 6f, center = pt)
            }
        }
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            val first = points.first()
            val mid = points[points.size / 2]
            val last = points.last()
            Text(first.labelFa, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            if (points.size > 2) {
                Text(mid.labelFa, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (points.size > 1) {
                Text(last.labelFa, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}
