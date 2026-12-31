package ir.tazhadpay.core.format

import java.text.NumberFormat
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime
import java.util.Locale

enum class CurrencyDisplayMode {
    TOMAN,
    RIAL,
}

object PersianFormatters {
    private val PERSIAN_DIGITS = charArrayOf('۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹')
    private val TEHRAN_ZONE: ZoneId = ZoneId.of("Asia/Tehran")
    private val PERSIAN_MONTHS = arrayOf(
        "فروردین",
        "اردیبهشت",
        "خرداد",
        "تیر",
        "مرداد",
        "شهریور",
        "مهر",
        "آبان",
        "آذر",
        "دی",
        "بهمن",
        "اسفند",
    )

    val BANK_LABELS_FA: Map<String, String> = mapOf(
        "melli" to "بانک ملی ایران",
        "mellat" to "بانک ملت",
        "saderat" to "بانک صادرات ایران",
        "tejarat" to "بانک تجارت",
        "sepah" to "بانک سپه",
        "saman" to "بانک سامان",
        "pasargad" to "بانک پاسارگاد",
        "parsian" to "بانک پارسیان",
        "keshavarzi" to "بانک کشاورزی",
        "maskan" to "بانک مسکن",
        "refah" to "بانک رفاه کارگران",
        "blu" to "بلوبانک",
        "shahr" to "بانک شهر",
        "sina" to "بانک سینا",
        "ayandeh" to "بانک آینده",
        "resalat" to "بانک قرض‌الحسنه رسالت",
        "mehr_iran" to "بانک قرض‌الحسنه مهر ایران",
    )

    fun toPersianDigits(input: String): String {
        val sb = StringBuilder(input.length)
        for (ch in input) {
            if (ch in '0'..'9') {
                sb.append(PERSIAN_DIGITS[ch - '0'])
            } else {
                sb.append(ch)
            }
        }
        return sb.toString()
    }

    fun toPersianDigits(value: Long): String = toPersianDigits(value.toString())

    fun toPersianDigits(value: Int): String = toPersianDigits(value.toString())

    /**
     * Wraps technical LTR tokens (masked cards, IBAN, slugs, URLs) inside Unicode LRI/PDI
     * isolates so their visual order never reverses inside Persian RTL sentences.
     */
    fun ltrIsolate(text: String): String = "\u2066$text\u2069"

    fun normalizeDigits(input: String): String {
        val sb = StringBuilder(input.length)
        for (ch in input) {
            when (ch) {
                in '۰'..'۹' -> sb.append(('0'.code + (ch.code - '۰'.code)).toChar())
                in '٠'..'٩' -> sb.append(('0'.code + (ch.code - '٠'.code)).toChar())
                else -> sb.append(ch)
            }
        }
        return sb.toString()
    }

    fun formatGroupedNumber(value: Long, persianDigits: Boolean = true): String {
        val formatted = NumberFormat.getIntegerInstance(Locale.US).format(value).replace(',', '٬')
        return if (persianDigits) toPersianDigits(formatted) else formatted
    }

    fun formatMoney(
        amountRial: Long,
        mode: CurrencyDisplayMode = CurrencyDisplayMode.TOMAN,
        persianDigits: Boolean = true,
    ): String {
        if (mode == CurrencyDisplayMode.RIAL) {
            return "${formatGroupedNumber(amountRial, persianDigits)} ریال"
        }
        val toman = amountRial / 10L
        val remainder = kotlin.math.abs(amountRial % 10L)
        val base = "${formatGroupedNumber(toman, persianDigits)} تومان"
        return if (remainder != 0L) {
            val rem = if (persianDigits) toPersianDigits(remainder) else remainder.toString()
            "$base (+$rem ریال)"
        } else {
            base
        }
    }

    fun formatBankName(bankCode: String?): String {
        if (bankCode.isNullOrBlank()) return "نامشخص"
        return BANK_LABELS_FA[bankCode.trim().lowercase(Locale.US)] ?: bankCode
    }

    /**
     * Converts Gregorian date to Jalali (Y, M, D) using Kazimierz M. Borkowski / Jalaali algorithm.
     */
    fun gregorianToJalali(gy: Int, gm: Int, gd: Int): Triple<Int, Int, Int> {
        val gdm = intArrayOf(0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334)
        val gy2 = if (gm > 2) gy + 1 else gy
        var days =
            355666 + (365 * gy) + ((gy2 + 3) / 4) - ((gy2 + 99) / 100) + ((gy2 + 399) / 400) +
                gd + gdm[gm - 1]
        var jy = -1595 + (33 * (days / 12053))
        days %= 12053
        jy += 4 * (days / 1461)
        days %= 1461
        if (days > 365) {
            jy += (days - 1) / 365
            days = (days - 1) % 365
        }
        val jm: Int
        val jd: Int
        if (days < 186) {
            jm = 1 + (days / 31)
            jd = 1 + (days % 31)
        } else {
            jm = 7 + ((days - 186) / 30)
            jd = 1 + ((days - 186) % 30)
        }
        return Triple(jy, jm, jd)
    }

