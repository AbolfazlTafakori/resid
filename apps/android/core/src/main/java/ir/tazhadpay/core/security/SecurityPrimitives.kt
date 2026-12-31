package ir.tazhadpay.core.security

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import android.view.WindowManager
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.ui.platform.LocalContext
import dagger.hilt.android.qualifiers.ApplicationContext
import java.nio.charset.StandardCharsets
import java.security.KeyStore
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.inject.Inject
import javax.inject.Singleton

private const val KEYSTORE_PROVIDER = "AndroidKeyStore"
private const val KEY_ALIAS = "tazhadpay_session_aes_v1"
private const val AES_GCM = "AES/GCM/NoPadding"
private const val GCM_TAG_BITS = 128
private const val PREF_FILE = "tazhadpay_secure_vault"

data class SessionSnapshot(
    val accessToken: String = "",
    val refreshToken: String = "",
    val userId: String = "",
    val email: String = "",
    val userRole: String = "",
    val boundDeviceUuid: String = "",
    val biometricEnabled: Boolean = false,
    val hasPinLock: Boolean = false,
    val sessionTimeoutMinutes: Int = 15,
    val lastActiveAtMs: Long = 0L,
) {
    val isAuthenticated: Boolean
        get() = accessToken.isNotBlank() && refreshToken.isNotBlank()
}

