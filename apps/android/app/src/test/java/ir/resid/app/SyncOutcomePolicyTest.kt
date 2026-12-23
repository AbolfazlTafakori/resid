package ir.resid.app

import ir.resid.app.sync.SyncOutcome
import ir.resid.app.sync.SyncOutcomePolicy
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException
import java.net.SocketTimeoutException
import java.net.UnknownHostException

class SyncOutcomePolicyTest {
    @Test
    fun onlyPermanentRejectionsConsumeAttempts() {
        for (status in listOf(400, 413, 422)) {
            assertTrue("HTTP $status", SyncOutcomePolicy.forResponse(status, false).consumesAttempt)
        }
        for (status in listOf(200, 401, 403, 404, 408, 409, 429, 500, 502, 503, 504)) {
            assertFalse("HTTP $status", SyncOutcomePolicy.forResponse(status, false).consumesAttempt)
        }
    }

    @Test
    fun offlinePhoneNeverConsumesAttempts() {
        for (error in listOf(IOException(), SocketTimeoutException(), UnknownHostException())) {
            val outcome = SyncOutcomePolicy.forFailure(error)
            assertEquals(SyncOutcome.UNREACHABLE, outcome)
            assertFalse(outcome.consumesAttempt)
            assertTrue(outcome.retryWithBackoff)
        }
    }

    @Test
    fun rejectedDeviceStopsTheBatch() {
        for (status in listOf(401, 403)) {
            val outcome = SyncOutcomePolicy.forResponse(status, false)
            assertEquals(SyncOutcome.DEVICE_NOT_ACCEPTED, outcome)
            assertTrue(outcome.stopsBatch)
            assertTrue(outcome.retryWithBackoff)
        }
    }

    @Test
    fun oneBadMessageDoesNotBlockTheNextOnes() {
        assertFalse(SyncOutcomePolicy.forResponse(400, false).stopsBatch)
        assertFalse(SyncOutcomePolicy.forResponse(500, false).stopsBatch)
        assertFalse(SyncOutcomePolicy.forFailure(IllegalArgumentException("bad payload")).stopsBatch)
    }

    @Test
    fun deliveryNeedsBothSuccessStatusAndAcceptance() {
        assertEquals(SyncOutcome.DELIVERED, SyncOutcomePolicy.forResponse(200, true))
        assertEquals(SyncOutcome.SERVER_ERROR, SyncOutcomePolicy.forResponse(200, false))
    }
}
