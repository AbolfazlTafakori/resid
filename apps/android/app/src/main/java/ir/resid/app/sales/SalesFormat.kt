package ir.resid.app.sales

import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import java.util.Locale
import kotlin.math.abs
import kotlin.math.roundToLong

enum class ChangeDirection { UP, DOWN, SAME }

data class SalesChange(val direction: ChangeDirection, val text: String)

object SalesFormat {
    private val tehran = ZoneId.of("Asia/Tehran")

    fun number(value: Long): String = String.format(Locale.US, "%,d", value)

    /** Whole Tomans; the unique code is always a multiple of ten Rials. */
    fun toman(rial: Long): String = "${number(rial / 10)} تومان"

    /** Null when the earlier period had no sales, because there is nothing to compare with. */
    fun change(current: Long, previous: Long): SalesChange? {
        if (previous <= 0) return null
        val percent = (abs(current - previous) * 100.0 / previous).roundToLong()
        return when {
            percent == 0L -> SalesChange(ChangeDirection.SAME, "برابر با دوره قبل")
            current > previous -> SalesChange(ChangeDirection.UP, "$percent٪ بیشتر از دوره قبل")
            else -> SalesChange(ChangeDirection.DOWN, "$percent٪ کمتر از دوره قبل")
        }
    }

    /** "2026-12-23" as a Jalali "1405/10/02". */
    fun jalaliDay(isoDay: String): String =
        runCatching { jalali(LocalDate.parse(isoDay)) }.getOrDefault(isoDay)

    /** A server timestamp as Jalali date and Tehran time. */
    fun jalaliDateTime(isoInstant: String?): String? {
        if (isoInstant == null) return null
        val at = runCatching { LocalDateTime.ofInstant(Instant.parse(isoInstant), tehran) }.getOrNull()
            ?: return null
        return "${jalali(at.toLocalDate())} ${String.format(Locale.US, "%02d:%02d", at.hour, at.minute)}"
    }

    private fun jalali(date: LocalDate): String {
        val monthStarts = intArrayOf(0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334)
        val leapYear = if (date.monthValue > 2) date.year + 1 else date.year
        var days = 355666 + 365 * date.year + (leapYear + 3) / 4 - (leapYear + 99) / 100 +
            (leapYear + 399) / 400 + date.dayOfMonth + monthStarts[date.monthValue - 1]
        var year = -1595 + 33 * (days / 12053)
        days %= 12053
        year += 4 * (days / 1461)
        days %= 1461
        if (days > 365) {
            year += (days - 1) / 365
            days = (days - 1) % 365
        }
        val month = if (days < 186) 1 + days / 31 else 7 + (days - 186) / 30
        val day = 1 + if (days < 186) days % 31 else (days - 186) % 30
        return String.format(Locale.US, "%04d/%02d/%02d", year, month, day)
    }
}
