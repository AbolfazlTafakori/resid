package ir.resid.app

import ir.resid.app.data.net.IngestResponse
import ir.resid.app.di.NetworkModule
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class IngestResponseTest {
    private val json = NetworkModule.provideJson()
    private val base = """"accepted":true,"dedupe":false,"match":false,"inbound_id":"i","match_status":"unmatched""""

    @Test
    fun readsVerdictFieldsAndIgnoresUnknownKeys() {
        val response = json.decodeFromString<IngestResponse>(
            """{$base,"failure_reason":"LATE_PAYMENT","transaction_kind":"card_transfer","extra":1}""",
        )
        assertEquals("LATE_PAYMENT", response.failureReason)
        assertEquals("card_transfer", response.transactionKind)
    }

    @Test
    fun acceptsAServerThatSendsNoVerdictFields() {
        for (payload in listOf("{$base}", """{$base,"failure_reason":null,"transaction_kind":null}""")) {
            val response = json.decodeFromString<IngestResponse>(payload)
            assertNull(response.failureReason)
            assertNull(response.transactionKind)
        }
    }
}
