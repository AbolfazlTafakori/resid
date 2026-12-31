package ir.tazhadpay.core.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowLeft
import androidx.compose.material.icons.rounded.AccountCircle
import androidx.compose.material.icons.rounded.CalendarMonth
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material.icons.rounded.NotificationsNone
import androidx.compose.material.icons.rounded.PhoneAndroid
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Storefront
import androidx.compose.material.icons.rounded.WarningAmber
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import ir.tazhadpay.core.format.PersianFormatters
import ir.tazhadpay.core.theme.TazhadSpacing
import ir.tazhadpay.core.theme.TazhadTextTokens
import ir.tazhadpay.core.theme.TazhadTheme
import ir.tazhadpay.core.theme.TazhadWidthClass
import ir.tazhadpay.core.theme.rememberTazhadWidthClass

data class NavTabSpec(
    val id: String,
    val label: String,
    val icon: ImageVector,
)

@Composable
fun TazhadOwnerScaffold(
    title: String,
    unreadAlertsCount: Int,
    bottomItems: List<NavTabSpec>,
    selectedTabId: String,
    onSelectTab: (String) -> Unit,
    onOpenAlerts: () -> Unit,
    onOpenProfile: () -> Unit,
    snackbarHostState: SnackbarHostState,
    showBackButton: Boolean = false,
    onBack: (() -> Unit)? = null,
    content: @Composable () -> Unit,
) {
    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        snackbarHost = { SnackbarHost(hostState = snackbarHostState) },
        topBar = {
            TazhadTopBar(
                title = title,
                unreadAlertsCount = unreadAlertsCount,
                showBackButton = showBackButton,
                onBack = onBack,
                onOpenAlerts = onOpenAlerts,
                onOpenProfile = onOpenProfile,
            )
        },
        bottomBar = {
            TazhadBottomNavigation(
                items = bottomItems,
                selectedId = selectedTabId,
                onSelect = onSelectTab,
            )
        },
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            contentAlignment = Alignment.TopCenter,
        ) {
            Box(
                modifier = Modifier
                    .widthIn(max = TazhadSpacing.maxReadableContentWidth)
                    .fillMaxSize(),
            ) {
                content()
            }
        }
    }
}

@Composable
fun TazhadTopBar(
    title: String,
    unreadAlertsCount: Int,
    showBackButton: Boolean = false,
    onBack: (() -> Unit)? = null,
    onOpenAlerts: () -> Unit,
    onOpenProfile: () -> Unit,
) {
    Surface(
        color = MaterialTheme.colorScheme.surface,
        tonalElevation = 0.dp,
        shadowElevation = 0.dp,
    ) {
        Column(modifier = Modifier.statusBarsPadding()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(TazhadSpacing.appBarHeight)
                    .padding(horizontal = TazhadSpacing.md),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(
                    modifier = Modifier.weight(1f),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    if (showBackButton && onBack != null) {
                        IconButton(
                            onClick = onBack,
                            modifier = Modifier.size(TazhadSpacing.iconButtonSize),
                        ) {
                            Icon(
                                imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                                contentDescription = "بازگشت",
                                tint = MaterialTheme.colorScheme.onSurface,
                                modifier = Modifier.size(TazhadSpacing.iconMd),
                            )
                        }
                    } else {
                        TazhadEmblem(size = TazhadSpacing.logoAppBar)
                    }
                    Text(
                        text = title,
                        style = MaterialTheme.typography.headlineMedium,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    IconButton(
                        onClick = onOpenAlerts,
                        modifier = Modifier.size(TazhadSpacing.iconButtonSize),
                    ) {
                        BadgedBox(
                            badge = {
                                if (unreadAlertsCount > 0) {
                                    val badgeText = if (unreadAlertsCount > 9) "۹+" else PersianFormatters.toPersianDigits(unreadAlertsCount)
                                    Badge(
                                        containerColor = TazhadTheme.colors.danger,
                                        contentColor = Color.White,
                                    ) {
                                        Text(badgeText, style = MaterialTheme.typography.labelSmall)
                                    }
                                }
                            },
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.NotificationsNone,
                                contentDescription = "هشدارها",
                                tint = MaterialTheme.colorScheme.onSurface,
                                modifier = Modifier.size(TazhadSpacing.iconMd),
                            )
                        }
                    }
                    IconButton(
                        onClick = onOpenProfile,
                        modifier = Modifier.size(TazhadSpacing.iconButtonSize),
                    ) {
                        Box(
                            modifier = Modifier
                                .size(32.dp)
                                .clip(CircleShape)
                                .background(TazhadTheme.colors.navSelectedPill),
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.AccountCircle,
                                contentDescription = "پروفایل مالک",
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(TazhadSpacing.iconSm),
                            )
                        }
                    }
                }
            }
            HorizontalDivider(thickness = TazhadSpacing.borderWidth, color = MaterialTheme.colorScheme.outlineVariant)
        }
    }
}

