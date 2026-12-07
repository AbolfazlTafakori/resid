package ir.resid.app

import ir.resid.app.data.net.CryptoUtils
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class ManifestPermissionsTest {
    private val expectedAllowlist = setOf(
        "android.permission.RECEIVE_SMS",
        "android.permission.INTERNET",
        "android.permission.ACCESS_NETWORK_STATE",
        "android.permission.POST_NOTIFICATIONS",
        "android.permission.FOREGROUND_SERVICE",
        "android.permission.FOREGROUND_SERVICE_DATA_SYNC",
        "android.permission.RECEIVE_BOOT_COMPLETED",
        "android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS",
        "android.permission.SCHEDULE_EXACT_ALARM",
        "android.permission.REQUEST_INSTALL_PACKAGES",
        "android.permission.WAKE_LOCK",
    )

    private fun findManifestFile(): File {
        val candidates = listOf(
            File("src/main/AndroidManifest.xml"),
            File("app/src/main/AndroidManifest.xml"),
        )
        return candidates.firstOrNull { it.exists() }
            ?: error("Could not locate AndroidManifest.xml from ${File(".").absolutePath}")
    }

    @Test
    fun declaresExactFrozenAllowlistAndForbidsReadSms() {
        val manifest = findManifestFile().readText()
        val declared = Regex("""<uses-permission\s+android:name="([^"]+)"""")
            .findAll(manifest)
            .map { it.groupValues[1] }
            .toSet()

        assertTrue(
            "AndroidManifest.xml must declare RECEIVE_SMS",
            declared.contains("android.permission.RECEIVE_SMS"),
        )
        assertFalse(
            "AndroidManifest.xml must NEVER declare READ_SMS",
            declared.contains("android.permission.READ_SMS"),
        )
        assertEquals(
            "AndroidManifest.xml must match exact frozen permission allowlist",
            expectedAllowlist,
            declared,
        )
    }

    @Test
    fun convertsDigitsBetweenPersianAndLatin() {
        assertEquals("۱۲۳۴۵۶۷۸", CryptoUtils.toPersianDigits("12345678"))
        assertEquals("12345678", CryptoUtils.normalizeInputDigits("۱۲۳۴۵۶۷۸"))
        assertEquals("12345678", CryptoUtils.normalizeInputDigits("١٢٣٤٥٦٧٨"))
    }
}
