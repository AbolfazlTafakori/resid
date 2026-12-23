package ir.resid.app.sales

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import ir.resid.app.data.net.DaySales

/** Sales of each day from left (oldest) to right; a tap reads out the exact number. */
@Composable
fun DailyBars(days: List<DaySales>) {
    var selected by remember(days) { mutableStateOf<DaySales?>(null) }
    val best = days.maxBy { it.grossRial }
    val shown = selected ?: best
    val bar = MaterialTheme.colorScheme.primary
    val faded = bar.copy(alpha = 0.35f)
    val axis = MaterialTheme.colorScheme.outlineVariant
    val muted = MaterialTheme.colorScheme.onSurfaceVariant

    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        if (best.grossRial > 0) {
            val title = if (selected == null) "بهترین روز" else "روز"
            Text(
                text = "$title \u2066${SalesFormat.jalaliDay(shown.day)}\u2069: " +
                    "${SalesFormat.toman(shown.grossRial)} در ${shown.paidCount} پرداخت",
                style = MaterialTheme.typography.bodySmall,
                color = muted,
            )
        }
        CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
            Canvas(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(72.dp)
                    .semantics { contentDescription = "نمودار فروش ${days.size} روز" }
                    .pointerInput(days) {
                        detectTapGestures { tap ->
                            val index = (tap.x / size.width * days.size).toInt()
                            selected = days[index.coerceIn(days.indices)]
                        }
                    },
            ) {
                val slot = size.width / days.size
                val width = (slot - 2.dp.toPx()).coerceIn(1f, 22.dp.toPx())
                val radius = CornerRadius(minOf(width / 2, 4.dp.toPx()))
                days.forEachIndexed { index, day ->
                    if (day.grossRial <= 0) return@forEachIndexed
                    val height = (size.height * day.grossRial / best.grossRial).coerceAtLeast(2.dp.toPx())
                    val topLeft = Offset(slot * index + (slot - width) / 2, size.height - height)
                    val shape = Path().apply {
                        addRoundRect(
                            RoundRect(
                                rect = Rect(topLeft, Size(width, height)),
                                topLeft = radius,
                                topRight = radius,
                            ),
                        )
                    }
                    drawPath(shape, if (selected == null || selected == day) bar else faded)
                }
                drawLine(axis, Offset(0f, size.height), Offset(size.width, size.height), 1.dp.toPx())
            }
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                listOf(days.first(), days.last()).forEach { day ->
                    Text(
                        text = SalesFormat.jalaliDay(day.day).drop(5),
                        style = MaterialTheme.typography.labelSmall,
                        color = muted,
                    )
                }
            }
        }
    }
}