@Composable
fun TazhadBottomNavigation(
    items: List<NavTabSpec>,
    selectedId: String,
    onSelect: (String) -> Unit,
) {
    Surface(
        color = MaterialTheme.colorScheme.surface,
        tonalElevation = 0.dp,
        shadowElevation = 0.dp,
    ) {
        Column(modifier = Modifier.navigationBarsPadding()) {
            HorizontalDivider(thickness = TazhadSpacing.borderWidth, color = MaterialTheme.colorScheme.outlineVariant)
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(64.dp)
                    .padding(horizontal = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                items.forEach { item ->
                    val selected = item.id == selectedId
                    val contentColor = if (selected) MaterialTheme.colorScheme.primary else TazhadTheme.colors.mutedText
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxHeight()
                            .clip(RoundedCornerShape(10.dp))
                            .clickable { onSelect(item.id) }
                            .padding(vertical = 6.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center,
                    ) {
                        Box(
                            modifier = Modifier
                                .width(46.dp)
                                .height(26.dp)
                                .clip(RoundedCornerShape(9.dp))
                                .background(if (selected) TazhadTheme.colors.navSelectedPill else Color.Transparent),
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(
                                imageVector = item.icon,
                                contentDescription = item.label,
                                tint = contentColor,
                                modifier = Modifier.size(TazhadSpacing.iconSm),
                            )
                        }
                        Spacer(Modifier.height(3.dp))
                        Text(
                            text = item.label,
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                            color = contentColor,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun SectionHeader(
    title: String,
    modifier: Modifier = Modifier,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null,
) {
    Row(
        modifier = modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(
            text = title,
            style = MaterialTheme.typography.titleLarge,
            color = MaterialTheme.colorScheme.onSurface,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f),
        )
        if (!actionLabel.isNullOrBlank() && onAction != null) {
            TextButton(
                onClick = onAction,
                contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                modifier = Modifier.defaultMinSize(minHeight = 40.dp),
            ) {
                Text(
                    text = actionLabel,
                    style = MaterialTheme.typography.labelLarge,
                    color = MaterialTheme.colorScheme.primary,
                )
            }
        }
    }
}

@Composable
fun MetricCard(
    label: String,
    value: String,
    caption: String,
    icon: ImageVector,
    tone: TazhadTone,
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null,
) {
    val (iconBg, _, iconBorder) = tazhadToneColors(tone)
    val iconColor = tazhadToneAccent(tone)
    Surface(
        onClick = onClick ?: {},
        enabled = onClick != null,
        shape = RoundedCornerShape(TazhadSpacing.cardRadius),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(TazhadSpacing.borderWidth, MaterialTheme.colorScheme.outlineVariant),
        shadowElevation = 0.dp,
        modifier = modifier.defaultMinSize(minHeight = 116.dp),
    ) {
        BoxWithConstraints(modifier = Modifier.fillMaxWidth()) {
            val tightCard = maxWidth < 190.dp
            val valueFontSize = when {
                tightCard && value.length >= 16 -> 15.sp
                tightCard && value.length >= 11 -> 16.sp
                value.length >= 16 -> 18.sp
                else -> MaterialTheme.typography.headlineSmall.fontSize
            }
            val unitSuffix = when {
                value.endsWith(" تومان") -> " تومان"
                value.endsWith(" ریال") -> " ریال"
                else -> null
            }
            val displayValue = if (unitSuffix != null) {
                val numberPart = value.removeSuffix(unitSuffix)
                buildAnnotatedString {
                    append(numberPart)
                    withStyle(
                        SpanStyle(
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Medium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        ),
                    ) {
                        append(unitSuffix)
                    }
                }
            } else {
                buildAnnotatedString { append(value) }
            }
            Column(
                modifier = Modifier.padding(TazhadSpacing.cardPadding),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Text(
                        text = label,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f),
                    )
                    Spacer(Modifier.width(8.dp))
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = iconBg,
                        border = BorderStroke(TazhadSpacing.borderWidth, iconBorder),
                        modifier = Modifier.size(32.dp),
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                imageVector = icon,
                                contentDescription = null,
                                tint = iconColor,
                                modifier = Modifier.size(18.dp),
                            )
                        }
                    }
                }
                Text(
                    text = displayValue,
                    style = MaterialTheme.typography.headlineSmall.copy(
                        fontSize = valueFontSize,
                        lineHeight = valueFontSize * 1.35f,
                    ),
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    text = caption,
                    style = MaterialTheme.typography.bodySmall,
                    color = TazhadTheme.colors.mutedText,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}

@Composable
fun AdaptiveMetricPair(
    first: @Composable (Modifier) -> Unit,
    second: @Composable (Modifier) -> Unit,
    modifier: Modifier = Modifier,
) {
    val screenWidthDp = LocalConfiguration.current.screenWidthDp
    val fontScale = LocalDensity.current.fontScale
    if (screenWidthDp < 365 || fontScale >= 1.2f) {
        Column(
            modifier = modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            first(Modifier.fillMaxWidth())
            second(Modifier.fillMaxWidth())
        }
    } else {
        Row(
            modifier = modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            first(Modifier.weight(1f))
            second(Modifier.weight(1f))
        }
    }
}

@Composable
fun QuickActionButton(
    label: String,
    icon: ImageVector,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(TazhadSpacing.borderWidth, MaterialTheme.colorScheme.outlineVariant),
        modifier = modifier.height(TazhadSpacing.buttonHeight),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(TazhadSpacing.iconSm),
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelLarge,
                color = MaterialTheme.colorScheme.onSurface,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
fun StatusBadge(
    text: String,
    tone: TazhadTone,
    modifier: Modifier = Modifier,
    icon: ImageVector? = null,
    showDot: Boolean = icon == null,
) = TazhadStatusBadge(text = text, tone = tone, modifier = modifier, icon = icon, showDot = showDot)

@Composable
fun StoreCard(
    name: String,
    slug: String,
    active: Boolean,
    todaySalesText: String,
    successfulPaymentsText: String,
    cardsAndDevicesText: String,
    webhookHealthy: Boolean,
    webhookStatusText: String,
    lastActivityText: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(TazhadSpacing.cardRadius),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(TazhadSpacing.borderWidth, MaterialTheme.colorScheme.outlineVariant),
        modifier = modifier
            .fillMaxWidth()
            .defaultMinSize(minHeight = 152.dp),
    ) {
        Column(
            modifier = Modifier.padding(TazhadSpacing.cardPadding),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(
                    modifier = Modifier.weight(1f),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = TazhadTheme.colors.navSelectedPill,
                        modifier = Modifier.size(38.dp),
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                imageVector = Icons.Rounded.Storefront,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(TazhadSpacing.iconSm),
                            )
                        }
                    }
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(
                            text = name,
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSurface,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                            Text(
                                text = slug,
                                style = MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace),
                                color = TazhadTheme.colors.mutedText,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                }
                Spacer(Modifier.width(8.dp))
                StatusBadge(
                    text = if (active) "فعال" else "تعلیق‌شده",
                    tone = if (active) TazhadTone.Success else TazhadTone.Danger,
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text("فروش امروز", style = MaterialTheme.typography.bodySmall, color = TazhadTheme.colors.mutedText)
                    Text(
                        text = todaySalesText,
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(successfulPaymentsText, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text(cardsAndDevicesText, style = MaterialTheme.typography.bodySmall, color = TazhadTheme.colors.mutedText)
                }
            }

            HorizontalDivider(thickness = TazhadSpacing.borderWidth, color = MaterialTheme.colorScheme.outlineVariant)

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(
                    modifier = Modifier.weight(1f),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .size(7.dp)
                            .clip(CircleShape)
                            .background(if (webhookHealthy) TazhadTheme.colors.success else TazhadTheme.colors.warning),
                    )
                    Text(
                        text = "$webhookStatusText · $lastActivityText",
                        style = MaterialTheme.typography.bodySmall,
                        color = TazhadTheme.colors.mutedText,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = "مشاهده جزئیات",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.primary,
                    )
                    Icon(
                        imageVector = Icons.AutoMirrored.Rounded.KeyboardArrowLeft,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(18.dp),
                    )
                }
            }
        }
    }
}

@Composable
fun TransactionRow(
    storeName: String,
    orderRef: String,
    amountText: String,
    timeText: String,
    statusLabel: String,
    tone: TazhadTone,
    onClick: (() -> Unit)? = null,
    showDivider: Boolean = true,
) {
    val dotColor = tazhadToneAccent(tone)
    Column(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .then(if (onClick != null) Modifier.clickable { onClick() } else Modifier)
                .padding(horizontal = TazhadSpacing.cardPadding, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(
                modifier = Modifier.weight(1f),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Box(
                    modifier = Modifier
                        .size(8.dp)
                        .clip(CircleShape)
                        .background(dotColor),
                )
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = storeName,
                        style = MaterialTheme.typography.bodyMedium,
                        fontWeight = FontWeight.Medium,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                        CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                            Text(
                                text = orderRef,
                                style = MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace),
                                color = TazhadTheme.colors.mutedText,
                                maxLines = 1,
                            )
                        }
                        Text(
                            text = "· $timeText",
                            style = MaterialTheme.typography.bodySmall,
                            color = TazhadTheme.colors.mutedText,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
            }
            Spacer(Modifier.width(8.dp))
            Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(
                    text = amountText,
                    style = MaterialTheme.typography.bodyMedium,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                )
                StatusBadge(text = statusLabel, tone = tone, showDot = false)
            }
        }
        if (showDivider) {
            HorizontalDivider(thickness = TazhadSpacing.borderWidth, color = MaterialTheme.colorScheme.outlineVariant)
        }
    }
}

