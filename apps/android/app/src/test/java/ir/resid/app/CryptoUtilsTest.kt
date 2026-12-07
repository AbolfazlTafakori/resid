package ir.resid.app

import ir.resid.app.data.net.CryptoUtils
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Test

class CryptoUtilsTest {
    @Test
    fun matchesOfficialRfc4231HmacSha256Vectors() {
        // RFC 4231 Test Case 1: Key = 0x0b repeated 20 times, Data = "Hi There"
        val key1 = "\u000b".repeat(20)
        assertEquals(
            "b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7",
            CryptoUtils.hmacSha256Hex("Hi There", key1),
        )

        // RFC 4231 Test Case 2: Key = "Jefe", Data = "what do ya want for nothing?"
        assertEquals(
            "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843",
            CryptoUtils.hmacSha256Hex("what do ya want for nothing?", "Jefe"),
        )
    }

    @Test
    fun formatsUtcIsoWithMilliseconds() {
        assertEquals("2026-12-06T07:00:00.000Z", CryptoUtils.formatUtcIsoMillis(1796540400000L))
    }

    @Test
    fun computesDeterministicHmacAndDedupeHash() {
        val sig = CryptoUtils.hmacSha256Hex("1765000000nonce1{\"a\":1}", "dev-secret")
        assertEquals(64, sig.length)

        val h1 = CryptoUtils.computeDedupeHash(
            deviceUuid = "dev-1",
            sender = "BankMelli",
            bankTsIso = "2026-12-06T07:00:00.000Z",
            body = "test",
        )
        val h2 = CryptoUtils.computeDedupeHash(
            deviceUuid = "dev-1",
            sender = "BankMelli",
            bankTsIso = "2026-12-06T07:00:00.000Z",
            body = "test",
        )
        assertEquals(h1, h2)
    }

    @Test
    fun changesDedupeHashWhenAnyComponentDiffers() {
        val base = CryptoUtils.computeDedupeHash("dev-1", "BankMelli", "2026-12-06T07:00:00.000Z", "واریز ۱۰۰ ریال")
        assertNotEquals(base, CryptoUtils.computeDedupeHash("dev-2", "BankMelli", "2026-12-06T07:00:00.000Z", "واریز ۱۰۰ ریال"))
        assertNotEquals(base, CryptoUtils.computeDedupeHash("dev-1", "BankMellat", "2026-12-06T07:00:00.000Z", "واریز ۱۰۰ ریال"))
        assertNotEquals(base, CryptoUtils.computeDedupeHash("dev-1", "BankMelli", "2026-12-06T07:00:01.000Z", "واریز ۱۰۰ ریال"))
        assertNotEquals(base, CryptoUtils.computeDedupeHash("dev-1", "BankMelli", "2026-12-06T07:00:00.000Z", "واریز ۲۰۰ ریال"))
    }

    @Test
    fun supportsUtf8PersianPayloadsInHmac() {
        val macA = CryptoUtils.hmacSha256Hex("مبلغ ۵۰,۰۰۰ ریال واریز شد", "secret-key")
        val macB = CryptoUtils.hmacSha256Hex("مبلغ ۵۰,۰۰۰ ریال واریز شد", "secret-key")
        val macC = CryptoUtils.hmacSha256Hex("مبلغ ۵۰,۰۰۱ ریال واریز شد", "secret-key")
        assertEquals(64, macA.length)
        assertEquals(macA, macB)
        assertNotEquals(macA, macC)
    }

    @Test
    fun formatsEpochZeroAndMixedDigitNormalization() {
        assertEquals("1970-01-01T00:00:00.000Z", CryptoUtils.formatUtcIsoMillis(0L))
        assertEquals("0123456789", CryptoUtils.normalizeInputDigits("۰۱۲۳٤٥٦٧٨٩"))
        assertEquals("۰۱۲۳۴۵۶۷۸۹", CryptoUtils.toPersianDigits("0123456789"))
    }
}
