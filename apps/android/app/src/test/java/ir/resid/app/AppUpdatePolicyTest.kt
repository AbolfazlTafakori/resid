package ir.resid.app

import ir.resid.app.data.net.AppLatestResponse
import ir.resid.app.update.UpdateDecision
import ir.resid.app.update.UpdatePolicy
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class AppUpdatePolicyTest {
    @get:Rule
    val tempFolder = TemporaryFolder()

    @Test
    fun returnsUpToDateWhenVersionMatchesAndMeetsMinimum() {
        val latest = AppLatestResponse(
            versionCode = 5,
            versionName = "1.0.5",
            apkUrl = "https://example.com/v5.apk",
            sha256 = "abcd",
            minSupportedVersionCode = 5,
            force = false,
        )
        assertEquals(UpdateDecision.UpToDate, UpdatePolicy.evaluate(5, latest))
    }

    @Test
    fun enforcesBlockingWhenBelowMinSupportedOrForceFlagSet() {
        val latestBelowMin = AppLatestResponse(
            versionCode = 6,
            versionName = "1.0.6",
            apkUrl = "https://example.com/v6.apk",
            sha256 = "abcd",
            minSupportedVersionCode = 5,
            force = false,
        )
        val decision1 = UpdatePolicy.evaluate(4, latestBelowMin) as UpdateDecision.UpdateAvailable
        assertTrue(decision1.blocking)
        assertTrue(decision1.belowMinimumSupported)

        val latestOptional = latestBelowMin.copy(minSupportedVersionCode = 2, force = false)
        val decision2 = UpdatePolicy.evaluate(4, latestOptional) as UpdateDecision.UpdateAvailable
        assertFalse(decision2.blocking)
        assertFalse(decision2.belowMinimumSupported)

        val latestForced = latestOptional.copy(force = true)
        val decision3 = UpdatePolicy.evaluate(4, latestForced) as UpdateDecision.UpdateAvailable
        assertTrue(decision3.blocking)
        assertFalse(decision3.belowMinimumSupported)
    }

    @Test
    fun verifiesSha256ChecksumBeforeInstall() {
        val apk = tempFolder.newFile("test.apk")
        apk.writeBytes("resid-apk-payload".toByteArray(Charsets.UTF_8))
        val digest = UpdatePolicy.sha256HexFile(apk)

        assertTrue(UpdatePolicy.verifyApkChecksum(apk, digest.uppercase()))
        assertFalse(UpdatePolicy.verifyApkChecksum(apk, "0".repeat(64)))

        val missing = tempFolder.root.resolve("missing.apk")
        assertFalse(UpdatePolicy.verifyApkChecksum(missing, digest))
    }

    @Test
    fun treatsNewerLocalVersionAsUpToDateWhenAboveMinSupported() {
        val latest = AppLatestResponse(
            versionCode = 5,
            versionName = "1.0.5",
            apkUrl = "https://example.com/v5.apk",
            sha256 = "abcd",
            minSupportedVersionCode = 3,
            force = true,
        )
        assertEquals(UpdateDecision.UpToDate, UpdatePolicy.evaluate(7, latest))
    }

    @Test
    fun enforcesBlockingWhenExactlyAtMinSupportedMinusOne() {
        val latest = AppLatestResponse(
            versionCode = 10,
            versionName = "1.0.10",
            apkUrl = "https://example.com/v10.apk",
            sha256 = "abcd",
            minSupportedVersionCode = 5,
            force = false,
        )
        val decision = UpdatePolicy.evaluate(4, latest) as UpdateDecision.UpdateAvailable
        assertTrue(decision.blocking)
        assertTrue(decision.belowMinimumSupported)
    }
}
