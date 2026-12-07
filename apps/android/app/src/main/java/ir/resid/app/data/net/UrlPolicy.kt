package ir.resid.app.data.net

import okhttp3.HttpUrl.Companion.toHttpUrlOrNull

data class UrlValidationResult(
    val allowed: Boolean,
    val reasonFa: String? = null,
    val isDevOverrideHttp: Boolean = false,
)

object UrlPolicy {
    private val IPV4_REGEX = Regex("""^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$""")

    fun isValidOverrideCode(code: String?): Boolean {
        val trimmed = code?.trim() ?: return false
        return trimmed.length == 32 && trimmed.all { it.isLetterOrDigit() }
    }

    fun isPrivateLanHost(rawHost: String): Boolean {
        val host = rawHost.trim().trimStart('[').trimEnd(']').lowercase()
        if (host == "localhost") return true

        val match = IPV4_REGEX.matchEntire(host) ?: return false
        val octets = match.groupValues.drop(1).map { it.toIntOrNull() ?: return false }
        if (octets.any { it !in 0..255 }) return false

        val (a, b, _, _) = octets
        return when {
            a == 10 -> true // 10.0.0.0/8 (includes emulator 10.0.2.2)
            a == 172 && b in 16..31 -> true // 172.16.0.0/12
            a == 192 && b == 168 -> true // 192.168.0.0/16
            a == 127 -> true // 127.0.0.0/8 loopback
            else -> false
        }
    }

    fun validate(
        rawUrl: String,
        allowCleartextBuild: Boolean,
        devOverrideEnabled: Boolean,
        devOverrideCode: String?,
    ): UrlValidationResult {
        val trimmed = rawUrl.trim()
        if (trimmed.isEmpty()) {
            return UrlValidationResult(false, "لطفاً نشانی سرور API را وارد کنید")
        }

        val parsed = trimmed.toHttpUrlOrNull()
            ?: return UrlValidationResult(false, "نشانی سرور نامعتبر است (مثال: https://pay.example.ir یا https://192.168.1.50)")

        return when (parsed.scheme) {
            "https" -> UrlValidationResult(allowed = true, isDevOverrideHttp = false)
            "http" -> {
                if (allowCleartextBuild) {
                    UrlValidationResult(allowed = true, isDevOverrideHttp = false)
                } else if (!devOverrideEnabled || !isValidOverrideCode(devOverrideCode)) {
                    UrlValidationResult(
                        allowed = false,
                        reasonFa = "در نسخه نهایی فقط نشانی امن https:// مجاز است. برای آزمایش روی LAN با http:// باید حالت توسعه‌دهنده مالک با کد ۳۲ کاراکتری فعال شود.",
                    )
                } else if (!isPrivateLanHost(parsed.host)) {
                    UrlValidationResult(
                        allowed = false,
                        reasonFa = "کد توسعه‌دهنده HTTP فقط برای IP خصوصی شبکه محلی (10.x / 172.16-31.x / 192.168.x) مجاز است و برای دامنه یا IP عمومی مسدود می‌شود.",
                    )
                } else {
                    UrlValidationResult(allowed = true, isDevOverrideHttp = true)
                }
            }
            else -> UrlValidationResult(false, "فقط پروتکل https:// یا http:// پشتیبانی می‌شود")
        }
    }

    fun assertAllowedOrThrow(
        rawUrl: String,
        allowCleartextBuild: Boolean,
        devOverrideEnabled: Boolean,
        devOverrideCode: String?,
    ) {
        val result = validate(rawUrl, allowCleartextBuild, devOverrideEnabled, devOverrideCode)
        if (!result.allowed) {
            throw SecurityException(result.reasonFa ?: "Blocked insecure server URL in release build")
        }
    }
}
