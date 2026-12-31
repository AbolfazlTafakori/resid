package ir.tazhadpay.owner

import android.content.Context
import android.content.pm.PackageManager
import android.hardware.biometrics.BiometricPrompt
import android.os.Build
import android.os.CancellationSignal
import androidx.core.content.ContextCompat

object OwnerBiometricHelper {
    fun isDeviceBiometricCapable(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return false
        val pm = context.packageManager
        return pm.hasSystemFeature(PackageManager.FEATURE_FINGERPRINT) ||
            (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
                (pm.hasSystemFeature(PackageManager.FEATURE_FACE) || pm.hasSystemFeature(PackageManager.FEATURE_IRIS)))
    }

    fun authenticate(
        context: Context,
        title: String,
        subtitle: String,
        onSuccess: () -> Unit,
        onFallbackOrError: (String) -> Unit,
    ) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
            onFallbackOrError("حسگر بیومتریک در این نسخه اندروید در دسترس نیست؛ از پین امنیتی استفاده کنید.")
            return
        }
        val executor = ContextCompat.getMainExecutor(context)
        val signal = CancellationSignal()
        val builder = BiometricPrompt.Builder(context)
            .setTitle(title)
            .setSubtitle(subtitle)
            .setNegativeButton("استفاده از پین", executor) { _, _ ->
                onFallbackOrError("ورود با پین انتخاب شد")
            }
        runCatching {
            val prompt = builder.build()
            prompt.authenticate(
                signal,
                executor,
                object : BiometricPrompt.AuthenticationCallback() {
                    override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult?) {
                        onSuccess()
                    }

                    override fun onAuthenticationError(errorCode: Int, errString: CharSequence?) {
                        onFallbackOrError(errString?.toString() ?: "تأیید بیومتریک لغو شد")
                    }

                    override fun onAuthenticationFailed() {
                        onFallbackOrError("اثر انگشت یا چهره تطابق نداشت")
                    }
                },
            )
        }.onFailure { err ->
            onFallbackOrError(err.localizedMessage ?: "امکان باز کردن قفل بیومتریک وجود ندارد")
        }
    }
}