@Composable
fun MessageRow(
    senderOrBank: String,
    maskedCard: String,
    amountText: String,
    receivedTimeText: String,
    storeName: String,
    matchingLabel: String,
    matchingTone: TazhadTone,
    showReviewAction: Boolean,
    onClick: () -> Unit,
    onReviewClick: (() -> Unit)? = null,
    modifier: Modifier = Modifier,
) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(TazhadSpacing.cardRadius),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(TazhadSpacing.borderWidth, MaterialTheme.colorScheme.outlineVariant),
        modifier = modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.padding(TazhadSpacing.cardPadding),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = senderOrBank,
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
                Spacer(Modifier.width(8.dp))
                Text(
                    text = receivedTimeText,
                    style = MaterialTheme.typography.bodySmall,
                    color = TazhadTheme.colors.mutedText,
                    maxLines = 1,
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = storeName,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
                Spacer(Modifier.width(8.dp))
                CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                    Text(
                        text = maskedCard,
                        style = MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace),
                        color = TazhadTheme.colors.mutedText,
                        maxLines = 1,
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = amountText,
                    style = MaterialTheme.typography.titleLarge,
                    color = MaterialTheme.colorScheme.primary,
                    maxLines = 1,
                )
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    StatusBadge(text = matchingLabel, tone = matchingTone)
                    if (showReviewAction && onReviewClick != null) {
                        OutlinedButton(
                            onClick = onReviewClick,
                            shape = RoundedCornerShape(10.dp),
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                            modifier = Modifier.defaultMinSize(minHeight = 36.dp),
                        ) {
                            Text("بررسی", style = MaterialTheme.typography.labelMedium)
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun DeviceRow(
    deviceName: String,
    assignedStore: String,
    statusLabel: String,
    statusTone: TazhadTone,
    lastHeartbeatText: String,
    smsPermissionOk: Boolean,
    relayRole: String,
    processedMessagesCount: Int,
    offlineOrBlockedReason: String?,
    onClick: () -> Unit,
    onMoreClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val borderColor = if (offlineOrBlockedReason != null) {
        TazhadTheme.colors.warningBorder
    } else {
        MaterialTheme.colorScheme.outlineVariant
    }
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(TazhadSpacing.cardRadius),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(TazhadSpacing.borderWidth, borderColor),
        modifier = modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.padding(TazhadSpacing.cardPadding),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(
                    modifier = Modifier.weight(1f),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = tazhadToneColors(statusTone).first,
                        modifier = Modifier.size(38.dp),
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                imageVector = Icons.Rounded.PhoneAndroid,
                                contentDescription = null,
                                tint = tazhadToneAccent(statusTone),
                                modifier = Modifier.size(TazhadSpacing.iconSm),
                            )
                        }
                    }
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(
                            text = deviceName,
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSurface,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        Text(
                            text = assignedStore,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    StatusBadge(text = statusLabel, tone = statusTone)
                    IconButton(
                        onClick = onMoreClick,
                        modifier = Modifier.size(TazhadSpacing.iconButtonSize),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.MoreVert,
                            contentDescription = "گزینه‌های بیشتر دستگاه",
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.size(TazhadSpacing.iconSm),
                        )
                    }
                }
            }

            if (!offlineOrBlockedReason.isNullOrBlank()) {
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = TazhadTheme.colors.warningContainer,
                    border = BorderStroke(TazhadSpacing.borderWidth, TazhadTheme.colors.warningBorder),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.WarningAmber,
                            contentDescription = null,
                            tint = TazhadTheme.colors.warning,
                            modifier = Modifier.size(16.dp),
                        )
                        Text(
                            text = offlineOrBlockedReason,
                            style = MaterialTheme.typography.bodySmall,
                            color = TazhadTheme.colors.onWarningContainer,
                        )
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = "نقش: $relayRole · پیام: ${PersianFormatters.toPersianDigits(processedMessagesCount)}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.weight(1f),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Spacer(Modifier.width(8.dp))
                Text(
                    text = if (smsPermissionOk) "مجوز پیامک فعال" else "مجوز نیازمند بررسی",
                    style = MaterialTheme.typography.bodySmall,
                    color = if (smsPermissionOk) TazhadTheme.colors.success else TazhadTheme.colors.danger,
                    maxLines = 1,
                )
            }

            Text(
                text = "آخرین ضربان: $lastHeartbeatText",
                style = MaterialTheme.typography.bodySmall,
                color = TazhadTheme.colors.mutedText,
            )
        }
    }
}