@Singleton
class SecureSessionStore @Inject constructor(
    @ApplicationContext private val context: Context,
) {
    private val prefs = context.getSharedPreferences(PREF_FILE, Context.MODE_PRIVATE)
    private val rng = SecureRandom()

    fun getOrCreateDeviceUuid(): String {
        val existing = readDecrypted(KEY_DEVICE_UUID)
        if (!existing.isNullOrBlank()) return existing
        val created = UUID.randomUUID().toString()
        writeEncrypted(KEY_DEVICE_UUID, created)
        return created
    }

    fun readSession(): SessionSnapshot {
        return SessionSnapshot(
            accessToken = readDecrypted(KEY_ACCESS_TOKEN).orEmpty(),
            refreshToken = readDecrypted(KEY_REFRESH_TOKEN).orEmpty(),
            userId = prefs.getString(KEY_USER_ID, "").orEmpty(),
            email = prefs.getString(KEY_EMAIL, "").orEmpty(),
            userRole = prefs.getString(KEY_ROLE, "").orEmpty(),
            boundDeviceUuid = getOrCreateDeviceUuid(),
            biometricEnabled = prefs.getBoolean(KEY_BIOMETRIC, false),
            hasPinLock = !prefs.getString(KEY_PIN_HASH, null).isNullOrBlank(),
            sessionTimeoutMinutes = prefs.getInt(KEY_TIMEOUT_MIN, 15).coerceIn(1, 240),
            lastActiveAtMs = prefs.getLong(KEY_LAST_ACTIVE_MS, 0L),
        )
    }

    fun saveTokens(
        accessToken: String,
        refreshToken: String,
        userId: String,
        email: String,
        userRole: String,
    ) {
        writeEncrypted(KEY_ACCESS_TOKEN, accessToken)
        writeEncrypted(KEY_REFRESH_TOKEN, refreshToken)
        prefs.edit()
            .putString(KEY_USER_ID, userId)
            .putString(KEY_EMAIL, email)
            .putString(KEY_ROLE, userRole)
            .putLong(KEY_LAST_ACTIVE_MS, System.currentTimeMillis())
            .apply()
    }

    fun touchActivity(nowMs: Long = System.currentTimeMillis()) {
        prefs.edit().putLong(KEY_LAST_ACTIVE_MS, nowMs).apply()
    }

    fun isSessionTimedOut(nowMs: Long = System.currentTimeMillis()): Boolean {
        val snapshot = readSession()
        if (!snapshot.isAuthenticated) return false
        val last = snapshot.lastActiveAtMs
        if (last <= 0L) return false
        val limitMs = snapshot.sessionTimeoutMinutes * 60_000L
        return nowMs - last > limitMs
    }

    fun setBiometricEnabled(enabled: Boolean) {
        prefs.edit().putBoolean(KEY_BIOMETRIC, enabled).apply()
    }

    fun setSessionTimeoutMinutes(minutes: Int) {
        prefs.edit().putInt(KEY_TIMEOUT_MIN, minutes.coerceIn(1, 240)).apply()
    }

    fun setPin(pin: String) {
        val salt = ByteArray(16).also { rng.nextBytes(it) }
        val hash = hashPin(pin, salt)
        prefs.edit()
            .putString(KEY_PIN_SALT, Base64.encodeToString(salt, Base64.NO_WRAP))
            .putString(KEY_PIN_HASH, hash)
            .apply()
    }

    fun verifyPin(candidate: String): Boolean {
        val saltB64 = prefs.getString(KEY_PIN_SALT, null) ?: return false
        val expected = prefs.getString(KEY_PIN_HASH, null) ?: return false
        val salt = runCatching { Base64.decode(saltB64, Base64.NO_WRAP) }.getOrNull() ?: return false
        val actual = hashPin(candidate, salt)
        return MessageDigest.isEqual(
            actual.toByteArray(StandardCharsets.UTF_8),
            expected.toByteArray(StandardCharsets.UTF_8),
        )
    }

    fun clearPin() {
        prefs.edit().remove(KEY_PIN_SALT).remove(KEY_PIN_HASH).apply()
    }

    fun clearSession() {
        prefs.edit()
            .remove(KEY_ACCESS_TOKEN)
            .remove(KEY_REFRESH_TOKEN)
            .remove(KEY_USER_ID)
            .remove(KEY_EMAIL)
            .remove(KEY_ROLE)
            .remove(KEY_LAST_ACTIVE_MS)
            .apply()
    }

    private fun hashPin(pin: String, salt: ByteArray): String {
        val digest = MessageDigest.getInstance("SHA-256")
        digest.update(salt)
        digest.update(pin.toByteArray(StandardCharsets.UTF_8))
        return digest.digest().joinToString("") { "%02x".format(it) }
    }

    private fun getOrCreateAesKey(): SecretKey? = runCatching {
        val ks = KeyStore.getInstance(KEYSTORE_PROVIDER).apply { load(null) }
        val existing = ks.getKey(KEY_ALIAS, null) as? SecretKey
        if (existing != null) return@runCatching existing
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE_PROVIDER)
        val spec = KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build()
        generator.init(spec)
        generator.generateKey()
    }.getOrNull()

    private fun writeEncrypted(key: String, plaintext: String) {
        val secretKey = getOrCreateAesKey()
        if (secretKey == null) {
            // In local JVM unit tests where AndroidKeyStore is absent, avoid crashing.
            prefs.edit().putString(key, plaintext).apply()
            return
        }
        val cipher = Cipher.getInstance(AES_GCM)
        cipher.init(Cipher.ENCRYPT_MODE, secretKey)
        val encrypted = cipher.doFinal(plaintext.toByteArray(StandardCharsets.UTF_8))
        val packed = Base64.encodeToString(cipher.iv, Base64.NO_WRAP) +
            ":" +
            Base64.encodeToString(encrypted, Base64.NO_WRAP)
        prefs.edit().putString(key, packed).apply()
    }

    private fun readDecrypted(key: String): String? {
        val stored = prefs.getString(key, null) ?: return null
        val secretKey = getOrCreateAesKey() ?: return stored
        val parts = stored.split(":", limit = 2)
        if (parts.size != 2) return null
        return runCatching {
            val iv = Base64.decode(parts[0], Base64.NO_WRAP)
            val ciphertext = Base64.decode(parts[1], Base64.NO_WRAP)
            val cipher = Cipher.getInstance(AES_GCM)
            cipher.init(Cipher.DECRYPT_MODE, secretKey, GCMParameterSpec(GCM_TAG_BITS, iv))
            String(cipher.doFinal(ciphertext), StandardCharsets.UTF_8)
        }.getOrNull()
    }

    private companion object {
        const val KEY_ACCESS_TOKEN = "access_token_enc"
        const val KEY_REFRESH_TOKEN = "refresh_token_enc"
        const val KEY_DEVICE_UUID = "bound_device_uuid_enc"
        const val KEY_USER_ID = "user_id"
        const val KEY_EMAIL = "email"
        const val KEY_ROLE = "user_role"
        const val KEY_BIOMETRIC = "biometric_enabled"
        const val KEY_PIN_SALT = "pin_salt"
        const val KEY_PIN_HASH = "pin_hash"
        const val KEY_TIMEOUT_MIN = "session_timeout_min"
        const val KEY_LAST_ACTIVE_MS = "last_active_ms"
    }
}

private tailrec fun Context.findActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
}

/**
 * Enables Android FLAG_SECURE while a sensitive operational screen (API keys, webhook secrets,
 * device pairing secrets, full raw messages, security settings) is active in composition.
 */
@Composable
fun SecureScreenEffect(enabled: Boolean = true) {
    val context = LocalContext.current
    DisposableEffect(context, enabled) {
        val window = context.findActivity()?.window
        if (enabled && window != null) {
            window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        }
        onDispose {
            if (enabled && window != null) {
                window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
            }
        }
    }
}
