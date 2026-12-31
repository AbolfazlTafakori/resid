package ir.tazhadpay.owner

import ir.tazhadpay.core.domain.AppRole
import ir.tazhadpay.core.domain.StoreFilterKind
import ir.tazhadpay.core.domain.StoreSummaryItem
import ir.tazhadpay.core.format.PersianFormatters

enum class OwnerSensitiveAction(val labelFa: String, val requiresOwnerRole: Boolean = false) {
    REVEAL_RAW_MESSAGE("مشاهده متن خام پیامک بانکی"),
    CONFIRM_ORDER_MATCH("تأیید و تطبیق دستی واریز با سفارش"),
    IGNORE_MESSAGE("نادیده‌گرفتن پیامک"),
    REPLAY_MESSAGE("بازپردازش پیامک"),
    CREATE_OR_MODIFY_STORE("ایجاد یا تغییر وضعیت فروشگاه"),
    SOFT_DELETE_STORE("حذف نرم فروشگاه", requiresOwnerRole = true),
    ROTATE_WEBHOOK_SECRET("بازتولید کلید امضای وب‌هوک", requiresOwnerRole = true),
    MANAGE_BANK_ACCOUNT("ایجاد، اشتراک‌گذاری یا حذف نرم حساب بانکی", requiresOwnerRole = true),
    GENERATE_PAIRING_CODE("صدور کد اتصال دستگاه رله"),
    CHANGE_DEVICE_STATE("تغییر وضعیت دستگاه رله"),
    CHANGE_SECURITY_POLICY("تغییر تنظیمات امنیتی و نشست"),
}

object OwnerAccessPolicy {
    fun isAllowed(role: AppRole, action: OwnerSensitiveAction): Boolean {
        if (action.requiresOwnerRole) return role.isOwner
        return role.canOperateAdmin
    }

    fun filterStores(
        stores: List<StoreSummaryItem>,
        filter: StoreFilterKind,
        query: String,
    ): List<StoreSummaryItem> {
        val q = PersianFormatters.normalizeDigits(query.trim())
        val searched = stores.filter { store ->
            q.isEmpty() ||
                store.name.contains(q, ignoreCase = true) ||
                store.slug.contains(q, ignoreCase = true) ||
                store.id.contains(q, ignoreCase = true) ||
                store.ownerEmail.orEmpty().contains(q, ignoreCase = true)
        }
        return when (filter) {
            StoreFilterKind.ALL -> searched
            StoreFilterKind.ACTIVE -> searched.filter { it.status == "active" }
            StoreFilterKind.SUSPENDED -> searched.filter { it.status == "suspended" }
            StoreFilterKind.NEEDS_ATTENTION -> searched.filter {
                it.unmatchedCount > 0 || !it.webhookHealthy || it.activeDevicesCount == 0
            }
            StoreFilterKind.NO_ACTIVE_DEVICE -> searched.filter { it.activeDevicesCount == 0 }
            StoreFilterKind.NO_BANK_ACCOUNT -> searched.filter { it.cardsCount == 0 }
            StoreFilterKind.HIGHEST_SALES -> searched.sortedByDescending { it.salesPeriodRial }
            StoreFilterKind.LOWEST_SALES -> searched.sortedBy { it.salesPeriodRial }
        }
    }

    fun isPermanentStoreDeletionAllowed(): Boolean = false
}