@Composable
fun AlertRow(
    severity: String,
    title: String,
    description: String,
    statusLabel: String,
    tone: TazhadTone,
    onClick: () -> Unit,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null,
    showDivider: Boolean = true,
) {
    val severityIcon = when (severity) {
        "critical" -> Icons.Rounded.ErrorOutline
        "warning" -> Icons.Rounded.WarningAmber
        else -> Icons.Rounded.Info
    }
    val iconTint = tazhadToneAccent(tone)

    Column(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clickable { onClick() }
                .padding(horizontal = TazhadSpacing.cardPadding, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Icon(
                imageVector = severityIcon,
                contentDescription = null,
                tint = iconTint,
                modifier = Modifier.size(TazhadSpacing.iconSm),
            )
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleSmall,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    text = description,
                    style = MaterialTheme.typography.bodySmall,
                    color = TazhadTheme.colors.mutedText,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                StatusBadge(text = statusLabel, tone = tone, showDot = false)
                if (!actionLabel.isNullOrBlank() && onAction != null) {
                    Text(
                        text = actionLabel,
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.primary,
                        modifier = Modifier
                            .clip(RoundedCornerShape(6.dp))
                            .clickable { onAction() }
                            .padding(horizontal = 4.dp, vertical = 2.dp),
                    )
                }
            }
        }
        if (showDivider) {
            HorizontalDivider(thickness = TazhadSpacing.borderWidth, color = MaterialTheme.colorScheme.outlineVariant)
        }
    }
}

@Composable
fun SearchField(
    value: String,
    onValueChange: (String) -> Unit,
    placeholder: String,
    modifier: Modifier = Modifier,
) {
    TazhadLabeledTextField(
        value = value,
        onValueChange = onValueChange,
        label = null,
        placeholder = placeholder,
        leadingIcon = Icons.Rounded.Search,
        trailingContent = if (value.isNotEmpty()) {
            {
                IconButton(
                    onClick = { onValueChange("") },
                    modifier = Modifier.size(36.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Close,
                        contentDescription = "پاک کردن جستجو",
                        tint = TazhadTheme.colors.mutedText,
                        modifier = Modifier.size(18.dp),
                    )
                }
            }
        } else {
            null
        },
        modifier = modifier,
    )
}

@Composable
fun TazhadTextField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String?,
    modifier: Modifier = Modifier,
    placeholder: String = "",
    helperText: String? = null,
    errorText: String? = null,
    successText: String? = null,
    enabled: Boolean = true,
    loading: Boolean = false,
    ltrInput: Boolean = false,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    visualTransformation: VisualTransformation = VisualTransformation.None,
    leadingIcon: ImageVector? = null,
    trailingContent: (@Composable () -> Unit)? = null,
) = TazhadLabeledTextField(
    value = value,
    onValueChange = onValueChange,
    label = label,
    modifier = modifier,
    placeholder = placeholder,
    helperText = helperText,
    errorText = errorText,
    successText = successText,
    enabled = enabled,
    loading = loading,
    ltrInput = ltrInput,
    keyboardOptions = keyboardOptions,
    visualTransformation = visualTransformation,
    leadingIcon = leadingIcon,
    trailingContent = trailingContent,
)

