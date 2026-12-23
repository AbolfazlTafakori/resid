package ir.resid.app.sales

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.BarChart
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import ir.resid.app.data.db.ReportShopEntity
import ir.resid.app.data.net.SalesReportResponse
import ir.resid.app.data.net.ShopSales
import ir.resid.app.ui.ResidKeyValueRow
import ir.resid.app.ui.ResidRtlDialog
import ir.resid.app.ui.ResidSectionCard
import ir.resid.app.ui.ResidSectionHeader
import ir.resid.app.ui.ResidStatusTone
import ir.resid.app.ui.ResidTheme
import ir.resid.app.ui.ResidToneNote

private val periods = listOf(1 to "امروز", 7 to "7 روز", 30 to "30 روز")

/** From this many shops on, the list gets a search box; below it, scrolling is faster than typing. */
private const val SEARCH_FROM = 6

private fun shopName(item: ShopReport): String = item.report?.shop?.name ?: item.shop.name

@Composable
fun SalesScreen(
    state: SalesUiState,
    onSelectDays: (Int) -> Unit,
    onRefresh: () -> Unit,
    onConnect: (baseUrl: String, code: String) -> Unit,
    onClearConnectError: () -> Unit,
    onRemove: (ReportShopEntity) -> Unit,
    onStartRelaySetup: (() -> Unit)?,
) {
    var adding by rememberSaveable { mutableStateOf(false) }
    var removing by remember { mutableStateOf<ReportShopEntity?>(null) }
    // Which shop is being looked at on its own. A shopkeeper with one shop never leaves the list;
    // one carrying forty opens a shop and sees nothing else.
    var openShopId by rememberSaveable { mutableStateOf<String?>(null) }
    var search by rememberSaveable { mutableStateOf("") }
    val openShop = state.shops.firstOrNull { it.shop.merchantId == openShopId }
    val startAdding = {
        onClearConnectError()
        adding = true
    }

    if (openShop != null) {
        BackHandler { openShopId = null }
        ShopDetail(
            item = openShop,
            state = state,
            onSelectDays = onSelectDays,
            onRefresh = onRefresh,
            onBack = { openShopId = null },
            onRemove = { removing = openShop.shop },
        )
        removing?.let { shop ->
            RemoveShopDialog(
                shop = shop,
                onDismiss = { removing = null },
                onConfirm = {
                    onRemove(shop)
                    removing = null
                    openShopId = null
                },
            )
        }
        return
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        if (state.shops.isEmpty()) {
            EmptySales(onAdd = startAdding)
        } else {
            PeriodRow(state = state, onSelectDays = onSelectDays, onRefresh = onRefresh)
            if (state.shops.size > 1) AllShops(state)
            if (state.shops.size == 1) {
                // One shop has nowhere to drill into: everything it has is shown where it stands.
                val only = state.shops.first()
                ShopCard(item = only, loading = state.loading, onRemove = { removing = only.shop })
            } else {
                if (state.shops.size >= SEARCH_FROM) {
                    OutlinedTextField(
                        value = search,
                        onValueChange = { search = it },
                        label = { Text("جست‌وجوی فروشگاه") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
                val shown = state.shops.filter { item ->
                    val q = search.trim()
                    q.isEmpty() || shopName(item).contains(q, ignoreCase = true)
                }
                if (shown.isEmpty()) {
                    Text(
                        text = "فروشگاهی با این نام پیدا نشد.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                shown.forEach { item ->
                    ShopRow(item = item, loading = state.loading, onOpen = { openShopId = item.shop.merchantId })
                }
            }
            OutlinedButton(
                onClick = startAdding,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
            ) {
                Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                Text("افزودن فروشگاه دیگر", modifier = Modifier.padding(start = 8.dp))
            }
        }
        if (onStartRelaySetup != null) {
            TextButton(onClick = onStartRelaySetup, modifier = Modifier.fillMaxWidth()) {
                Text("می‌خواهم این گوشی پیامک بانک را هم به پنل برساند")
            }
        }
    }

    if (adding) {
        AddShopDialog(state = state, onConnect = onConnect, onDismiss = { adding = false })
    }
    removing?.let { shop ->
        RemoveShopDialog(
            shop = shop,
            onDismiss = { removing = null },
            onConfirm = {
                onRemove(shop)
                removing = null
            },
        )
    }
}

@Composable
private fun EmptySales(onAdd: () -> Unit) {
    ResidSectionCard {
        ResidSectionHeader(
            title = "فروش فروشگاه‌ها",
            subtitle = "هر فروشگاه جدا از بقیه",
            icon = Icons.Rounded.BarChart,
        )
        Text(
            text = "در پنل، صفحه «فروش و حسابداری» فروشگاه را باز کنید و «ساخت کد دسترسی» را بزنید. کد را اینجا وارد کنید تا فروش همان فروشگاه را ببینید. هر چند فروشگاه که بخواهید می‌توانید اضافه کنید.",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Button(
            onClick = onAdd,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth().heightIn(min = 50.dp),
        ) { Text("افزودن فروشگاه") }
    }
}

@Composable
private fun PeriodRow(state: SalesUiState, onSelectDays: (Int) -> Unit, onRefresh: () -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        periods.forEach { (days, label) ->
            FilterChip(
                selected = state.days == days,
                onClick = { onSelectDays(days) },
                label = { Text(label) },
            )
        }
        Row(modifier = Modifier.weight(1f), horizontalArrangement = Arrangement.End) {
            if (state.loading) {
                CircularProgressIndicator(strokeWidth = 2.dp, modifier = Modifier.padding(12.dp).size(24.dp))
            } else {
                IconButton(onClick = onRefresh) {
                    Icon(Icons.Rounded.Refresh, contentDescription = "به‌روز کردن فروش")
                }
            }
        }
    }
}

@Composable
private fun AllShops(state: SalesUiState) {
    val missing = state.shops.count { it.report == null }
    Column(verticalArrangement = Arrangement.spacedBy(2.dp), modifier = Modifier.padding(horizontal = 4.dp)) {
        Text(
            text = "جمع ${state.shops.size} فروشگاه",
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Text(text = SalesFormat.toman(state.totalRial), style = MaterialTheme.typography.headlineMedium)
        Text(
            text = "${state.totalCount} پرداخت موفق" +
                if (missing > 0 && !state.loading) "؛ بدون $missing فروشگاهی که خوانده نشد" else "",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
private fun ShopCard(item: ShopReport, loading: Boolean, onRemove: () -> Unit) {
    var expanded by rememberSaveable(item.shop.merchantId) { mutableStateOf(false) }
    val report = item.report
    ResidSectionCard {
        Text(
            text = report?.shop?.name ?: item.shop.name,
            style = MaterialTheme.typography.titleMedium,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        if (item.error != null) {
            ResidToneNote(
                title = item.error,
                tone = ResidStatusTone.Warning,
                detail = if (report != null) "عددهای زیر از آخرین بار خوانده‌شده است." else null,
            )
        }
        if (report != null) {
            ShopNumbers(report.shop)
        } else if (item.error == null && loading) {
            Text(
                text = "در حال خواندن فروش...",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        if (report != null && expanded) ShopDetails(report)
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            if (report != null) {
                TextButton(onClick = { expanded = !expanded }) {
                    Text(if (expanded) "بستن جزئیات" else "کارت‌ها و آخرین فروش‌ها")
                }
            }
            if (expanded || report == null) {
                TextButton(onClick = onRemove) {
                    Text("حذف از این گوشی", color = MaterialTheme.colorScheme.error)
                }
            }
        }
    }
}

@Composable
private fun ShopNumbers(sales: ShopSales) {
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(text = SalesFormat.toman(sales.grossRial), style = MaterialTheme.typography.headlineSmall)
        SalesFormat.change(sales.grossRial, sales.previousGrossRial)?.let { change ->
            Text(
                text = change.text,
                style = MaterialTheme.typography.labelMedium,
                color = when (change.direction) {
                    ChangeDirection.UP -> ResidTheme.colors.onSuccessContainer
                    ChangeDirection.DOWN -> ResidTheme.colors.onDangerContainer
                    ChangeDirection.SAME -> MaterialTheme.colorScheme.onSurfaceVariant
                },
            )
        }
    }
    if (sales.byDay.size > 1) DailyBars(sales.byDay)
    ResidKeyValueRow(label = "پرداخت موفق", value = SalesFormat.number(sales.paidCount.toLong()))
    ResidKeyValueRow(label = "میانگین هر پرداخت", value = SalesFormat.toman(sales.averageRial))
    if (sales.reversedCount > 0) {
        ResidKeyValueRow(
            label = "برگشت‌خورده (${sales.reversedCount} مورد)",
            value = SalesFormat.toman(sales.reversedRial),
        )
    }
    ResidKeyValueRow(
        label = "آخرین فروش",
        value = SalesFormat.jalaliDateTime(sales.lastPaidAt) ?: "هنوز فروشی ندارد",
        isLtrValue = sales.lastPaidAt != null,
    )
}

@Composable
private fun ShopDetails(report: SalesReportResponse) {
    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
    Text("فروش هر کارت", style = MaterialTheme.typography.titleSmall)
    if (report.shop.byCard.isEmpty()) NoSales()
    report.shop.byCard.forEach { card ->
        ResidKeyValueRow(
            label = "کارت ${card.cardNumberMasked.takeLast(4)} (${card.paidCount} پرداخت)",
            value = SalesFormat.toman(card.grossRial),
        )
    }
    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
    Text("آخرین فروش‌ها", style = MaterialTheme.typography.titleSmall)
    if (report.recentSales.isEmpty()) NoSales()
    report.recentSales.forEach { sale ->
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "سفارش \u2066${sale.orderRef}\u2069",
                    style = MaterialTheme.typography.bodyMedium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    text = "\u2066${SalesFormat.jalaliDateTime(sale.paidAt).orEmpty()}\u2069",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            Text(
                text = SalesFormat.toman(sale.amountRial),
                style = MaterialTheme.typography.bodyMedium,
                fontWeight = FontWeight.SemiBold,
            )
        }
    }
}

@Composable
private fun NoSales() {
    Text(
        text = "در این بازه فروشی نبوده است.",
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}

@Composable
private fun AddShopDialog(
    state: SalesUiState,
    onConnect: (baseUrl: String, code: String) -> Unit,
    onDismiss: () -> Unit,
) {
    var baseUrl by rememberSaveable { mutableStateOf(state.suggestedBaseUrl) }
    var code by rememberSaveable { mutableStateOf("") }
    val connectedBefore by rememberSaveable { mutableIntStateOf(state.connectedCount) }
    LaunchedEffect(state.connectedCount) {
        if (state.connectedCount != connectedBefore) onDismiss()
    }
    val ltr = LocalTextStyle.current.copy(textDirection = TextDirection.Ltr)

    ResidRtlDialog(
        onDismissRequest = onDismiss,
        dismissOnClickOutside = false,
        title = { Text("افزودن فروشگاه", style = MaterialTheme.typography.titleMedium) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedTextField(
                    value = baseUrl,
                    onValueChange = { baseUrl = it },
                    label = { Text("آدرس سرور") },
                    textStyle = ltr,
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = code,
                    onValueChange = { code = it.take(20) },
                    label = { Text("کد دسترسی 8 رقمی") },
                    textStyle = ltr,
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    modifier = Modifier.fillMaxWidth(),
                )
                if (state.connectError != null) {
                    ResidToneNote(title = state.connectError, tone = ResidStatusTone.Danger)
                }
            }
        },
        confirmButton = {
            Button(
                onClick = { onConnect(baseUrl, code) },
                enabled = !state.connecting && code.isNotBlank(),
                shape = RoundedCornerShape(12.dp),
            ) { Text(if (state.connecting) "در حال اتصال..." else "افزودن") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("انصراف") } },
    )
}

/**
 * One line per shop: the name, what it took, and which way that is going. Everything else waits
 * behind a tap. With one shop this would be a step backwards, so the list only uses it from two on.
 */
@Composable
private fun ShopRow(item: ShopReport, loading: Boolean, onOpen: () -> Unit) {
    val sales = item.report?.shop
    ResidSectionCard(modifier = Modifier.clickable(onClick = onOpen)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = shopName(item),
                    style = MaterialTheme.typography.titleSmall,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                val note = when {
                    item.error != null -> item.error
                    sales == null && loading -> "در حال خواندن فروش..."
                    sales == null -> null
                    else -> "${SalesFormat.number(sales.paidCount.toLong())} پرداخت موفق"
                }
                if (note != null) {
                    Text(
                        text = note,
                        style = MaterialTheme.typography.bodySmall,
                        color = if (item.error != null) {
                            ResidTheme.colors.onDangerContainer
                        } else {
                            MaterialTheme.colorScheme.onSurfaceVariant
                        },
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
            if (sales != null) {
                Column(horizontalAlignment = Alignment.End) {
                    Text(
                        text = SalesFormat.toman(sales.grossRial),
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold,
                    )
                    SalesFormat.change(sales.grossRial, sales.previousGrossRial)?.let { change ->
                        Text(
                            text = change.text,
                            style = MaterialTheme.typography.labelSmall,
                            color = when (change.direction) {
                                ChangeDirection.UP -> ResidTheme.colors.onSuccessContainer
                                ChangeDirection.DOWN -> ResidTheme.colors.onDangerContainer
                                ChangeDirection.SAME -> MaterialTheme.colorScheme.onSurfaceVariant
                            },
                        )
                    }
                }
            }
        }
    }
}

/** One shop, alone on the screen, with the period controls to hand so the figures can be read. */
@Composable
private fun ShopDetail(
    item: ShopReport,
    state: SalesUiState,
    onSelectDays: (Int) -> Unit,
    onRefresh: () -> Unit,
    onBack: () -> Unit,
    onRemove: () -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        TextButton(onClick = onBack) { Text("بازگشت به فهرست فروشگاه‌ها") }
        Text(
            text = shopName(item),
            style = MaterialTheme.typography.titleLarge,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
        )
        PeriodRow(state = state, onSelectDays = onSelectDays, onRefresh = onRefresh)
        if (item.error != null) {
            ResidToneNote(
                title = item.error,
                tone = ResidStatusTone.Warning,
                detail = if (item.report != null) "عددهای زیر از آخرین بار خوانده‌شده است." else null,
            )
        }
        val report = item.report
        if (report != null) {
            ResidSectionCard {
                ShopNumbers(report.shop)
            }
            ResidSectionCard {
                ShopDetails(report)
            }
        } else if (item.error == null && state.loading) {
            Text(
                text = "در حال خواندن فروش...",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        TextButton(onClick = onRemove, modifier = Modifier.fillMaxWidth()) {
            Text("حذف از این گوشی", color = MaterialTheme.colorScheme.error)
        }
    }
}

/** Asked the same way wherever a shop is dropped, so the warning never differs between screens. */
@Composable
private fun RemoveShopDialog(shop: ReportShopEntity, onDismiss: () -> Unit, onConfirm: () -> Unit) {
    ResidRtlDialog(
        onDismissRequest = onDismiss,
        title = { Text("حذف از این گوشی", style = MaterialTheme.typography.titleMedium) },
        text = {
            Text(
                "«${shop.name}» از این گوشی برداشته می‌شود. خود فروشگاه و فروش آن دست نمی‌خورد. برای دیدن دوباره، کد تازه لازم است.",
                style = MaterialTheme.typography.bodyMedium,
            )
        },
        confirmButton = {
            Button(onClick = onConfirm, shape = RoundedCornerShape(12.dp)) { Text("حذف") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("انصراف") } },
    )
}
