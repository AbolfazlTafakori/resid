package ir.resid.app.data.net

import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.time.Instant
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

object CryptoUtils {
    private val ISO_UTC_MILLIS: DateTimeFormatter =
        DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'").withZone(ZoneOffset.UTC)

    private val PERSIAN_DIGITS = charArrayOf('۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹')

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

    fun normalizeInputDigits(input: String): String {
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

    fun formatRelativeSecondsFa(epochMs: Long, nowMs: Long = System.currentTimeMillis()): String {
        val diffSec = ((nowMs - epochMs) / 1000L).coerceAtLeast(0L)
        return when {
            diffSec < 45 -> "چند لحظه پیش"
            diffSec < 3600 -> "${toPersianDigits((diffSec / 60).toString())} دقیقه پیش"
            diffSec < 86400 -> "${toPersianDigits((diffSec / 3600).toString())} ساعت پیش"
            else -> "${toPersianDigits((diffSec / 86400).toString())} روز پیش"
        }
    }

    fun formatRelativeSecondsEnFa(epochMs: Long, nowMs: Long = System.currentTimeMillis()): String {
        val diffSec = ((nowMs - epochMs) / 1000L).coerceAtLeast(0L)
        return when {
            diffSec < 45 -> "چند لحظه پیش"
            diffSec < 3600 -> "${diffSec / 60} دقیقه پیش"
            diffSec < 86400 -> "${diffSec / 3600} ساعت پیش"
            else -> "${diffSec / 86400} روز پیش"
        }
    }

    fun formatUtcIsoMillis(epochMs: Long): String {
        return ISO_UTC_MILLIS.format(Instant.ofEpochMilli(epochMs))
    }

    fun sha256Hex(input: String): String {
        val digest = MessageDigest.getInstance("SHA-256")
            .digest(input.toByteArray(StandardCharsets.UTF_8))
        return digest.toHexString()
    }

    fun hmacSha256Hex(message: String, secret: String): String {
        val mac = Mac.getInstance("HmacSHA256")
        val keySpec = SecretKeySpec(secret.toByteArray(StandardCharsets.UTF_8), "HmacSHA256")
        mac.init(keySpec)
        val raw = mac.doFinal(message.toByteArray(StandardCharsets.UTF_8))
        return raw.toHexString()
    }

    fun computeDedupeHash(
        deviceUuid: String,
        sender: String,
        bankTsIso: String,
        body: String,
    ): String {
        return sha256Hex("$deviceUuid|$sender|$bankTsIso|$body")
    }

    private fun ByteArray.toHexString(): String {
        val sb = StringBuilder(size * 2)
        for (b in this) {
            sb.append(String.format("%02x", b.toInt() and 0xff))
        }
        return sb.toString()
    }
}