@Composable
fun TazhadLabeledTextField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String?,
    modifier: Modifier = Modifier,
    placeholder: String = "",
    helperText: String? = null,
    errorText: String? = null,
    successText: String? = null,
    enabled: Boolean = true,
    loading: Boolean = false,
    ltrInput: Boolean = false,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    visualTransformation: VisualTransformation = VisualTransformation.None,
    leadingIcon: ImageVector? = null,
    trailingContent: (@Composable () -> Unit)? = null,
) {
    val interactionSource = remember { MutableInteractionSource() }
    val focused by interactionSource.collectIsFocusedAsState()

    val borderColor = when {
        !enabled -> MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.7f)
        !errorText.isNullOrBlank() -> MaterialTheme.colorScheme.error
        !successText.isNullOrBlank() -> TazhadTheme.colors.success
        focused -> MaterialTheme.colorScheme.primary
        else -> MaterialTheme.colorScheme.outlineVariant
    }
    val containerColor = if (enabled) MaterialTheme.colorScheme.surface else MaterialTheme.colorScheme.surfaceContainer

    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        if (!label.isNullOrBlank()) {
            Text(
                text = label,
                style = TazhadTextTokens.fieldLabel,
                color = if (enabled) MaterialTheme.colorScheme.onSurface else TazhadTheme.colors.mutedText,
            )
        }
        Surface(
            shape = RoundedCornerShape(TazhadSpacing.inputRadius),
            color = containerColor,
            border = BorderStroke(if (focused) 1.5.dp else TazhadSpacing.borderWidth, borderColor),
            modifier = Modifier
                .fillMaxWidth()
                .height(TazhadSpacing.inputHeight),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = TazhadSpacing.screenHorizontal),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                if (leadingIcon != null) {
                    Icon(
                        imageVector = leadingIcon,
                        contentDescription = null,
                        tint = if (focused) MaterialTheme.colorScheme.primary else TazhadTheme.colors.mutedText,
                        modifier = Modifier.size(TazhadSpacing.iconSm),
                    )
                }
                Box(
                    modifier = Modifier.weight(1f),
                    contentAlignment = Alignment.CenterStart,
                ) {
                    CompositionLocalProvider(
                        LocalLayoutDirection provides if (ltrInput) LayoutDirection.Ltr else LocalLayoutDirection.current,
                    ) {
                        BasicTextField(
                            value = value,
                            onValueChange = onValueChange,
                            enabled = enabled,
                            singleLine = true,
                            textStyle = TextStyle(
                                fontFamily = if (ltrInput) FontFamily.Default else TazhadTextTokens.fieldText.fontFamily,
                                fontSize = TazhadTextTokens.fieldText.fontSize,
                                lineHeight = TazhadTextTokens.fieldText.lineHeight,
                                fontWeight = FontWeight.Normal,
                                color = if (enabled) MaterialTheme.colorScheme.onSurface else TazhadTheme.colors.mutedText,
                            ),
                            keyboardOptions = keyboardOptions,
                            visualTransformation = visualTransformation,
                            cursorBrush = SolidColor(MaterialTheme.colorScheme.primary),
                            interactionSource = interactionSource,
                            modifier = Modifier.fillMaxWidth(),
                            decorationBox = { innerTextField ->
                                if (value.isEmpty() && placeholder.isNotEmpty()) {
                                    Text(
                                        text = placeholder,
                                        style = TazhadTextTokens.fieldText,
                                        color = TazhadTheme.colors.mutedText,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                                innerTextField()
                            },
                        )
                    }
                }
                if (loading) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(16.dp),
                        strokeWidth = 2.dp,
                        color = MaterialTheme.colorScheme.primary,
                    )
                } else if (trailingContent != null) {
                    trailingContent()
                }
            }
        }
        when {
            !errorText.isNullOrBlank() -> Text(
                text = errorText,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.error,
            )
            !successText.isNullOrBlank() -> Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Icon(Icons.Rounded.CheckCircle, contentDescription = null, tint = TazhadTheme.colors.success, modifier = Modifier.size(14.dp))
                Text(
                    text = successText,
                    style = MaterialTheme.typography.bodySmall,
                    color = TazhadTheme.colors.success,
                )
            }
            !helperText.isNullOrBlank() -> Text(
                text = helperText,
                style = MaterialTheme.typography.bodySmall,
                color = TazhadTheme.colors.mutedText,
            )
        }
    }
}

data class DropdownOption<T>(
    val value: T,
    val label: String,
    val supporting: String? = null,
)

