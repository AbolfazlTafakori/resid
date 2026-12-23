package ir.resid.app.sales

import ir.resid.app.data.net.ProblemErrorBody
import kotlinx.serialization.json.Json

/** Says what went wrong with a shop's sales and what to do about it. */
object ReportErrors {
    const val OFFLINE = "به سرور وصل نشد. اینترنت گوشی را بررسی کنید و دوباره بزنید."

    private val json = Json { ignoreUnknownKeys = true }

    fun forConnect(rawBody: String?, httpStatus: Int): String = when (codeOf(rawBody)) {
        "PAIRING_CODE_UNKNOWN" ->
            "این کد اشتباه است، یا وقتش گذشته، یا قبلاً استفاده شده. از صفحه «فروش و حسابداری» همان فروشگاه کد تازه بسازید."
        "PAIRING_LOCKED" -> "چند بار کد اشتباه وارد شد. یک ساعت دیگر دوباره امتحان کنید."
        "RATE_LIMITED" -> "خیلی سریع امتحان کردید. یک دقیقه صبر کنید."
        else -> if (httpStatus == 404) {
            "این آدرس، سرور رسید نیست. آدرس را از پنل کپی کنید."
        } else {
            unexpected(httpStatus)
        }
    }

    fun forSales(httpStatus: Int): String = when (httpStatus) {
        401 -> "دسترسی این گوشی قطع شده است. برای دیدن دوباره، فروشگاه را با کد تازه اضافه کنید."
        403 -> "این فروشگاه در پنل غیرفعال شده است."
        429 -> "درخواست‌ها زیاد شد. یک دقیقه دیگر دوباره بزنید."
        else -> unexpected(httpStatus)
    }

    private fun unexpected(httpStatus: Int) =
        "سرور جواب درستی نداد (خطای $httpStatus). کمی بعد دوباره امتحان کنید."

    private fun codeOf(rawBody: String?): String? = rawBody?.let { raw ->
        runCatching { json.decodeFromString<ProblemErrorBody>(raw).code }.getOrNull()
    }
}
