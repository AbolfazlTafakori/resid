package ir.resid.app

import ir.resid.app.service.NotificationRepostRule
import ir.resid.app.service.NotificationTextSelector
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class NotificationRulesTest {
    private val now = 1_800_000_000_000L
    private val minute = 60_000L

    @Test
    fun sameContentWithinTenMinutesIsARepost() {
        assertTrue(NotificationRepostRule.isRepost(now, now))
        assertTrue(NotificationRepostRule.isRepost(now - 9 * minute, now))
        assertFalse(NotificationRepostRule.isRepost(now - 10 * minute, now))
        assertFalse(NotificationRepostRule.isRepost(null, now))
        assertFalse("a clock moved backwards must not swallow messages", NotificationRepostRule.isRepost(now + minute, now))
    }

    @Test
    fun picksTheTextThatContainsMore() {
        val full = "Deposit 10,045 Rial, balance 1,000"
        assertEquals(full, NotificationTextSelector.select(null, "Deposit", full, null))
        assertEquals(full, NotificationTextSelector.select(null, full, "Deposit", null))
        assertEquals("fallback", NotificationTextSelector.select(null, "", null, "fallback"))
        assertNull(NotificationTextSelector.select("title", null, null, null))
    }

    @Test
    fun prefixesTheTitleOnlyWhenMissing() {
        assertEquals("Bank\nDeposit", NotificationTextSelector.select("Bank", null, "Deposit", null))
        assertEquals("Bank: Deposit", NotificationTextSelector.select("Bank", null, "Bank: Deposit", null))
    }
}
