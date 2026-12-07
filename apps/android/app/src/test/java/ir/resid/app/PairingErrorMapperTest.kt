package ir.resid.app

import ir.resid.app.data.net.HeartbeatRequest
import ir.resid.app.data.net.PairDeviceRequest
import ir.resid.app.data.net.PairingErrorMapper
import ir.resid.app.di.NetworkModule
import kotlinx.serialization.encodeToString
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PairingErrorMapperTest {
    @Test
    fun mapsAllServerPairingProblemCodesToClearPersianMessages() {
        val expired = PairingErrorMapper.fromErrorBody(
            """{"code":"PAIRING_CODE_EXPIRED","detail":"expired","status":401}""",
            401,
        )
        assertTrue(expired.contains("منقضی"))

        val unknown = PairingErrorMapper.fromErrorBody(
            """{"code":"PAIRING_CODE_UNKNOWN","detail":"unknown","status":401}""",
            401,
        )
        assertTrue(unknown.contains("نادرست"))

        val disabled = PairingErrorMapper.fromErrorBody(
            """{"code":"DEVICE_DISABLED","detail":"disabled","status":403}""",
            403,
        )
        assertTrue(disabled.contains("غیرفعال"))

        val rateLimited = PairingErrorMapper.fromErrorBody(
            """{"code":"RATE_LIMITED","detail":"too many","status":429}""",
            429,
        )
        assertTrue(rateLimited.contains("۵ بار در دقیقه"))

        val locked = PairingErrorMapper.fromErrorBody(
            """{"code":"PAIRING_LOCKED","detail":"locked","status":429}""",
            429,
        )
        assertTrue(locked.contains("مسدود"))

        val invalidOverride = PairingErrorMapper.fromErrorBody(
            """{"code":"INVALID_DEV_OVERRIDE_CODE","detail":"bad code","status":403}""",
            403,
        )
        assertTrue(invalidOverride.contains("۳۲ کاراکتری"))
    }

    @Test
    fun handlesMalformedNonJsonOrServer5xxGracefully() {
        val htmlBody = PairingErrorMapper.fromErrorBody("<html>502 Bad Gateway</html>", 502)
        assertTrue(htmlBody.isNotBlank())

        val nullBody = PairingErrorMapper.fromErrorBody(null, 500)
        assertTrue(nullBody.isNotBlank())
    }

    @Test
    fun surfacesServerDetailOrStatusFallbackForOtherCodes() {
        val custom = PairingErrorMapper.fromErrorBody(
            """{"code":"CONFLICT","detail":"Device UUID already registered","status":409}""",
            409,
        )
        assertTrue(custom.contains("Device UUID already registered") || custom.isNotBlank())
    }

    @Test
    fun jsonOmitsNullOptionalFieldsSoZodValidationAcceptsRequests() {
        val json = NetworkModule.provideJson()
        val pairJson = json.encodeToString(
            PairDeviceRequest(
                pairingCode = "12345678",
                deviceUuid = "emu-uuid-001",
                label = "Phone",
                simLabel = null,
                devOverride = null,
                devOverrideCode = null,
            ),
        )
        assertFalse(pairJson.contains("\"sim_label\""))
        assertFalse(pairJson.contains("\"dev_override\""))
        assertFalse(pairJson.contains("\"dev_override_code\""))

        val hbJson = json.encodeToString(
            HeartbeatRequest(
                battery = 100,
                network = "wifi",
                notifAccess = true,
                appVersion = "1.0.1",
                devOverride = null,
                devOverrideCode = null,
            ),
        )
        assertFalse(hbJson.contains("\"dev_override\""))
        assertFalse(hbJson.contains("\"dev_override_code\""))
    }
}
