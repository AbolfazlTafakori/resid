package ir.resid.app.data.net

import ir.resid.app.BuildConfig
import ir.resid.app.data.db.DeviceConfigDao
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.Interceptor
import okhttp3.Response
import javax.inject.Inject

class BaseUrlInterceptor @Inject constructor(
    private val configDao: DeviceConfigDao,
) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val original = chain.request()
        val cfg = configDao.getSync()

        val overrideUrl = original.header("X-Override-Base-Url")
        val headerDevOverride = original.header("X-Dev-Override")
        val headerDevCode = original.header("X-Dev-Override-Code")

        val devOverrideEnabled = headerDevOverride?.toBooleanStrictOrNull() ?: (cfg?.devOverrideEnabled == true)
        val devOverrideCode = headerDevCode ?: cfg?.devOverrideCode

        val targetBase = (overrideUrl ?: cfg?.baseUrl ?: "http://10.0.2.2:3001")
            .trim()
            .trimEnd('/')

        UrlPolicy.assertAllowedOrThrow(
            rawUrl = targetBase,
            allowCleartextBuild = BuildConfig.ALLOW_CLEARTEXT,
            devOverrideEnabled = devOverrideEnabled,
            devOverrideCode = devOverrideCode,
        )

        val parsedBase = targetBase.toHttpUrlOrNull()
        val reqBuilder = original.newBuilder()
            .removeHeader("X-Override-Base-Url")
            .removeHeader("X-Dev-Override")
            .removeHeader("X-Dev-Override-Code")

        if (parsedBase != null) {
            val baseSegments = parsedBase.pathSegments.filter { it.isNotEmpty() }
            val origSegments = original.url.pathSegments.filter { it.isNotEmpty() }
            val combinedBuilder = original.url.newBuilder()
                .scheme(parsedBase.scheme)
                .host(parsedBase.host)
                .port(parsedBase.port)
                .encodedPath("/")
            for (seg in baseSegments) {
                combinedBuilder.addPathSegment(seg)
            }
            for (seg in origSegments) {
                combinedBuilder.addPathSegment(seg)
            }
            val finalUrl = combinedBuilder.build()
            UrlPolicy.assertAllowedOrThrow(
                rawUrl = finalUrl.toString(),
                allowCleartextBuild = BuildConfig.ALLOW_CLEARTEXT,
                devOverrideEnabled = devOverrideEnabled,
                devOverrideCode = devOverrideCode,
            )
            reqBuilder.url(finalUrl)
        }

        return chain.proceed(reqBuilder.build())
    }
}
