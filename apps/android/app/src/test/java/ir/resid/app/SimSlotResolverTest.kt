package ir.resid.app

import ir.resid.app.data.sms.SimSlotResolver
import ir.resid.app.data.sms.describeSmsExtras
import org.junit.Assert.assertEquals
import org.junit.Test

class SimSlotResolverTest {
    private val resolver = SimSlotResolver { subscriptionId -> mapOf(5 to 0, 2 to 1)[subscriptionId] ?: -1 }

    private fun resolve(vararg extras: Pair<String, Any>): Int = resolver.resolve(mapOf(*extras)::get)

    @Test
    fun convertsSubscriptionIdsInsteadOfReadingThemAsSlots() {
        assertEquals(0, resolve("subscription" to 5))
        assertEquals(1, resolve("android.telephony.extra.SUBSCRIPTION_INDEX" to 2))
        assertEquals(0, resolve("subId" to 5L))
    }

    @Test
    fun unconvertibleSubscriptionIdIsUnknown() {
        assertEquals(-1, resolve("subscription" to 9))
        assertEquals(-1, SimSlotResolver { -1 }.resolve(mapOf<String, Any>("subscription" to 1)::get))
    }

    @Test
    fun readsSlotExtras() {
        assertEquals(1, resolve("android.telephony.extra.SLOT_INDEX" to 1, "subscription" to 5))
        assertEquals(1, resolve("slot" to 1))
        assertEquals(0, resolve("phone" to 0))
    }

    @Test
    fun ignoresImpossibleOrNonNumericValues() {
        assertEquals(-1, resolve("slot" to 7))
        assertEquals(-1, resolve("slot" to "1"))
        assertEquals(-1, resolve("sim_id" to 1))
        assertEquals(-1, resolve())
    }

    @Test
    fun debugDescriptionNeverContainsTextValues() {
        val extras = mapOf<String, Any>("pdus" to "raw", "slot" to 1, "address" to "secret text")
        assertEquals("slot=1;address=<hidden>", describeSmsExtras(extras.keys, extras::get))
    }
}
