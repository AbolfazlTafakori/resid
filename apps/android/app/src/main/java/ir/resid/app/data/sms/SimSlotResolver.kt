package ir.resid.app.data.sms

private const val UNKNOWN_SLOT = -1
private val VALID_SLOTS = 0..3

private const val PLATFORM_SLOT_KEY = "android.telephony.extra.SLOT_INDEX"
private val VENDOR_SLOT_KEYS = listOf("slot", "simSlot", "slotIdx", "phone", "com.android.phone.extra.slot")
private val SUBSCRIPTION_KEYS = listOf(
    "android.telephony.extra.SUBSCRIPTION_INDEX",
    "subscription",
    "subId",
)

/**
 * Finds the SIM slot an SMS broadcast arrived on. A subscription id is not a slot index, so it is
 * only used after conversion; an unknown slot (-1) is accepted by the SIM filter.
 */
class SimSlotResolver(private val slotOfSubscription: (Int) -> Int) {
    fun resolve(extra: (String) -> Any?): Int {
        fun number(key: String): Int? = (extra(key) as? Number)?.toInt()
        fun slot(key: String): Int? = number(key)?.takeIf { it in VALID_SLOTS }

        return slot(PLATFORM_SLOT_KEY)
            ?: SUBSCRIPTION_KEYS.firstNotNullOfOrNull { key ->
                number(key)?.takeIf { it >= 0 }?.let(slotOfSubscription)?.takeIf { it in VALID_SLOTS }
            }
            ?: VENDOR_SLOT_KEYS.firstNotNullOfOrNull(::slot)
            ?: UNKNOWN_SLOT
    }
}

/** Broadcast extras for the diagnostics log: only numbers and flags are shown, never text or blobs. */
fun describeSmsExtras(keys: Collection<String>, extra: (String) -> Any?): String =
    keys.filterNot { it == "pdus" || it == "format" }
        .joinToString(";") { key ->
            when (val value = extra(key)) {
                is Number, is Boolean -> "$key=$value"
                else -> "$key=<hidden>"
            }
        }
        .take(300)
