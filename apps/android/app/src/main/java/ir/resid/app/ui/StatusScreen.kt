package ir.resid.app.ui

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
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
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
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import ir.resid.app.BuildConfig
import ir.resid.app.R
import ir.resid.app.data.db.MAX_SYNC_ATTEMPTS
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
    val bannerColor = when {
        !permissionsOk || !heartbeatHealthy -> MaterialTheme.colorScheme.errorContainer
        else -> MaterialTheme.colorScheme.primaryContainer
    }
    val bannerText = when {
        !permissionsOk -> "نیازمند تکمیل دسترسی پیامک یا اعلان بانکی"
        cfg?.lastHeartbeatOk == false -> "خطا در ارسال آخرین ضربان قلب به سرور"
        else -> "متصل و آماده پایش لحظه‌ای پیامک‌ها"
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
            modifier = Modifier
                .fillMaxSize()
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                val cdBanner = stringResource(R.string.cd_status_banner)
                Card(
                    colors = CardDefaults.cardColors(containerColor = bannerColor),
                    modifier = Modifier
                        .fillMaxWidth()
                        .semantics { contentDescription = "$cdBanner: $bannerText" },
                ) {
                    Row(
                        modifier = Modifier.padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Icon(
                            imageVector = if (permissionsOk && heartbeatHealthy) Icons.Default.CheckCircle else Icons.Default.Warning,
                            contentDescription = null,
                            tint = if (permissionsOk && heartbeatHealthy) {
                                MaterialTheme.colorScheme.primary
                            } else {
                                MaterialTheme.colorScheme.error
                            },
                        )
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                text = bannerText,
                                style = MaterialTheme.typography.titleMedium,
                            )
                            Text(
                                text = "${uiState.deviceLabel.ifEmpty { "گوشی صندوق" }} • نسخه ${BuildConfig.VERSION_NAME} (${CryptoUtils.toPersianDigits(BuildConfig.VERSION_CODE.toString())})",
                                style = MaterialTheme.typography.bodySmall,
                            )
                        }
                    }
                }
            }

            if (uiState.deadLetterCount > 0) {
                item {
                    Card(
                        colors = CardDefaults.cardColors(
                            containerColor = MaterialTheme.colorScheme.errorContainer,
                        ),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                Icon(
                                    Icons.Default.Warning,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.error,
                                )
                                Text(
                                    text = "${CryptoUtils.toPersianDigits(uiState.deadLetterCount.toString())} پیام ارسال‌نشده (پس از ${CryptoUtils.toPersianDigits(MAX_SYNC_ATTEMPTS.toString())} بار تلاش ناموفق)",
                                    style = MaterialTheme.typography.titleSmall,
                                    color = MaterialTheme.colorScheme.error,
                                )
                            }
                            Text(
                                text = "این پیام‌ها به‌دلیل خطای مکرر یا عدم تطابق از صف خودکار خارج شده‌اند. پس از اطمینان از اتصال و تنظیمات، برای ارسال مجدد ضربه بزنید.",
                                style = MaterialTheme.typography.bodySmall,
                            )
                            Button(
                                onClick = onRetryDeadLetters,
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = MaterialTheme.colorScheme.error,
                                    contentColor = MaterialTheme.colorScheme.onError,
                                ),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .heightIn(min = 48.dp),
                            ) {
                                Icon(Icons.Default.Refresh, contentDescription = null)
                                Text(" تلاش مجدد برای همه (${CryptoUtils.toPersianDigits(uiState.deadLetterCount.toString())})")
                            }
                        }
                    }
                }
            }

            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Card(modifier = Modifier.weight(1f)) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            Text("پیام‌های امروز", style = MaterialTheme.typography.labelMedium)
                            Text(
                                text = "${CryptoUtils.toPersianDigits(uiState.todayRelayedCount.toString())} مورد",
                                style = MaterialTheme.typography.headlineSmall,
                                color = MaterialTheme.colorScheme.primary,
                            )
                        }
                    }
                    Card(modifier = Modifier.weight(1f)) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            Text("صف آفلاین", style = MaterialTheme.typography.labelMedium)
                            Text(
                                text = "${CryptoUtils.toPersianDigits(uiState.pendingCount.toString())} در انتظار",
                                style = MaterialTheme.typography.headlineSmall,
                            )
                        }
                    }
                }
            }

            item {
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Text(
                            text = "جزئیات همگام‌سازی",
                            style = MaterialTheme.typography.titleSmall,
                        )
                        Text(
                            text = "آخرین ضربان قلب: ${
                                cfg?.lastHeartbeatAtMs?.let {
                                    CryptoUtils.formatRelativeSecondsFa(it)
                                } ?: "ارسال نشده"
                            }",
                            style = MaterialTheme.typography.bodySmall,
                        )
                        Text(
                            text = "آخرین دریافت پیام: ${
                                uiState.lastCaptureMs?.let {
                                    CryptoUtils.formatRelativeSecondsFa(it)
                                } ?: "هنوز دریافتی ثبت نشده"
                            }",
                            style = MaterialTheme.typography.bodySmall,
                        )
                        Text(
                            text = "پکیج‌های بانکی مجاز: ${CryptoUtils.toPersianDigits(uiState.allowedPackages.size.toString())} مورد",
                            style = MaterialTheme.typography.bodySmall,
                        )
                        val watchedSlot = cfg?.watchedSimSlot ?: -1
                        Text(
                            text = "فیلتر سیم‌کارت: ${
                                if (watchedSlot < 0) "همه سیم‌کارت‌ها"
                                else "فقط سیم‌کارت ${CryptoUtils.toPersianDigits((watchedSlot + 1).toString())}"
                            }",
                            style = MaterialTheme.typography.bodySmall,
                        )

                        if (!permissionsOk) {
                            OutlinedButton(
                                onClick = onOpenDiagnostics,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(top = 6.dp)
                                    .heightIn(min = 48.dp),
                            ) {
                                Text("بررسی و رفع دسترسی‌های ناقص")
                            }
                        }

                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(top = 8.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Button(
                                onClick = onRefreshAll,
                                modifier = Modifier
                                    .weight(1f)
                                    .heightIn(min = 48.dp),
                            ) {
                                Icon(Icons.Default.Sync, contentDescription = null)
                                Text(" همگام‌سازی")
                            }
                            OutlinedButton(
                                onClick = onHeartbeatNow,
                                modifier = Modifier
                                    .weight(1f)
                                    .heightIn(min = 48.dp),
                            ) {
                                Text("ارسال ضربان")
                            }
                        }
                    }
                }
            }

            item {
                Text(
                    text = "آخرین پیام‌های ثبت‌شده (متن خام)",
                    style = MaterialTheme.typography.titleSmall,
                )
            }

            if (uiState.recentMessages.isEmpty()) {
                item {
                    Card(modifier = Modifier.fillMaxWidth()) {
                        Text(
                            text = "هنوز پیامکی دریافت نشده است؛ به محض رسیدن پیامک یا اعلان بانکی در اینجا نمایش داده می‌شود.",
                            modifier = Modifier.padding(16.dp),
                            style = MaterialTheme.typography.bodySmall,
                        )
                    }
                }
            } else {
                items(uiState.recentMessages, key = { it.dedupeHash }) { msg ->
                    Card(modifier = Modifier.fillMaxWidth()) {
                        Column(
                            modifier = Modifier.padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            val statusText = when {
                                msg.synced -> "ارسال موفق"
                                msg.attempts >= MAX_SYNC_ATTEMPTS -> "متوقف پس از ${CryptoUtils.toPersianDigits(msg.attempts.toString())} تلاش"
                                else -> "در صف (${CryptoUtils.toPersianDigits(msg.attempts.toString())})"
                            }
                            val simTag = if (msg.simSlot >= 0) " • سیم ${CryptoUtils.toPersianDigits((msg.simSlot + 1).toString())}" else ""
                            Text(
                                text = "[${if (msg.source == "sms") "پیامک" else "اعلان"}$simTag] ${msg.sender} • $statusText",
                                style = MaterialTheme.typography.labelMedium,
                                color = if (msg.synced) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error,
                            )
                            Text(
                                text = msg.body,
                                style = MaterialTheme.typography.bodySmall,
                            )
                            Text(
                                text = CryptoUtils.formatRelativeSecondsFa(msg.createdAtMs),
                                style = MaterialTheme.typography.labelSmall,
                            )
                            if (!msg.lastError.isNullOrBlank()) {
                                Text(
                                    text = "خطا: ${msg.lastError}",
                                    color = MaterialTheme.colorScheme.error,
                                    style = MaterialTheme.typography.labelSmall,
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
