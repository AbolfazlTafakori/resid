package ir.resid.app.update

import ir.resid.app.data.net.AppLatestResponse
import java.io.File
import java.io.FileInputStream
import java.security.MessageDigest

sealed interface UpdateDecision {
    data object UpToDate : UpdateDecision
    data class UpdateAvailable(
        val latest: AppLatestResponse,
        val blocking: Boolean,
        val belowMinimumSupported: Boolean,
    ) : UpdateDecision
}

object UpdatePolicy {
    fun evaluate(installedVersionCode: Int, latest: AppLatestResponse): UpdateDecision {
        if (latest.versionCode <= 0 || latest.apkUrl.isNullOrBlank() || latest.sha256.isNullOrBlank()) {
            return UpdateDecision.UpToDate
        }
        val belowMin = installedVersionCode < latest.minSupportedVersionCode
        if (latest.versionCode > installedVersionCode || belowMin) {
            return UpdateDecision.UpdateAvailable(
                latest = latest,
                blocking = belowMin || latest.force,
                belowMinimumSupported = belowMin,
            )
        }
        return UpdateDecision.UpToDate
    }

    fun sha256HexFile(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        FileInputStream(file).use { input ->
            val buf = ByteArray(8192)
            while (true) {
                val read = input.read(buf)
                if (read <= 0) break
                digest.update(buf, 0, read)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it.toInt() and 0xff) }
    }

    fun verifyApkChecksum(file: File, expectedSha256Hex: String): Boolean {
        if (!file.exists() || !file.isFile || file.length() <= 0L) return false
        val actual = sha256HexFile(file)
        return actual.equals(expectedSha256Hex.trim(), ignoreCase = true)
    }
}