@Composable
fun <T> TazhadDropdownField(
    label: String,
    selectedLabel: String,
    options: List<DropdownOption<T>>,
    onSelect: (DropdownOption<T>) -> Unit,
    modifier: Modifier = Modifier,
    placeholder: String = "انتخاب کنید",
    helperText: String? = null,
    errorText: String? = null,
    enabled: Boolean = true,
    leadingIcon: ImageVector? = null,
) {
    var expanded by remember { mutableStateOf(false) }
    val borderColor = when {
        !enabled -> MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.7f)
        !errorText.isNullOrBlank() -> MaterialTheme.colorScheme.error
        expanded -> MaterialTheme.colorScheme.primary
        else -> MaterialTheme.colorScheme.outlineVariant
    }
    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(
            text = label,
            style = TazhadTextTokens.fieldLabel,
            color = if (enabled) MaterialTheme.colorScheme.onSurface else TazhadTheme.colors.mutedText,
        )
        Box(modifier = Modifier.fillMaxWidth()) {
            Surface(
                onClick = { if (enabled) expanded = true },
                enabled = enabled,
                shape = RoundedCornerShape(TazhadSpacing.inputRadius),
                color = if (enabled) MaterialTheme.colorScheme.surface else MaterialTheme.colorScheme.surfaceContainer,
                border = BorderStroke(if (expanded) 1.5.dp else TazhadSpacing.borderWidth, borderColor),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(TazhadSpacing.inputHeight),
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(horizontal = TazhadSpacing.screenHorizontal),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    if (leadingIcon != null) {
                        Icon(
                            imageVector = leadingIcon,
                            contentDescription = null,
                            tint = TazhadTheme.colors.mutedText,
                            modifier = Modifier.size(TazhadSpacing.iconSm),
                        )
                    }
                    Text(
                        text = selectedLabel.ifBlank { placeholder },
                        style = TazhadTextTokens.fieldText,
                        color = if (selectedLabel.isBlank()) TazhadTheme.colors.mutedText else MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f),
                    )
                    Icon(
                        imageVector = Icons.Rounded.ExpandMore,
                        contentDescription = null,
                        tint = TazhadTheme.colors.mutedText,
                        modifier = Modifier.size(TazhadSpacing.iconSm),
                    )
                }
            }
            DropdownMenu(
                expanded = expanded,
                onDismissRequest = { expanded = false },
            ) {
                options.forEach { option ->
                    val isSelected = option.label == selectedLabel
                    DropdownMenuItem(
                        text = {
                            Column {
                                Text(
                                    text = option.label,
                                    style = TazhadTextTokens.fieldText,
                                    fontWeight = if (isSelected) FontWeight.SemiBold else FontWeight.Normal,
                                )
                                if (!option.supporting.isNullOrBlank()) {
                                    Text(
                                        text = option.supporting,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = TazhadTheme.colors.mutedText,
                                    )
                                }
                            }
                        },
                        trailingIcon = if (isSelected) {
                            {
                                Icon(
                                    imageVector = Icons.Rounded.Check,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.size(18.dp),
                                )
                            }
                        } else {
                            null
                        },
                        onClick = {
                            expanded = false
                            onSelect(option)
                        },
                    )
                }
            }
        }
        when {
            !errorText.isNullOrBlank() -> Text(
                text = errorText,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.error,
            )
            !helperText.isNullOrBlank() -> Text(
                text = helperText,
                style = MaterialTheme.typography.bodySmall,
                color = TazhadTheme.colors.mutedText,
            )
        }
    }
}

@Composable
fun TazhadDateField(
    label: String,
    valueText: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    placeholder: String = "انتخاب تاریخ / بازه",
    helperText: String? = null,
    errorText: String? = null,
    enabled: Boolean = true,
) {
    val borderColor = if (!errorText.isNullOrBlank()) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.outlineVariant
    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(
            text = label,
            style = TazhadTextTokens.fieldLabel,
            color = if (enabled) MaterialTheme.colorScheme.onSurface else TazhadTheme.colors.mutedText,
        )
        Surface(
            onClick = { if (enabled) onClick() },
            enabled = enabled,
            shape = RoundedCornerShape(TazhadSpacing.inputRadius),
            color = if (enabled) MaterialTheme.colorScheme.surface else MaterialTheme.colorScheme.surfaceContainer,
            border = BorderStroke(TazhadSpacing.borderWidth, borderColor),
            modifier = Modifier
                .fillMaxWidth()
                .height(TazhadSpacing.inputHeight),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = TazhadSpacing.screenHorizontal),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Icon(
                    imageVector = Icons.Rounded.CalendarMonth,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(TazhadSpacing.iconSm),
                )
                Text(
                    text = valueText.ifBlank { placeholder },
                    style = TazhadTextTokens.fieldText,
                    color = if (valueText.isBlank()) TazhadTheme.colors.mutedText else MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
                Icon(
                    imageVector = Icons.Rounded.ExpandMore,
                    contentDescription = null,
                    tint = TazhadTheme.colors.mutedText,
                    modifier = Modifier.size(TazhadSpacing.iconSm),
                )
            }
        }
        if (!errorText.isNullOrBlank()) {
            Text(text = errorText, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        } else if (!helperText.isNullOrBlank()) {
            Text(text = helperText, style = MaterialTheme.typography.bodySmall, color = TazhadTheme.colors.mutedText)
        }
    }
}

data class FilterChipSpec(
    val id: String,
    val label: String,
)