    fun formatJalaliDay(isoDay: String?): String {
        if (isoDay.isNullOrBlank()) return "—"
        val date = runCatching { LocalDate.parse(isoDay.take(10)) }.getOrNull() ?: return isoDay
        val (jy, jm, jd) = gregorianToJalali(date.year, date.monthValue, date.dayOfMonth)
        return toPersianDigits(String.format(Locale.US, "%04d/%02d/%02d", jy, jm, jd))
    }

    fun formatJalaliDateTime(isoInstant: String?, withMonthName: Boolean = false): String {
        if (isoInstant.isNullOrBlank()) return "—"
        val instant = runCatching { Instant.parse(isoInstant) }.getOrNull() ?: return isoInstant
        val tehran: ZonedDateTime = instant.atZone(TEHRAN_ZONE)
        val (jy, jm, jd) = gregorianToJalali(tehran.year, tehran.monthValue, tehran.dayOfMonth)
        val hhMm = toPersianDigits(String.format(Locale.US, "%02d:%02d", tehran.hour, tehran.minute))
        return if (withMonthName) {
            val monthName = PERSIAN_MONTHS.getOrElse(jm - 1) { jm.toString() }
            "${toPersianDigits(jd)} $monthName ${toPersianDigits(jy)}، $hhMm"
        } else {
            toPersianDigits(String.format(Locale.US, "%04d/%02d/%02d", jy, jm, jd)) + "، $hhMm"
        }
    }

    fun formatRelativeFa(isoInstant: String?, nowMs: Long = System.currentTimeMillis()): String {
        if (isoInstant.isNullOrBlank()) return "ثبت نشده"
        val instant = runCatching { Instant.parse(isoInstant) }.getOrNull() ?: return isoInstant
        val diffSec = ((nowMs - instant.toEpochMilli()) / 1000L).coerceAtLeast(0L)
        return when {
            diffSec < 45 -> "چند لحظه پیش"
            diffSec < 3600 -> "${toPersianDigits(diffSec / 60)} دقیقه پیش"
            diffSec < 86400 -> "${toPersianDigits(diffSec / 3600)} ساعت پیش"
            else -> "${toPersianDigits(diffSec / 86400)} روز پیش"
        }
    }

    fun maskCardNumber(raw: String?): String {
        if (raw.isNullOrBlank()) return "—"
        val cleaned = normalizeDigits(raw).filter { it.isDigit() || it == '*' }
        if (raw.contains('*') && raw.length >= 12) return raw
        if (cleaned.length < 8) return "****"
        val head = cleaned.take(6)
        val tail = cleaned.takeLast(4)
        return "${head.take(4)}-${head.drop(4)}**-****-$tail"
    }

    fun maskSheba(raw: String?): String {
        if (raw.isNullOrBlank()) return "—"
        val trimmed = raw.trim().uppercase(Locale.US)
        if (trimmed.length <= 10) return trimmed
        return "${trimmed.take(6)}••••••••••••${trimmed.takeLast(4)}"
    }

    fun maskSender(sender: String?): String {
        if (sender.isNullOrBlank()) return "—"
        val trimmed = sender.trim()
        // Keep named shortcodes/bank labels readable; mask personal mobile numbers.
        val digits = normalizeDigits(trimmed).filter { it.isDigit() }
        if (digits.length >= 10) {
            return "${trimmed.take(4)}***${trimmed.takeLast(3)}"
        }
        return trimmed
    }

    fun maskSecret(secret: String?): String {
        if (secret.isNullOrBlank()) return "••••••••"
        if (secret.length <= 8) return "••••••••"
        return "${secret.take(4)}••••••••${secret.takeLast(4)}"
    }

    /** Strips any token/HMAC secret fragments from error/telemetry strings before logging. */
    fun redactSecretsForLog(input: String): String {
        return input
            .replace(Regex("""(?i)(Bearer\s+)[A-Za-z0-9._-]+"""), "$1[REDACTED]")
            .replace(Regex("""(?i)(device_secret|refresh_token|access_token)[=: ]+[^\s,;]+"""), "$1=[REDACTED]")
            .replace(Regex("""(?i)\b(rwh|rsk|whsec)_[A-Za-z0-9_-]{4,}"""), "$1_[REDACTED]")
    }
}
