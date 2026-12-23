package ir.resid.app.data.sms

import ir.resid.app.data.net.CryptoUtils

data class BankSmsPreset(
    val id: String,
    val titleFa: String,
    val patterns: List<String>,
)

object SmsSenderMatcher {
    private val INVISIBLE_BIDI_REGEX = Regex("[\\u200E\\u200F\\u202A-\\u202E\\u2066-\\u2069]")
    private val SEPARATORS_REGEX = Regex("[\\s\\-_.()]+")
    private val PHONE_CHARS_REGEX = Regex("^\\+?\\d+$")
    private val MOBILE_FORMATTING_REGEX =
        Regex("[\\s\\u00A0\\-_.()\\u200E\\u200F\\u202A-\\u202E\\u2066-\\u2069]")
    private val PERSONAL_MOBILE_REGEX = Regex("^(?:\\+98|0098|98|0)?9(?!8)\\d{9}$")

    val PRESET_BANKS: List<BankSmsPreset> = listOf(
        BankSmsPreset("melli", "بانک ملی (Bank Melli)", listOf("BankMelli", "BANKMELLI", "BMI", "982000")),
        BankSmsPreset("mellat", "بانک ملت (Bank Mellat)", listOf("BankMellat", "Mellat", "Behpardakht")),
        BankSmsPreset("blubank", "بلوبانک (BluBank)", listOf("blu", "blubank", "BluBank")),
        BankSmsPreset("saman", "بانک سامان (Saman)", listOf("BankSaman", "SamanBank")),
        BankSmsPreset("tejarat", "بانک تجارت (Tejarat)", listOf("Tejarat", "BankTejarat")),
        BankSmsPreset("saderat", "بانک صادرات (Saderat)", listOf("Saderat", "BankSaderat", "Sepehr")),
        BankSmsPreset("parsian", "بانک پارسیان (Parsian)", listOf("Parsian", "BankParsian")),
        BankSmsPreset("pasargad", "بانک پاسارگاد (Pasargad)", listOf("Pasargad", "BPI")),
        BankSmsPreset("sepah", "بانک سپه (Sepah)", listOf("Sepah", "BankSepah")),
        BankSmsPreset("shahr", "بانک شهر (Shahr)", listOf("Shahr", "ShahrBank")),
        BankSmsPreset("resalat", "بانک رسالت (Resalat)", listOf("Resalat", "QMBResalat")),
        BankSmsPreset("sina", "بانک سینا (Sina)", listOf("Sina", "SinaBank")),
        BankSmsPreset("maskan", "بانک مسکن (Bank Maskan)", listOf("BankMaskan", "MaskanBank")),
        BankSmsPreset("ayandeh", "بانک آینده (Ayandeh)", listOf("Ayandeh", "BankAyandeh")),
    )

    /** Same rule as isPersonalMobileSender on the server, which never auto-confirms such senders. */
    fun isPersonalMobileSender(sender: String): Boolean =
        PERSONAL_MOBILE_REGEX.matches(
            CryptoUtils.normalizeInputDigits(sender).replace(MOBILE_FORMATTING_REGEX, ""),
        )

    fun normalizePattern(raw: String): String {
        val cleaned = CryptoUtils.normalizeInputDigits(raw)
            .replace(INVISIBLE_BIDI_REGEX, "")
            .replace(SEPARATORS_REGEX, "")
            .trim()
            .lowercase()
        return cleaned
    }

    fun canonicalPhoneKey(rawNormalized: String): String? {
        if (!PHONE_CHARS_REGEX.matches(rawNormalized)) return null
        var digits = rawNormalized.removePrefix("+")
        if (digits.startsWith("0098") && digits.length >= 11) {
            digits = digits.removePrefix("0098")
        } else if (digits.startsWith("98") && digits.length >= 10) {
            digits = digits.removePrefix("98")
        }
        if (digits.startsWith("0") && digits.length == 11) {
            digits = digits.substring(1)
        }
        return digits.takeIf { it.length >= 4 }
    }

    fun buildStorageKey(rawPattern: String): String {
        val norm = normalizePattern(rawPattern)
        if (norm.isEmpty()) return ""
        return canonicalPhoneKey(norm) ?: norm
    }

    fun matchesSingle(incomingSender: String, allowedPatternOrKey: String): Boolean {
        val incomingNorm = normalizePattern(incomingSender)
        val allowedNorm = normalizePattern(allowedPatternOrKey)
        if (incomingNorm.length < 3 || allowedNorm.length < 3) return false
        if (incomingNorm == allowedNorm) return true

        val incomingPhone = canonicalPhoneKey(incomingNorm)
        val allowedPhone = canonicalPhoneKey(allowedNorm)
        if (incomingPhone != null && allowedPhone != null && incomingPhone == allowedPhone) {
            return true
        }
        return false
    }

    fun matchesAny(incomingSender: String, allowedPatterns: Collection<String>): Boolean {
        if (allowedPatterns.isEmpty()) return false
        return allowedPatterns.any { matchesSingle(incomingSender, it) }
    }
}