@Composable
fun TazhadFilterChip(
    selected: Boolean,
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icon: ImageVector? = null,
) {
    FilterChip(
        selected = selected,
        onClick = onClick,
        leadingIcon = if (icon != null) {
            {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    modifier = Modifier.size(16.dp),
                )
            }
        } else {
            null
        },
        label = {
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                maxLines = 1,
            )
        },
        shape = RoundedCornerShape(10.dp),
        colors = FilterChipDefaults.filterChipColors(
            selectedContainerColor = TazhadTheme.colors.navSelectedPill,
            selectedLabelColor = MaterialTheme.colorScheme.primary,
            selectedLeadingIconColor = MaterialTheme.colorScheme.primary,
            containerColor = MaterialTheme.colorScheme.surface,
            labelColor = MaterialTheme.colorScheme.onSurfaceVariant,
            iconColor = MaterialTheme.colorScheme.onSurfaceVariant,
        ),
        border = FilterChipDefaults.filterChipBorder(
            enabled = true,
            selected = selected,
            borderColor = MaterialTheme.colorScheme.outlineVariant,
            selectedBorderColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.4f),
        ),
        modifier = modifier.defaultMinSize(minHeight = 38.dp),
    )
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun FilterChipGroup(
    chips: List<FilterChipSpec>,
    selectedId: String,
    onSelect: (String) -> Unit,
    modifier: Modifier = Modifier,
    wrapped: Boolean = false,
) {
    if (wrapped) {
        FlowRow(
            modifier = modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            chips.forEach { chip ->
                TazhadFilterChip(
                    selected = chip.id == selectedId,
                    label = chip.label,
                    onClick = { onSelect(chip.id) },
                )
            }
        }
    } else {
        Row(
            modifier = modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            chips.forEach { chip ->
                TazhadFilterChip(
                    selected = chip.id == selectedId,
                    label = chip.label,
                    onClick = { onSelect(chip.id) },
                )
            }
        }
    }
}

