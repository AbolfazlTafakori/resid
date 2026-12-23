package ir.resid.app

import ir.resid.app.data.db.ReportShopEntity
import ir.resid.app.data.net.PublicReleaseResponse
import ir.resid.app.data.net.SalesReportResponse
import ir.resid.app.data.net.isDeviceSigned
import ir.resid.app.sales.ChangeDirection
import ir.resid.app.sales.ReportErrors
import ir.resid.app.sales.SalesFormat
import ir.resid.app.sales.SalesUiState
import ir.resid.app.sales.ShopReport
import ir.resid.app.update.UpdateDecision
import ir.resid.app.update.UpdatePolicy
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SalesFormatTest {
    private val json = Json { ignoreUnknownKeys = true }

    private fun report(name: String, gross: Long, count: Int) = json.decodeFromString<SalesReportResponse>(
        """
        {"from":"x","to":"y","shop":{"merchant_id":"m","merchant_name":"$name","paid_count":$count,
        "gross_rial":$gross,"fee_rial":0,"average_rial":10,"previous_gross_rial":0,"reversed_count":0,
        "reversed_rial":0,"last_paid_at":null,"by_day":[{"day":"2026-12-23","paid_count":1,"gross_rial":5}],
        "by_card":[{"bank_code":"melli","card_number_masked":"6037-99**-****-2222","paid_count":1,"gross_rial":5}]},
        "recent_sales":[{"order_ref":"A-1","amount_rial":5,"paid_at":null,"bank_code":"melli","card_number_masked":"x"}]}
        """.trimIndent(),
    )

    private fun shop(id: String) = ReportShopEntity(id, id, "https://api.example.com", "token", 1)

    @Test
    fun `writes amounts in Toman and dates in Jalali Tehran time`() {
        assertEquals("1,234,567 تومان", SalesFormat.toman(12_345_670))
        assertEquals("1405/10/02", SalesFormat.jalaliDay("2026-12-23"))
        assertEquals("1405/01/01", SalesFormat.jalaliDay("2026-03-21"))
        assertEquals("1403/12/30", SalesFormat.jalaliDay("2025-03-20"))
        assertEquals("1405/10/03 00:30", SalesFormat.jalaliDateTime("2026-12-23T21:00:00.000Z"))
        assertNull(SalesFormat.jalaliDateTime(null))
    }

    @Test
    fun `compares with the period before only when it had sales`() {
        assertEquals(ChangeDirection.UP, SalesFormat.change(150, 100)?.direction)
        assertTrue(SalesFormat.change(25, 100)?.text.orEmpty().startsWith("75"))
        assertEquals(ChangeDirection.SAME, SalesFormat.change(1001, 1000)?.direction)
        assertNull(SalesFormat.change(100, 0))
    }

    @Test
    fun `keeps every shop apart and adds them up only for the total`() {
        val state = SalesUiState(
            shops = listOf(
                ShopReport(shop("a"), report("کتاب", 1_000, 2)),
                ShopReport(shop("b"), report("کافه", 500, 1)),
                ShopReport(shop("c"), error = ReportErrors.OFFLINE),
            ),
        )
        assertEquals(listOf(1_000L, 500L, null), state.shops.map { it.report?.shop?.grossRial })
        assertEquals(1_500L, state.totalRial)
        assertEquals(3, state.totalCount)
    }

    @Test
    fun `never signs sales requests with the relay secret`() {
        assertFalse(isDeviceSigned("/v1/app/reports/sales"))
        assertFalse(isDeviceSigned("/v1/app/reports/connect"))
        assertFalse(isDeviceSigned("/dl/latest.json"))
        assertTrue(isDeviceSigned("/v1/ingest"))
        assertTrue(isDeviceSigned("/v1/app/latest"))
    }

    @Test
    fun `explains a used code and a removed access`() {
        val body = """{"code":"PAIRING_CODE_UNKNOWN","status":401}"""
        assertTrue(ReportErrors.forConnect(body, 401).contains("کد تازه"))
        assertTrue(ReportErrors.forConnect("<html>", 404).contains("آدرس"))
        assertTrue(ReportErrors.forSales(401).contains("قطع"))
    }

    @Test
    fun `offers the public release to a phone that relays nothing`() {
        val latest = json.decodeFromString<PublicReleaseResponse>(
            """{"version_code":7,"version_name":"1.1.0","sha256":"ab","versioned_url":"/dl/1.1.0/resid.apk"}""",
        ).toLatest()
        val decision = UpdatePolicy.evaluate(6, latest) as UpdateDecision.UpdateAvailable
        assertEquals("/dl/1.1.0/resid.apk", decision.latest.apkUrl)
        assertFalse(decision.blocking)
    }
}
