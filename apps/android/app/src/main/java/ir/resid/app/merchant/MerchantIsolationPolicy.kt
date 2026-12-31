package ir.resid.app.merchant

import ir.tazhadpay.core.domain.AppRole
import ir.tazhadpay.core.domain.AuthUserModel
import ir.tazhadpay.core.domain.BankMessageItem
import ir.tazhadpay.core.domain.OrderSummaryItem

/**
 * Enforces strict single-merchant isolation inside TazhadPAY Merchant Relay (:app).
 * Server-side TenancyGuard remains the authoritative control; this client policy guarantees
 * no owner-only controls, cross-merchant filters, or audit logs are ever requested or rendered.
 */
object MerchantIsolationPolicy {
    fun canEnterMerchantApp(user: AuthUserModel): Boolean {
        return user.role == AppRole.MERCHANT
    }

    fun activeMerchantId(user: AuthUserModel): String? {
        return user.memberships.firstOrNull()?.merchantId
    }

    fun filterOwnOrders(merchantId: String, orders: List<OrderSummaryItem>): List<OrderSummaryItem> {
        return orders.filter { it.merchantId == merchantId }
    }

    fun filterOwnMessages(merchantId: String, messages: List<BankMessageItem>): List<BankMessageItem> {
        return messages.filter { it.merchantId == merchantId }
    }

    fun isPlatformWideControlsVisible(): Boolean = false

    fun isInternalAuditVisible(): Boolean = false
}
