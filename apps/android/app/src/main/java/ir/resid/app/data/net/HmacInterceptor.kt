package ir.resid.app.data.net

import ir.resid.app.data.db.DeviceConfigDao
import okhttp3.Interceptor
import okhttp3.Response
import okio.Buffer
import java.util.UUID
import javax.inject.Inject

class HmacInterceptor @Inject constructor(
    private val configDao: DeviceConfigDao,
) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val request = chain.request()
        if (
            request.url.encodedPath.endsWith("/v1/device/pair") ||
            request.url.encodedPath.endsWith("/healthz") ||
            request.url.encodedPath.contains("/v1/app/download/")
        ) {
            return chain.proceed(request)
        }

        val cfg = configDao.getSync()
        val deviceId = cfg?.deviceId
        val deviceSecret = cfg?.deviceSecret
        if (deviceId.isNullOrBlank() || deviceSecret.isNullOrBlank()) {
            return chain.proceed(request)
        }

        val bodyText = request.body?.let { body ->
            val buffer = Buffer()
            body.writeTo(buffer)
            buffer.readUtf8()
        } ?: ""

        val timestamp = (System.currentTimeMillis() / 1000L).toString()
        val nonce = UUID.randomUUID().toString()
        val signature = CryptoUtils.hmacSha256Hex(
            message = "$timestamp$nonce$bodyText",
            secret = deviceSecret,
        )

        val signedRequest = request.newBuilder()
            .header("X-Device-Id", deviceId)
            .header("X-Timestamp", timestamp)
            .header("X-Nonce", nonce)
            .header("X-Signature", signature)
            .build()

        return chain.proceed(signedRequest)
    }
}
