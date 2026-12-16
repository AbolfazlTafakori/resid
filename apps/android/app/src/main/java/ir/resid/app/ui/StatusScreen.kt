package ir.resid.app.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Inbox
import androidx.compose.material.icons.rounded.MarkEmailRead
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material.icons.rounded.Sensors
import androidx.compose.material.icons.rounded.Sync
import androidx.compose.material.icons.rounded.WarningAmber
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import ir.resid.app.BuildConfig
import ir.resid.app.R
import ir.resid.app.data.db.MAX_SYNC_ATTEMPTS
import ir.resid.app.data.db.PendingMessageEntity
import ir.resid.app.data.net.CryptoUtils
import kotlinx.coroutines.delay

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun StatusScreen(
    uiState: RelayUiState,
    diagnostics: DiagnosticsState,
    onRefreshAll: () -> Unit,
    onHeartbeatNow: () -> Unit,
    onRetryDeadLetters: () -> Unit,
    onOpenDiagnostics: () -> Unit,
) {
    val cfg = uiState.config
    var isRefreshing by remember { mutableStateOf(false) }

    // 15-second automatic status & diagnostics refresh
    LaunchedEffect(Unit) {
        while (true) {
            delay(15_000L)
            onRefreshAll()
        }
    }

    val permissionsOk = diagnostics.receiveSmsGranted && diagnostics.notificationListenerEnabled
    val heartbeatHealthy = cfg?.lastHeartbeatOk != false
    val bannerTone = when {
        !heartbeatHealthy -> ResidStatusTone.Danger
        !permissionsOk -> ResidStatusTone.Warning
        else -> ResidStatusTone.Success
    }
    val bannerText = when {
        !permissionsOk -> "نیازمند تکمیل دسترسی پیامک یا اعلان بانکی"
        cfg?.lastHeartbeatOk == false -> "خطا در ارسال آخرین ضربان قلب به سرور"
        else -> "متصل و آماده پایش لحظه‌ای پیامک‌ها"
    }
    val bannerPill = when {
        !permissionsOk || !heartbeatHealthy -> "نیازمند بررسی"
        else -> "عملیاتی"
    }

    PullToRefreshBox(
        isRefreshing = isRefreshing,
        onRefresh = {
            isRefreshing = true
            onRefreshAll()
            isRefreshing = false
        },
        modifier = Modifier.fillMaxSize(),
    ) {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            item {
                val cdBanner = stringResource(R.string.cd_status_banner)
                ResidHeroBanner(
                    title = bannerText,
                    subtitle = "${uiState.deviceLabel.ifEmpty { "گوشی صندوق" }} • نسخه ${BuildConfig.VERSION_NAME} (${CryptoUtils.toPersianDigits(BuildConfig.VERSION_CODE.toString())})",
                    tone = bannerTone,
                    icon = if (permissionsOk && heartbeatHealthy) {
                        Icons.Rounded.CheckCircle
                    } else {
                        Icons.Rounded.WarningAmber
                    },
                    semanticsText = "$cdBanner: $bannerText",
                    trailingPillText = bannerPill,
                    footer = if (!permissionsOk) {
                        {
                            OutlinedButton(
                                onClick = onOpenDiagnostics,
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(min = 44.dp),
                            ) {
                                Text("بررسی و رفع دسترسی‌های ناقص")
                            }
                        }
                    } else {
                        null
                    },
                )
            }

            if (uiState.deadLetterCount > 0) {
                item {
                    ResidHeroBanner(
                        title = "${CryptoUtils.toPersianDigits(uiState.deadLetterCount.toString())} پیام ارسال‌نشده (پس از ${CryptoUtils.toPersianDigits(MAX_SYNC_ATTEMPTS.toString())} بار تلاش ناموفق)",
                        subtitle = "این پیام‌ها به‌دلیل خطای مکرر یا عدم تطابق از صف خودکار خارج شده‌اند. پس از اطمینان از اتصال، برای ارسال مجدد ضربه بزنید.",
                        tone = ResidStatusTone.Danger,
                        icon = Icons.Rounded.WarningAmber,
                        trailingPillText = "صف متوقف",
                        footer = {
                            Button(
                                onClick = onRetryDeadLetters,
                                shape = RoundedCornerShape(12.dp),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = MaterialTheme.colorScheme.error,
                                    contentColor = MaterialTheme.colorScheme.onError,
                                ),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(min = 46.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Refresh,
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp),
                                )
                                Spacer(Modifier.width(8.dp))
                                Text("تلاش مجدد برای همه (${CryptoUtils.toPersianDigits(uiState.deadLetterCount.toString())})")
                            }
                        },
                    )
                }
            }

            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    ResidMetricCard(
                        label = "پیام‌های امروز",
                        value = "${CryptoUtils.toPersianDigits(uiState.todayRelayedCount.toString())} مورد",
                        icon = Icons.Rounded.MarkEmailRead,
                        tone = ResidStatusTone.Success,
                        helper = "همگام‌سازی موفق",
                        modifier = Modifier.weight(1f),
                    )
                    ResidMetricCard(
                        label = "صف آفلاین",
                        value = "${CryptoUtils.toPersianDigits(uiState.pendingCount.toString())} مورد",
                        icon = Icons.Rounded.Schedule,
                        tone = if (uiState.pendingCount > 0) ResidStatusTone.Warning else ResidStatusTone.Neutral,
                        helper = if (uiState.pendingCount > 0) "در انتظار ارسال" else "صف خالی است",
                        modifier = Modifier.weight(1f),
                    )
                }
            }

            item {
                val watchedSlot = cfg?.watchedSimSlot ?: -1
                ResidSectionCard {
                    ResidSectionHeader(
                        title = "جزئیات همگام‌سازی",
                        subtitle = "وضعیت ضربان قلب و پایش کانال‌های بانکی",
                        icon = Icons.Rounded.Sensors,
                        iconTone = if (heartbeatHealthy) ResidStatusTone.Success else ResidStatusTone.Danger,
                    )

                    Column {
                        ResidKeyValueRow(
                            label = "آخرین ضربان قلب",
                            value = cfg?.lastHeartbeatAtMs?.let {
                                CryptoUtils.formatRelativeSecondsFa(it)
                            } ?: "ارسال نشده",
                            showDividerBelow = true,
                        )
                        ResidKeyValueRow(
                            label = "آخرین دریافت پیام",
                            value = uiState.lastCaptureMs?.let {
                                CryptoUtils.formatRelativeSecondsFa(it)
                            } ?: "هنوز دریافتی ثبت نشده",
                            showDividerBelow = true,
                        )
                        ResidKeyValueRow(
                            label = "پکیج‌های بانکی مجاز",
                            value = "${CryptoUtils.toPersianDigits(uiState.allowedPackages.size.toString())} مورد",
                            showDividerBelow = true,
                        )
                        ResidKeyValueRow(
                            label = "فیلتر سیم‌کارت",
                            value = if (watchedSlot < 0) {
                                "همه سیم‌کارت‌ها"
                            } else {
                                "فقط سیم‌کارت ${CryptoUtils.toPersianDigits((watchedSlot + 1).toString())}"
                            },
                            showDividerBelow = false,
                        )
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Button(
                            onClick = onRefreshAll,
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier
                                .weight(1f)
                                .heightIn(min = 46.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Sync,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp),
                            )
                            Spacer(Modifier.width(6.dp))
                            Text("همگام‌سازی")
                        }
                        OutlinedButton(
                            onClick = onHeartbeatNow,
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier
                                .weight(1f)
                                .heightIn(min = 46.dp),
                        ) {
                            Text("ارسال ضربان")
                        }
                    }
                }
            }

            item {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    Text(
                        text = "آخرین پیام‌های ثبت‌شده (متن خام)",
                        style = MaterialTheme.typography.titleSmall,
                        color = MaterialTheme.colorScheme.onSurface,
                    )
                    ResidStatusPill(
                        text = "${CryptoUtils.toPersianDigits(uiState.recentMessages.size.toString())} مورد",
                        tone = ResidStatusTone.Neutral,
                        showDot = false,
                    )
                }
            }

            if (uiState.recentMessages.isEmpty()) {
                item {
                    ResidSectionCard(
                        containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            Surface(
                                shape = RoundedCornerShape(14.dp),
                                color = MaterialTheme.colorScheme.surfaceContainerHigh,
                                modifier = Modifier.size(44.dp),
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(
                                        imageVector = Icons.Rounded.Inbox,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                        modifier = Modifier.size(22.dp),
                                    )
                                }
                            }
                            Text(
                                text = "هنوز پیامکی دریافت نشده است؛ به محض رسیدن پیامک یا اعلان بانکی در اینجا نمایش داده می‌شود.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.weight(1f),
                            )
                        }
                    }
                }
            } else {
                items(uiState.recentMessages, key = { it.dedupeHash }) { msg ->
                    RecentMessageCard(msg = msg)
                }
            }
        }
    }
}

