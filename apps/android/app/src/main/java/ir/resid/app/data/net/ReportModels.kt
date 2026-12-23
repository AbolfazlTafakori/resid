package ir.resid.app.data.net

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class ReportConnectRequest(
    @SerialName("code") val code: String,
)

@Serializable
data class ReportConnectResponse(
    @SerialName("token") val token: String,
    @SerialName("merchant_id") val merchantId: String,
    @SerialName("merchant_name") val merchantName: String,
)

@Serializable
data class SalesReportResponse(
    @SerialName("shop") val shop: ShopSales,
    @SerialName("recent_sales") val recentSales: List<RecentSale> = emptyList(),
)

@Serializable
data class ShopSales(
    @SerialName("merchant_name") val name: String,
    @SerialName("paid_count") val paidCount: Int = 0,
    @SerialName("gross_rial") val grossRial: Long = 0,
    @SerialName("average_rial") val averageRial: Long = 0,
    @SerialName("previous_gross_rial") val previousGrossRial: Long = 0,
    @SerialName("reversed_count") val reversedCount: Int = 0,
    @SerialName("reversed_rial") val reversedRial: Long = 0,
    @SerialName("last_paid_at") val lastPaidAt: String? = null,
    @SerialName("by_day") val byDay: List<DaySales> = emptyList(),
    @SerialName("by_card") val byCard: List<CardSales> = emptyList(),
)

@Serializable
data class DaySales(
    @SerialName("day") val day: String,
    @SerialName("paid_count") val paidCount: Int = 0,
    @SerialName("gross_rial") val grossRial: Long = 0,
)

@Serializable
data class CardSales(
    @SerialName("card_number_masked") val cardNumberMasked: String,
    @SerialName("paid_count") val paidCount: Int = 0,
    @SerialName("gross_rial") val grossRial: Long = 0,
)

@Serializable
data class RecentSale(
    @SerialName("order_ref") val orderRef: String,
    @SerialName("amount_rial") val amountRial: Long,
    @SerialName("paid_at") val paidAt: String? = null,
)

/** The release description anyone can read; phones that relay nothing learn about updates from it. */
@Serializable
data class PublicReleaseResponse(
    @SerialName("version_code") val versionCode: Int = 0,
    @SerialName("version_name") val versionName: String = "0.0.0",
    @SerialName("versioned_url") val versionedUrl: String? = null,
    @SerialName("sha256") val sha256: String? = null,
    @SerialName("notes") val notes: String = "",
    @SerialName("min_supported_version_code") val minSupportedVersionCode: Int = 1,
) {
    fun toLatest() = AppLatestResponse(
        versionCode = versionCode,
        versionName = versionName,
        apkUrl = versionedUrl,
        sha256 = sha256,
        notes = notes,
        minSupportedVersionCode = minSupportedVersionCode,
    )
}
