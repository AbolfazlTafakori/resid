package ir.resid.app

import ir.resid.app.sync.shouldRestartSync
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SyncNudgeTest {
    @Test
    fun restartsAWaitingSyncOnlyWhileSomethingIsUnsent() {
        assertTrue(shouldRestartSync(unsentCount = 1, isRunning = false))
        assertFalse(shouldRestartSync(unsentCount = 0, isRunning = false))
    }

    @Test
    fun neverCancelsAnUploadInFlight() {
        assertFalse(shouldRestartSync(unsentCount = 3, isRunning = true))
    }
}
