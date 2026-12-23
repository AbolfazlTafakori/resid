package ir.resid.app

import ir.resid.app.data.sms.SmsSenderMatcher
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SmsSenderMatcherTest {
    @Test
    fun matchesIranianPhoneFormatsAcrossPrefixesAndPersianDigits() {
        val allowed = listOf("09123456789")
        assertTrue(SmsSenderMatcher.matchesAny("+989123456789", allowed))
        assertTrue(SmsSenderMatcher.matchesAny("00989123456789", allowed))
        assertTrue(SmsSenderMatcher.matchesAny("989123456789", allowed))
        assertTrue(SmsSenderMatcher.matchesAny("۰۹۱۲۳۴۵۶۷۸۹", allowed))
        assertTrue(SmsSenderMatcher.matchesAny("0912-345-6789", allowed))

        assertFalse(SmsSenderMatcher.matchesAny("09129998877", allowed))
        assertFalse(SmsSenderMatcher.matchesAny("BankMellat", allowed))
    }

    @Test
    fun matchesAlphanumericBankSendersCaseInsensitively() {
        val allowed = listOf("Bank Melli", "9830001234")
        assertTrue(SmsSenderMatcher.matchesAny("BankMelli", allowed))
        assertTrue(SmsSenderMatcher.matchesAny("bankmelli", allowed))
        assertTrue(SmsSenderMatcher.matchesAny("+9830001234", allowed))
        assertTrue(SmsSenderMatcher.matchesAny("30001234", allowed))

        assertFalse(SmsSenderMatcher.matchesAny("Telegram", allowed))
        assertFalse(SmsSenderMatcher.matchesAny("12", allowed))
        assertFalse(SmsSenderMatcher.matchesAny("", listOf("")))
    }

    @Test
    fun buildsConsistentStorageKeys() {
        assertEquals("9123456789", SmsSenderMatcher.buildStorageKey("+98 912-345-6789"))
        assertEquals("9123456789", SmsSenderMatcher.buildStorageKey("09123456789"))
        assertEquals("bankmelli", SmsSenderMatcher.buildStorageKey("Bank Melli"))
    }

    @Test
    fun flagsPersonalMobileSendersButNotBankLines() {
        val mobiles = listOf("09123456789", "+989123456789", "00989123456789", "98 912 345 6789", "9123456789", "۰۹۱۲۳۴۵۶۷۸۹")
        for (sender in mobiles) {
            assertTrue(sender, SmsSenderMatcher.isPersonalMobileSender(sender))
        }
        for (sender in listOf("9830009417", "+9830009417", "30001234", "BankMellat", "0912345678", "")) {
            assertFalse(sender, SmsSenderMatcher.isPersonalMobileSender(sender))
        }
    }
}
