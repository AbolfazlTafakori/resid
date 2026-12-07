package ir.resid.app.data.net

import kotlinx.serialization.json.Json

object PairingErrorMapper {
    private val lenienJson = Json { ignoreUnknownKeys = true }

    fun mapProblemCode(code: String?, httpStatus: Int, fallbackDetail: String? = null): String {
        return when (code) {
            "PAIRING_CODE_EXPIRED" ->
                "کد جفت‌سازی منقضی شده است (اعتبار کد ۱۰ دقیقه است). در پنل ادمین «جفت‌سازی مجدد» را بزنید و کد جدید دریافت کنید."
            "PAIRING_CODE_UNKNOWN", "DEVICE_NOT_PAIRED" ->
                "کد جفت‌سازی نادرست است یا قبلاً استفاده شده است. کد ۸ رقمی را دوباره بررسی کنید."
            "DEVICE_DISABLED" ->
                "این دستگاه در پنل ادمین غیرفعال شده است. ابتدا آن را از بخش دستگاه‌ها فعال کنید."
            "PAIRING_LOCKED" ->
                "به دلیل تلاش‌های ناموفق زیاد، جفت‌سازی موقتاً مسدود شده است (تا ۱ ساعت). با پشتیبانی یا مدیر پنل تماس بگیرید."
            "RATE_LIMITED" ->
                "تعداد تلاش‌های جفت‌سازی بیش از حد مجاز (۵ بار در دقیقه) است. یک دقیقه صبر کرده و دوباره امتحان کنید."
            "INVALID_DEV_OVERRIDE_CODE" ->
                "کد ۳۲ کاراکتری HTTP توسعه‌دهنده با کد ثبت‌شده در جزئیات دستگاه در پنل ادمین مطابقت ندارد."
            "VALIDATION_ERROR" ->
                "مقادیر واردشده معتبر نیست؛ کد ۸ رقمی و نشانی سرور را بررسی کنید."
            "FORBIDDEN" ->
                "حساب فروشگاه در سرور غیرفعال یا معلق شده است."
            else -> when {
                httpStatus == 429 ->
                    "محدودیت تعداد درخواست (Rate Limit). چند لحظه صبر کنید و دوباره تلاش کنید."
                httpStatus in 500..599 ->
                    "خطای داخلی سرور (کد ${CryptoUtils.toPersianDigits(httpStatus.toString())}). وضعیت سرور را بررسی کنید."
                !fallbackDetail.isNullOrBlank() ->
                    "جفت‌سازی ناموفق بود (کد ${CryptoUtils.toPersianDigits(httpStatus.toString())}): $fallbackDetail"
                else ->
                    "جفت‌سازی ناموفق بود (کد HTTP ${CryptoUtils.toPersianDigits(httpStatus.toString())})"
            }
        }
    }

    fun fromErrorBody(rawBody: String?, httpStatus: Int): String {
        val parsed = rawBody?.takeIf { it.isNotBlank() }?.let { raw ->
            runCatching { lenienJson.decodeFromString<ProblemErrorBody>(raw) }.getOrNull()
        }
        return mapProblemCode(parsed?.code, httpStatus, parsed?.detail)
    }
}