@Composable
private fun RecentMessageCard(msg: PendingMessageEntity) {
    val (statusText, statusTone) = when {
        msg.synced -> "ارسال موفق" to ResidStatusTone.Success
        msg.attempts >= MAX_SYNC_ATTEMPTS -> {
            "متوقف (${CryptoUtils.toPersianDigits(msg.attempts.toString())} تلاش)" to ResidStatusTone.Danger
        }
        else -> {
            "در صف (${CryptoUtils.toPersianDigits(msg.attempts.toString())})" to ResidStatusTone.Warning
        }
    }
    val channelLabel = if (msg.source == "sms") "پیامک" else "اعلان"

    ResidSectionCard(contentPadding = PaddingValues(14.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                modifier = Modifier.weight(1f),
            ) {
                ResidStatusPill(
                    text = channelLabel,
                    tone = ResidStatusTone.Info,
                    showDot = false,
                )
                if (msg.simSlot >= 0) {
                    ResidStatusPill(
                        text = "سیم ${CryptoUtils.toPersianDigits((msg.simSlot + 1).toString())}",
                        tone = ResidStatusTone.Neutral,
                        showDot = false,
                    )
                }
                Text(
                    text = msg.sender,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Spacer(Modifier.width(8.dp))
            ResidStatusPill(
                text = statusText,
                tone = statusTone,
                showDot = true,
            )
        }

        Surface(
            shape = RoundedCornerShape(12.dp),
            color = MaterialTheme.colorScheme.surfaceContainerLow,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
            modifier = Modifier.fillMaxWidth(),
        ) {
            Text(
                text = msg.body,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurface,
                modifier = Modifier.padding(10.dp),
            )
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(
                text = CryptoUtils.formatRelativeSecondsFa(msg.createdAtMs),
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }

        if (!msg.lastError.isNullOrBlank()) {
            Surface(
                shape = RoundedCornerShape(10.dp),
                color = ResidTheme.colors.dangerContainer,
                border = BorderStroke(1.dp, ResidTheme.colors.dangerBorder),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(
                    text = "خطا: ${msg.lastError}",
                    color = ResidTheme.colors.onDangerContainer,
                    style = MaterialTheme.typography.labelSmall,
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                )
            }
        }
    }
}
