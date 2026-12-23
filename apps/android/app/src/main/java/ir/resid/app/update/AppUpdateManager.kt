package ir.resid.app.update

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import dagger.hilt.android.qualifiers.ApplicationContext
import ir.resid.app.BuildConfig
import ir.resid.app.data.db.DeviceConfigDao
import ir.resid.app.data.db.EventLogger
import ir.resid.app.data.db.ReportShopDao
import ir.resid.app.data.net.AppLatestResponse
import ir.resid.app.data.net.ResidApiService
import ir.resid.app.data.net.UrlPolicy
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import retrofit2.Response
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.TimeUnit
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class AppUpdateManager @Inject constructor(
    @ApplicationContext private val context: Context,
    private val apiService: ResidApiService,
    private val deviceConfigDao: DeviceConfigDao,
    private val reportShopDao: ReportShopDao,
    private val eventLogger: EventLogger,
) {
    private val downloadClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(120, TimeUnit.SECONDS)
        .build()

    suspend fun checkForUpdates(): UpdateDecision {
        return try {
            val res = fetchLatest() ?: return UpdateDecision.UpToDate
            val latest = res.body()
            if (!res.isSuccessful || latest == null) {
                eventLogger.warn("UPDATE", "خطا در بررسی نسخه جدید", "HTTP ${res.code()}")
                return UpdateDecision.UpToDate
            }
            val decision = UpdatePolicy.evaluate(BuildConfig.VERSION_CODE, latest)
            if (decision is UpdateDecision.UpdateAvailable) {
                eventLogger.info(
                    "UPDATE",
                    "نسخه جدید یافت شد: ${latest.versionName} (${latest.versionCode})",
                    "blocking=${decision.blocking} minSupported=${latest.minSupportedVersionCode}",
                )
            }
            decision
        } catch (e: Exception) {
            eventLogger.warn("UPDATE", "عدم دسترسی به بررسی بروزرسانی", e.message)
            UpdateDecision.UpToDate
        }
    }

    /** A phone that only shows sales has no device to sign with, so it reads the public description. */
    private suspend fun fetchLatest(): Response<AppLatestResponse>? {
        if (deviceConfigDao.get()?.isPaired == true) return apiService.getLatestRelease()
        val shop = reportShopDao.first() ?: return null
        val res = apiService.getPublicRelease(shop.baseUrl)
        val release = res.body() ?: return null
        return Response.success(release.toLatest())
    }

    fun canRequestPackageInstalls(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.packageManager.canRequestPackageInstalls()
        } else {
            true
        }
    }

    fun createUnknownSourcesSettingsIntent(): Intent {
        return Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES).apply {
            data = Uri.parse("package:${context.packageName}")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
    }

    suspend fun downloadAndVerifyApk(latest: AppLatestResponse): Result<File> =
        withContext(Dispatchers.IO) {
            try {
                val cfg = deviceConfigDao.get()
                val baseUrl = cfg?.takeIf { it.isPaired }?.baseUrl ?: reportShopDao.first()?.baseUrl
                    ?: return@withContext Result.failure(IllegalStateException("دستگاه متصل نیست"))
                val rawUrl = latest.apkUrl
                    ?: return@withContext Result.failure(IllegalStateException("نشانی فایل APK موجود نیست"))
                val expectedSha = latest.sha256
                    ?: return@withContext Result.failure(IllegalStateException("امضای SHA-256 موجود نیست"))

                val fullUrl = if (rawUrl.startsWith("http://") || rawUrl.startsWith("https://")) {
                    rawUrl
                } else {
                    "${baseUrl.trimEnd('/')}/${rawUrl.trimStart('/')}"
                }

                UrlPolicy.assertAllowedOrThrow(
                    rawUrl = fullUrl,
                    allowCleartextBuild = BuildConfig.ALLOW_CLEARTEXT,
                    devOverrideEnabled = cfg?.devOverrideEnabled == true,
                    devOverrideCode = cfg?.devOverrideCode,
                )

                val updatesDir = File(context.filesDir, "updates").apply { mkdirs() }
                val targetFile = File(updatesDir, "resid-v${latest.versionCode}.apk")
                if (targetFile.exists()) {
                    targetFile.delete()
                }

                val request = Request.Builder().url(fullUrl).get().build()
                downloadClient.newCall(request).execute().use { resp ->
                    if (!resp.isSuccessful || resp.body == null) {
                        val code = resp.code
                        eventLogger.error("UPDATE", "دانلود فایل بروزرسانی ناموفق بود", "HTTP $code")
                        return@withContext Result.failure(
                            IllegalStateException("دانلود ناموفق (HTTP $code)"),
                        )
                    }
                    resp.body!!.byteStream().use { input ->
                        FileOutputStream(targetFile).use { output ->
                            input.copyTo(output)
                        }
                    }
                }

                if (!UpdatePolicy.verifyApkChecksum(targetFile, expectedSha)) {
                    targetFile.delete()
                    eventLogger.error(
                        "UPDATE",
                        "تطابق SHA-256 فایل بروزرسانی رد شد",
                        "expected=$expectedSha",
                    )
                    return@withContext Result.failure(
                        SecurityException("عدم تطابق امضای SHA-256 فایل دانلودشده؛ فایل حذف شد."),
                    )
                }

                eventLogger.info(
                    "UPDATE",
                    "فایل بروزرسانی با موفقیت دانلود و تایید شد",
                    "versionCode=${latest.versionCode} sha256=${expectedSha.take(16)}...",
                )
                Result.success(targetFile)
            } catch (e: Exception) {
                eventLogger.error("UPDATE", "خطا در دریافت بروزرسانی", e.message)
                Result.failure(e)
            }
        }

    fun launchInstaller(apkFile: File): Boolean {
        return try {
            val uri = FileProvider.getUriForFile(
                context,
                "${BuildConfig.APPLICATION_ID}.fileprovider",
                apkFile,
            )
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            true
        } catch (e: Exception) {
            false
        }
    }
}