/**
 * Standardized keyboard-safe scrollable form and detail bottom sheet.
 * Keeps actions pinned/reachable above the IME and respects RTL layout everywhere.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TazhadBottomSheet(
    title: String,
    onDismiss: () -> Unit,
    subtitle: String? = null,
    errorSummary: String? = null,
    disabledReason: String? = null,
    primaryLabel: String? = null,
    primaryEnabled: Boolean = true,
    primaryLoading: Boolean = false,
    primaryDestructive: Boolean = false,
    onPrimaryClick: (() -> Unit)? = null,
    secondaryLabel: String? = "انصراف",
    onSecondaryClick: (() -> Unit)? = onDismiss,
    content: @Composable ColumnScope.() -> Unit,
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val maxSheetHeight = (LocalConfiguration.current.screenHeightDp * 0.90f).dp
    LaunchedEffect(sheetState) {
        runCatching { sheetState.expand() }
    }
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        contentWindowInsets = { WindowInsets(0) },
        containerColor = MaterialTheme.colorScheme.surface,
        contentColor = MaterialTheme.colorScheme.onSurface,
        shape = RoundedCornerShape(topStart = TazhadSpacing.sheetRadius, topEnd = TazhadSpacing.sheetRadius),
    ) {
        CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = maxSheetHeight)
                    .navigationBarsPadding()
                    .imePadding(),
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(start = TazhadSpacing.screenHorizontal, end = 8.dp, bottom = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(
                            text = title,
                            style = MaterialTheme.typography.titleLarge,
                            color = MaterialTheme.colorScheme.onSurface,
                        )
                        if (!subtitle.isNullOrBlank()) {
                            Text(
                                text = subtitle,
                                style = MaterialTheme.typography.bodySmall,
                                color = TazhadTheme.colors.mutedText,
                            )
                        }
                    }
                    IconButton(
                        onClick = onDismiss,
                        modifier = Modifier.size(TazhadSpacing.iconButtonSize),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Close,
                            contentDescription = "بستن",
                            tint = TazhadTheme.colors.mutedText,
                            modifier = Modifier.size(TazhadSpacing.iconSm),
                        )
                    }
                }
                HorizontalDivider(thickness = TazhadSpacing.borderWidth, color = MaterialTheme.colorScheme.outlineVariant)

                Column(
                    modifier = Modifier
                        .weight(1f, fill = false)
                        .fillMaxWidth()
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = TazhadSpacing.screenHorizontal, vertical = TazhadSpacing.md),
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    if (!errorSummary.isNullOrBlank()) {
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = TazhadTheme.colors.dangerContainer,
                            border = BorderStroke(TazhadSpacing.borderWidth, TazhadTheme.colors.dangerBorder),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Row(
                                modifier = Modifier.padding(12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.ErrorOutline,
                                    contentDescription = null,
                                    tint = TazhadTheme.colors.danger,
                                    modifier = Modifier.size(18.dp),
                                )
                                Text(
                                    text = errorSummary,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = TazhadTheme.colors.onDangerContainer,
                                )
                            }
                        }
                    }
                    content()
                    if (!disabledReason.isNullOrBlank()) {
                        Text(
                            text = disabledReason,
                            style = MaterialTheme.typography.bodySmall,
                            color = TazhadTheme.colors.mutedText,
                        )
                    }
                }

                if (!primaryLabel.isNullOrBlank() && onPrimaryClick != null) {
                    HorizontalDivider(thickness = TazhadSpacing.borderWidth, color = MaterialTheme.colorScheme.outlineVariant)
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(start = TazhadSpacing.screenHorizontal, end = TazhadSpacing.screenHorizontal, top = 12.dp, bottom = 18.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        if (!secondaryLabel.isNullOrBlank() && onSecondaryClick != null) {
                            OutlinedButton(
                                onClick = onSecondaryClick,
                                shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                                border = BorderStroke(TazhadSpacing.borderWidth, MaterialTheme.colorScheme.outlineVariant),
                                modifier = Modifier
                                    .weight(1f)
                                    .height(TazhadSpacing.buttonHeight),
                            ) {
                                Text(secondaryLabel, style = MaterialTheme.typography.labelLarge)
                            }
                        }
                        Button(
                            onClick = onPrimaryClick,
                            enabled = primaryEnabled && !primaryLoading,
                            shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
                            colors = if (primaryDestructive) {
                                ButtonDefaults.buttonColors(containerColor = TazhadTheme.colors.danger, contentColor = Color.White)
                            } else {
                                ButtonDefaults.buttonColors(containerColor = TazhadTheme.colors.actionBlue, contentColor = Color.White)
                            },
                            modifier = Modifier
                                .weight(1.25f)
                                .height(TazhadSpacing.buttonHeight),
                        ) {
                            if (primaryLoading) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(18.dp),
                                    strokeWidth = 2.dp,
                                    color = Color.White,
                                )
                                Spacer(Modifier.width(8.dp))
                            }
                            Text(primaryLabel, style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun GroupedSettingsCard(
    title: String,
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            text = title,
            style = MaterialTheme.typography.labelMedium,
            color = TazhadTheme.colors.mutedText,
            modifier = Modifier.padding(horizontal = 4.dp),
        )
        Surface(
            shape = RoundedCornerShape(TazhadSpacing.cardRadius),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(TazhadSpacing.borderWidth, MaterialTheme.colorScheme.outlineVariant),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(modifier = Modifier.fillMaxWidth(), content = content)
        }
    }
}

@Composable
fun GroupedMenuRow(
    title: String,
    description: String,
    icon: ImageVector,
    onClick: () -> Unit,
    badgeText: String? = null,
    badgeTone: TazhadTone = TazhadTone.Primary,
    showDivider: Boolean = true,
) {
    Column(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clickable { onClick() }
                .padding(horizontal = TazhadSpacing.cardPadding, vertical = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Surface(
                shape = RoundedCornerShape(10.dp),
                color = TazhadTheme.colors.navSelectedPill,
                modifier = Modifier.size(36.dp),
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        imageVector = icon,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(TazhadSpacing.iconSm),
                    )
                }
            }
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    text = description,
                    style = MaterialTheme.typography.bodySmall,
                    color = TazhadTheme.colors.mutedText,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            if (!badgeText.isNullOrBlank()) {
                StatusBadge(text = badgeText, tone = badgeTone, showDot = false)
            }
            Icon(
                imageVector = Icons.AutoMirrored.Rounded.KeyboardArrowLeft,
                contentDescription = null,
                tint = TazhadTheme.colors.mutedText,
                modifier = Modifier.size(TazhadSpacing.iconSm),
            )
        }
        if (showDivider) {
            HorizontalDivider(thickness = TazhadSpacing.borderWidth, color = MaterialTheme.colorScheme.outlineVariant)
        }
    }
}

@Composable
fun PrimaryFormButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    destructive: Boolean = false,
) {
    Button(
        onClick = onClick,
        enabled = enabled,
        shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
        colors = if (destructive) {
            ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error, contentColor = Color.White)
        } else {
            ButtonDefaults.buttonColors(containerColor = TazhadTheme.colors.actionBlue, contentColor = Color.White)
        },
        modifier = modifier
            .fillMaxWidth()
            .height(TazhadSpacing.buttonHeight),
    ) {
        Text(text, style = MaterialTheme.typography.labelLarge)
    }
}

@Composable
fun RowScope.ActionPillButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    primary: Boolean = false,
    enabled: Boolean = true,
) {
    if (primary) {
        Button(
            onClick = onClick,
            enabled = enabled,
            shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
            colors = ButtonDefaults.buttonColors(
                containerColor = TazhadTheme.colors.actionBlue,
                contentColor = Color.White,
            ),
            modifier = modifier
                .weight(1f)
                .height(TazhadSpacing.buttonHeight),
        ) {
            Text(text, style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    } else {
        OutlinedButton(
            onClick = onClick,
            enabled = enabled,
            shape = RoundedCornerShape(TazhadSpacing.buttonRadius),
            border = BorderStroke(TazhadSpacing.borderWidth, MaterialTheme.colorScheme.outlineVariant),
            modifier = modifier
                .weight(1f)
                .height(TazhadSpacing.buttonHeight),
        ) {
            Text(text, style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

// Aliases matching exact refactored component architecture naming
@Composable
fun EmptyState(
    title: String,
    description: String,
    modifier: Modifier = Modifier,
    icon: ImageVector = Icons.Rounded.Info,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null,
) = TazhadEmptyState(title = title, description = description, modifier = modifier, icon = icon, actionLabel = actionLabel, onAction = onAction)

@Composable
fun ErrorState(
    title: String,
    message: String,
    modifier: Modifier = Modifier,
    onRetry: (() -> Unit)? = null,
) = TazhadErrorBanner(title = title, message = message, modifier = modifier, onRetry = onRetry)

@Composable
fun LoadingSkeleton(count: Int = 4, modifier: Modifier = Modifier) =
    TazhadSkeletonList(count = count, modifier = modifier)

@Composable
fun ConfirmationDialog(
    title: String,
    description: String,
    confirmLabel: String,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit,
    destructive: Boolean = false,
    requireExplicitPhrase: String? = null,
) = TazhadConfirmDialog(
    title = title,
    description = description,
    confirmLabel = confirmLabel,
    onConfirm = onConfirm,
    onDismiss = onDismiss,
    destructive = destructive,
    requireExplicitPhrase = requireExplicitPhrase,
)
