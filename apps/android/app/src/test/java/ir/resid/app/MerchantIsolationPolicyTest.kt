package ir.resid.app

import ir.resid.app.merchant.MerchantIsolationPolicy
import ir.resid.app.merchant.MerchantSection
import ir.tazhadpay.core.data.PreviewFixtures
import ir.tazhadpay.core.data.PreviewMerchantPortalRepository
import ir.tazhadpay.core.data.RepoResult
import ir.tazhadpay.core.domain.AppRole
import ir.tazhadpay.core.domain.AuthUserModel
import ir.tazhadpay.core.domain.MerchantMembershipModel
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class MerchantIsolationPolicyTest {
    @Test
    fun `merchant app strictly rejects non-merchant roles`() {
        val owner = AuthUserModel(
            id = "u1",
            email = "owner@tazhadpay.ir",
            role = AppRole.OWNER,
            totpEnabled = true,
            mustChangePassword = false,
            totpRequired = true,
            requiresSecuritySetup = false,
            memberships = emptyList(),
            tenancyMode = "multi",
        )
        val admin = owner.copy(role = AppRole.ADMIN)
        val support = owner.copy(role = AppRole.SUPPORT)
        val merchant = owner.copy(
            role = AppRole.MERCHANT,
            memberships = listOf(MerchantMembershipModel("m-ava", "فروشگاه نمونه آوا", AppRole.MERCHANT)),
            tenancyMode = "single",
        )

        assertFalse(MerchantIsolationPolicy.canEnterMerchantApp(owner))
        assertFalse(MerchantIsolationPolicy.canEnterMerchantApp(admin))
        assertFalse(MerchantIsolationPolicy.canEnterMerchantApp(support))
        assertTrue(MerchantIsolationPolicy.canEnterMerchantApp(merchant))
        assertEquals("m-ava", MerchantIsolationPolicy.activeMerchantId(merchant))
    }

    @Test
    fun `merchant isolation disables owner controls and internal audit logs`() {
        assertFalse(MerchantIsolationPolicy.isPlatformWideControlsVisible())
        assertFalse(MerchantIsolationPolicy.isInternalAuditVisible())
    }

    @Test
    fun `merchant filters exclude foreign store orders and messages`() {
        val ownOrders = MerchantIsolationPolicy.filterOwnOrders("m-ava", PreviewFixtures.orders)
        assertTrue(ownOrders.isNotEmpty())
        assertTrue(ownOrders.all { it.merchantId == "m-ava" })

        val ownMsgs = MerchantIsolationPolicy.filterOwnMessages("m-ava", PreviewFixtures.messages)
        assertTrue(ownMsgs.isNotEmpty())
        assertTrue(ownMsgs.all { it.merchantId == "m-ava" })
    }

    @Test
    fun `preview merchant portal repo never returns shared stores or foreign cards`() = runBlocking {
        val repo = PreviewMerchantPortalRepository()
        val cards = (repo.listOwnCards() as RepoResult.Success).value
        assertTrue(cards.isNotEmpty())
        assertTrue(cards.all { it.owningMerchantId == "m-ava" && it.sharedWithStores.isEmpty() })

        val sections = MerchantSection.entries.map { it.name }
        assertFalse(sections.contains("AUDIT_LOG"))
        assertFalse(sections.contains("ALL_STORES"))
    }
}
