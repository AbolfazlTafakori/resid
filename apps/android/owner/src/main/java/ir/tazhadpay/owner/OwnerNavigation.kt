package ir.tazhadpay.owner

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Rule
import androidx.compose.material.icons.rounded.AccountBalance
import androidx.compose.material.icons.rounded.AccountBalanceWallet
import androidx.compose.material.icons.rounded.Analytics
import androidx.compose.material.icons.rounded.Api
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.GridView
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.MarkEmailRead
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.PhoneAndroid
import androidx.compose.material.icons.rounded.Security
import androidx.compose.material.icons.rounded.Storefront
import androidx.compose.material.icons.rounded.VerifiedUser
import androidx.compose.material.icons.rounded.Wallet
import androidx.compose.material.icons.rounded.Webhook
import androidx.compose.ui.graphics.vector.ImageVector
import java.net.URI

enum class OwnerDestination(
    val route: String,
    val labelFa: String,
    val shortTabFa: String,
    val icon: ImageVector,
    val inBottomBar: Boolean,
    val isMoreChild: Boolean = false,
) {
    OVERVIEW("overview", "نمای کلی", "نمای کلی", Icons.Rounded.Home, true),
    MESSAGES("messages", "پیام‌ها", "پیام‌ها", Icons.Rounded.MarkEmailRead, true),
    STORES("stores", "فروشگاه‌ها", "فروشگاه‌ها", Icons.Rounded.Storefront, true),
    DEVICES("devices", "دستگاه‌ها", "دستگاه‌ها", Icons.Rounded.PhoneAndroid, true),
    MORE("more", "بیشتر", "بیشتر", Icons.Rounded.GridView, true),

    BANK_ACCOUNTS("bank-accounts", "کارت‌ها و حساب‌ها", "کارت‌ها", Icons.Rounded.AccountBalance, false, isMoreChild = true),
    WALLETS("wallets", "کیف پول‌ها", "کیف پول‌ها", Icons.Rounded.Wallet, false, isMoreChild = true),
    SETTLEMENT("settlement", "تسویه‌ها", "تسویه‌ها", Icons.Rounded.AccountBalanceWallet, false, isMoreChild = true),
    WEBHOOKS("webhooks", "وب‌هوک‌ها", "وب‌هوک‌ها", Icons.Rounded.Webhook, false, isMoreChild = true),
    ACCOUNTING("accounting", "گزارش حسابداری", "حسابداری", Icons.Rounded.Analytics, false, isMoreChild = true),
    AUDIT_LOG("audit-log", "گزارش فعالیت", "گزارش فعالیت", Icons.Rounded.VerifiedUser, false, isMoreChild = true),
    SECURITY_SETTINGS("security", "تنظیمات امنیتی", "امنیت", Icons.Rounded.Security, false, isMoreChild = true),

    ORDERS("orders", "سفارش‌ها", "سفارش‌ها", Icons.Rounded.Description, false, isMoreChild = false),
    PAYMENT_LINKS("payment-links", "لینک‌های پرداخت", "لینک‌ها", Icons.Rounded.Link, false, isMoreChild = false),
    UNMATCHED("unmatched", "تطبیق‌نشده‌ها", "مغایرت‌ها", Icons.AutoMirrored.Rounded.Rule, false, isMoreChild = false),
    ALERTS("alerts", "هشدارهای عملیاتی", "هشدارها", Icons.Rounded.NotificationsActive, false, isMoreChild = false),
    API_STATUS("api-status", "وضعیت API", "API", Icons.Rounded.Api, false, isMoreChild = true),
    ;

    companion object {
        val primaryTabs: List<OwnerDestination> = entries.filter { it.inBottomBar }
        val moreDestinations: List<OwnerDestination> = listOf(
            BANK_ACCOUNTS,
            WALLETS,
            SETTLEMENT,
            WEBHOOKS,
            ACCOUNTING,
            AUDIT_LOG,
            SECURITY_SETTINGS,
        )
    }
}

enum class StoreDetailTab(val labelFa: String) {
    OVERVIEW("نمای کلی"),
    ORDERS("سفارش‌ها"),
    SETTLEMENT("تسویه‌ها"),
    DEVICES("دستگاه‌ها"),
    WEBHOOKS("وب‌هوک‌ها"),
    ACCESS_SETTINGS("دسترسی‌ها"),
}

data class OwnerDeepLinkTarget(
    val destination: OwnerDestination,
    val storeId: String? = null,
    val messageId: String? = null,
)

object OwnerDeepLinkRouter {
    fun parseUri(uriString: String?): OwnerDeepLinkTarget? {
        if (uriString.isNullOrBlank()) return null
        val uri = runCatching { URI(uriString.trim()) }.getOrNull() ?: return null
        if (uri.scheme != "tazhadpay" || uri.host != "owner") return null
        val segments = uri.path.orEmpty().trim('/').split('/').filter { it.isNotBlank() }
        val head = segments.firstOrNull() ?: return OwnerDeepLinkTarget(OwnerDestination.OVERVIEW)
        val dest = OwnerDestination.entries.firstOrNull { it.route == head } ?: return null
        val arg = segments.getOrNull(1)
        return when (dest) {
            OwnerDestination.STORES -> OwnerDeepLinkTarget(dest, storeId = arg)
            OwnerDestination.MESSAGES -> OwnerDeepLinkTarget(dest, messageId = arg)
            else -> OwnerDeepLinkTarget(dest)
        }
    }
}
