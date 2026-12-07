package ir.resid.app

import ir.resid.app.data.net.UrlPolicy
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class UrlPolicyTest {
    private val validCode = "a1b2c3d4e5f60718293a4b5c6d7e8f90"

    @Test
    fun debugBuildAllowsHttpAndHttpsEverywhere() {
        assertTrue(
            UrlPolicy.validate(
                rawUrl = "http://192.168.1.50:3001",
                allowCleartextBuild = true,
                devOverrideEnabled = false,
                devOverrideCode = null,
            ).allowed,
        )
        assertTrue(
            UrlPolicy.validate(
                rawUrl = "http://10.0.2.2:3001",
                allowCleartextBuild = true,
                devOverrideEnabled = false,
                devOverrideCode = null,
            ).allowed,
        )
        assertTrue(
            UrlPolicy.validate(
                rawUrl = "https://pay.resid.ir",
                allowCleartextBuild = true,
                devOverrideEnabled = false,
                devOverrideCode = null,
            ).allowed,
        )
    }

    @Test
    fun releaseWithoutOverrideRejectsAnyHttpIncludingPrivateLan() {
        assertFalse(
            UrlPolicy.validate(
                rawUrl = "http://192.168.1.50",
                allowCleartextBuild = false,
                devOverrideEnabled = false,
                devOverrideCode = null,
            ).allowed,
        )
        assertFalse(
            UrlPolicy.validate(
                rawUrl = "http://10.242.203.156:3001",
                allowCleartextBuild = false,
                devOverrideEnabled = false,
                devOverrideCode = validCode,
            ).allowed,
        )
        assertTrue(
            UrlPolicy.validate(
                rawUrl = "https://10.242.203.156",
                allowCleartextBuild = false,
                devOverrideEnabled = false,
                devOverrideCode = null,
            ).allowed,
        )
    }

    @Test(expected = SecurityException::class)
    fun assertAllowedOrThrowThrowsSecurityExceptionOnReleaseHttpWithoutOverride() {
        UrlPolicy.assertAllowedOrThrow(
            rawUrl = "http://192.168.1.50/v1/ingest",
            allowCleartextBuild = false,
            devOverrideEnabled = false,
            devOverrideCode = null,
        )
    }

    @Test
    fun releaseWithDevOverrideRequiresValid32CharCodeAndPrivateLanIpOnly() {
        // Short/invalid code rejected
        assertFalse(
            UrlPolicy.validate(
                rawUrl = "http://192.168.1.50",
                allowCleartextBuild = false,
                devOverrideEnabled = true,
                devOverrideCode = "short",
            ).allowed,
        )
        // Public IP and domain rejected even with valid 32-char code
        assertFalse(
            UrlPolicy.validate(
                rawUrl = "http://8.8.8.8",
                allowCleartextBuild = false,
                devOverrideEnabled = true,
                devOverrideCode = validCode,
            ).allowed,
        )
        assertFalse(
            UrlPolicy.validate(
                rawUrl = "http://pay.resid.ir",
                allowCleartextBuild = false,
                devOverrideEnabled = true,
                devOverrideCode = validCode,
            ).allowed,
        )
        assertFalse(
            UrlPolicy.validate(
                rawUrl = "http://172.32.0.1",
                allowCleartextBuild = false,
                devOverrideEnabled = true,
                devOverrideCode = validCode,
            ).allowed,
        )

        // Private RFC1918 LAN IPs accepted ONLY with override + 32-char code
        val lanResult = UrlPolicy.validate(
            rawUrl = "http://192.168.1.50/api",
            allowCleartextBuild = false,
            devOverrideEnabled = true,
            devOverrideCode = validCode,
        )
        assertTrue(lanResult.allowed)
        assertTrue(lanResult.isDevOverrideHttp)

        assertTrue(
            UrlPolicy.validate(
                rawUrl = "http://10.242.203.156:3001",
                allowCleartextBuild = false,
                devOverrideEnabled = true,
                devOverrideCode = validCode,
            ).allowed,
        )
        assertTrue(
            UrlPolicy.validate(
                rawUrl = "http://172.16.0.10",
                allowCleartextBuild = false,
                devOverrideEnabled = true,
                devOverrideCode = validCode,
            ).allowed,
        )
    }

    @Test
    fun validatesAllRfc1918SubnetsAndRejectsBoundaryOutsideRanges() {
        assertTrue(UrlPolicy.validate("http://172.31.255.254:8080", false, true, validCode).allowed)
        assertFalse(UrlPolicy.validate("http://172.15.255.254", false, true, validCode).allowed)
        assertFalse(UrlPolicy.validate("http://192.169.1.1", false, true, validCode).allowed)
        assertFalse(UrlPolicy.validate("http://169.254.1.1", false, true, validCode).allowed)
    }

    @Test
    fun rejectsMalformedOrUnsupportedSchemesInBothDebugAndRelease() {
        assertFalse(UrlPolicy.validate("ftp://192.168.1.50", true, true, validCode).allowed)
        assertFalse(UrlPolicy.validate("not-a-url", true, false, null).allowed)
        assertFalse(UrlPolicy.validate("", false, true, validCode).allowed)
    }

    @Test
    fun acceptsStandardHttpsWithoutOverrideFlag() {
        val result = UrlPolicy.validate("https://pay.example.ir:8443", false, false, null)
        assertTrue(result.allowed)
        assertFalse(result.isDevOverrideHttp)
    }
}
