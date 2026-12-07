package ir.resid.app.oem

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings

enum class OemVendor(val labelFa: String) {
    XIAOMI("شیائومی / ردمی / پوکو (MIUI / HyperOS)"),
    HUAWEI("هواوی (EMUI / HarmonyOS)"),
    HONOR("آنر (MagicOS)"),
    SAMSUNG("سامسونگ (One UI)"),
    OPPO("اوپو / ریلمی / وان‌پلاس (ColorOS)"),
    VIVO("ویوو / آیکو (Funtouch / OriginOS)"),
    OTHER("سایر برندهای اندروید"),
}

data class OemGuidance(
    val vendor: OemVendor,
    val manufacturerRaw: String,
    val modelRaw: String,
    val steps: List<String>,
    val deepLinkLabel: String,
    val deepLinkVerifiedNote: String,
)

object OemHelper {
    fun detectVendor(manufacturer: String = Build.MANUFACTURER, brand: String = Build.BRAND): OemVendor {
        val m = "$manufacturer $brand".lowercase()
        return when {
            listOf("xiaomi", "redmi", "poco").any { m.contains(it) } -> OemVendor.XIAOMI
            m.contains("huawei") -> OemVendor.HUAWEI
            m.contains("honor") -> OemVendor.HONOR
            m.contains("samsung") -> OemVendor.SAMSUNG
            listOf("oppo", "realme", "oneplus").any { m.contains(it) } -> OemVendor.OPPO
            listOf("vivo", "iqoo").any { m.contains(it) } -> OemVendor.VIVO
            else -> OemVendor.OTHER
        }
    }

    fun getGuidance(): OemGuidance {
        val vendor = detectVendor()
        val (steps, linkLabel, note) = when (vendor) {
            OemVendor.XIAOMI -> Triple(
                listOf(
                    "۱. مسیر Settings -> Apps -> Manage apps -> رسید | رله پرداخت -> Autostart را روشن کنید.",
                    "۲. در بخش Battery saver گزینه «No restrictions» (بدون محدودیت) را انتخاب کنید.",
                    "۳. در صفحه برنامه‌های اخیر (Recents)، برنامه رسید را قفل (🔒) کنید تا بسته نشود.",
                ),
                "باز کردن تنظیمات شروع خودکار MIUI",
                "مسیر مستقیم شیائومی (miui.securitycenter) روی رام‌های جهانی تست متداول دارد؛ در صورت باز نشدن، صفحه اطلاعات برنامه باز می‌شود.",
            )
            OemVendor.HUAWEI, OemVendor.HONOR -> Triple(
                listOf(
                    "۱. به Settings -> Battery -> App launch بروید.",
                    "۲. مدیریت خودکار (Manage automatically) برنامه رسید را خاموش کنید.",
                    "۳. هر سه گزینه Auto-launch و Secondary launch و Run in background را روشن کنید.",
                ),
                "باز کردن تنظیمات App Launch هواوی/آنر",
                "هشدار: میان‌بر سیستمی هواوی/آنر بدون تست روی دستگاه واقعی به‌عنوان بهترین تلاش (Unverified) استفاده می‌شود و در صورت نبود اکتیویتی، اطلاعات برنامه باز خواهد شد.",
            )
            OemVendor.SAMSUNG -> Triple(
                listOf(
                    "۱. در App info -> Battery گزینه «Unrestricted» (نامحدود) را انتخاب کنید.",
                    "۲. در Device care -> Battery -> Background usage limits -> Never auto sleeping apps برنامه رسید را اضافه کنید.",
                ),
                "باز کردن مدیریت باتری سامسونگ",
                "میان‌بر مراقبت دستگاه سامسونگ (android.lool) در دستگاه‌های مختلف ممکن است به صفحه برنامه برگردد.",
            )
            OemVendor.OPPO -> Triple(
                listOf(
                    "۱. در App Info -> Battery usage گزینه Allow background activity و Allow auto-launch را فعال کنید.",
                    "۲. برنامه را در Recents قفل کنید.",
                ),
                "باز کردن تنظیمات پس‌زمینه ColorOS",
                "مسیر اختصاصی اوپو/ریلمی به‌صورت best-effort است و در صورت عدم پشتیبانی به اطلاعات برنامه برمی‌گردد.",
            )
            OemVendor.VIVO -> Triple(
                listOf(
                    "۱. در iManager / Settings -> Apps -> High background power consumption اجازه اجرا را فعال کنید.",
                    "۲. Autostart برنامه رسید را روشن کنید.",
                ),
                "باز کردن تنظیمات پس‌زمینه Vivo",
                "مسیر اختصاصی ویوو به‌صورت best-effort است و در صورت عدم پشتیبانی به اطلاعات برنامه برمی‌گردد.",
            )
            OemVendor.OTHER -> Triple(
                listOf(
                    "۱. در اطلاعات برنامه -> Battery گزینه Unrestricted یا Don't optimize را انتخاب کنید.",
                    "۲. اطمینان حاصل کنید اعلان سرویس رله در نوار وضعیت پنهان نشود.",
                ),
                "باز کردن اطلاعات برنامه",
                "مسیر استاندارد اندروید خام",
            )
        }
        return OemGuidance(
            vendor = vendor,
            manufacturerRaw = Build.MANUFACTURER,
            modelRaw = Build.MODEL,
            steps = steps,
            deepLinkLabel = linkLabel,
            deepLinkVerifiedNote = note,
        )
    }

    fun openOemSettingsWithFallback(context: Context): Boolean {
        val candidates = when (detectVendor()) {
            OemVendor.XIAOMI -> listOf(
                ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"),
                ComponentName("com.miui.securitycenter", "com.miui.powerkeeper.ui.HiddenAppsContainerManagementActivity"),
            )
            OemVendor.HUAWEI, OemVendor.HONOR -> listOf(
                ComponentName("com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity"),
                ComponentName("com.huawei.systemmanager", "com.huawei.systemmanager.optimize.process.ProtectActivity"),
                ComponentName("com.hihonor.systemmanager", "com.hihonor.systemmanager.startupmgr.ui.StartupNormalAppListActivity"),
            )
            OemVendor.SAMSUNG -> listOf(
                ComponentName("com.samsung.android.lool", "com.samsung.android.sm.battery.ui.BatteryActivity"),
                ComponentName("com.samsung.android.sm", "com.samsung.android.sm.battery.ui.BatteryActivity"),
            )
            OemVendor.OPPO -> listOf(
                ComponentName("com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity"),
                ComponentName("com.oplus.battery", "com.oplus.powermanager.fuelgaue.PowerControlActivity"),
            )
            OemVendor.VIVO -> listOf(
                ComponentName("com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.BgStartUpManager"),
                ComponentName("com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity"),
            )
            OemVendor.OTHER -> emptyList()
        }

        for (comp in candidates) {
            try {
                val intent = Intent().apply {
                    component = comp
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(intent)
                return true
            } catch (_: Exception) {
                // Continue to next candidate or fallback
            }
        }
        openAppDetailsFallback(context)
        return false
    }

    fun openAppDetailsFallback(context: Context) {
        val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.parse("package:${context.packageName}")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }
}
