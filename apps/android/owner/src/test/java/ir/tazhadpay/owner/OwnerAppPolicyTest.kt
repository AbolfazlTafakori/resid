package ir.tazhadpay.owner

import ir.tazhadpay.core.data.PreviewFixtures
import ir.tazhadpay.core.domain.AppRole
import ir.tazhadpay.core.domain.StoreFilterKind
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class OwnerAppPolicyTest {
    @Test
    fun `rbac restricts sensitive owner actions and blocks support mutations`() {
        for (action in OwnerSensitiveAction.entries) {
            assertTrue("Owner should allow $action", OwnerAccessPolicy.isAllowed(AppRole.OWNER, action))
            assertFalse("Support must not allow $action", OwnerAccessPolicy.isAllowed(AppRole.SUPPORT, action))
            assertFalse("Merchant must not allow $action", OwnerAccessPolicy.isAllowed(AppRole.MERCHANT, action))
        }

        assertTrue(OwnerAccessPolicy.isAllowed(AppRole.ADMIN, OwnerSensitiveAction.CONFIRM_ORDER_MATCH))
        assertTrue(OwnerAccessPolicy.isAllowed(AppRole.ADMIN, OwnerSensitiveAction.GENERATE_PAIRING_CODE))
        assertFalse(OwnerAccessPolicy.isAllowed(AppRole.ADMIN, OwnerSensitiveAction.SOFT_DELETE_STORE))
        assertFalse(OwnerAccessPolicy.isAllowed(AppRole.ADMIN, OwnerSensitiveAction.ROTATE_WEBHOOK_SECRET))
        assertFalse(OwnerAccessPolicy.isAllowed(AppRole.ADMIN, OwnerSensitiveAction.MANAGE_BANK_ACCOUNT))
    }

    @Test
    fun `permanent store deletion is permanently disabled on mobile`() {
        assertFalse(OwnerAccessPolicy.isPermanentStoreDeletionAllowed())
    }

    @Test
    fun `store filters and search match slug, status, attention, and sales ordering`() {
        val stores = PreviewFixtures.stores

        val bySlug = OwnerAccessPolicy.filterStores(stores, StoreFilterKind.ALL, "pars-digital")
        assertEquals(1, bySlug.size)
        assertEquals("m-pars", bySlug.first().id)

        val suspended = OwnerAccessPolicy.filterStores(stores, StoreFilterKind.SUSPENDED, "")
        assertTrue(suspended.isNotEmpty())
        assertTrue(suspended.all { it.status == "suspended" })

        val noActiveDev = OwnerAccessPolicy.filterStores(stores, StoreFilterKind.NO_ACTIVE_DEVICE, "")
        assertTrue(noActiveDev.all { it.activeDevicesCount == 0 })

        val highest = OwnerAccessPolicy.filterStores(stores, StoreFilterKind.HIGHEST_SALES, "")
        assertTrue(highest.zipWithNext().all { (a, b) -> a.salesPeriodRial >= b.salesPeriodRial })
    }

    @Test
    fun `deep link parser resolves owner destinations and rejects foreign schemes`() {
        val storeTarget = OwnerDeepLinkRouter.parseUri("tazhadpay://owner/stores/m-ava")
        assertNotNull(storeTarget)
        assertEquals(OwnerDestination.STORES, storeTarget?.destination)
        assertEquals("m-ava", storeTarget?.storeId)

        val alertsTarget = OwnerDeepLinkRouter.parseUri("tazhadpay://owner/alerts")
        assertEquals(OwnerDestination.ALERTS, alertsTarget?.destination)

        val accountingTarget = OwnerDeepLinkRouter.parseUri("tazhadpay://owner/accounting")
        assertEquals(OwnerDestination.ACCOUNTING, accountingTarget?.destination)

        assertNull(OwnerDeepLinkRouter.parseUri("https://evil.example/owner/stores"))
        assertNull(OwnerDeepLinkRouter.parseUri("tazhadpay://merchant/stores"))
    }

    @Test
    fun `owner navigation has 5 bottom tabs, 7 more sections, and 6 store detail tabs`() {
        assertEquals(5, OwnerDestination.primaryTabs.size)
        assertEquals(7, OwnerDestination.moreDestinations.size)
        assertEquals(6, StoreDetailTab.entries.size)
        assertEquals("گزارش فعالیت", OwnerDestination.AUDIT_LOG.labelFa)
        assertEquals("دسترسی‌ها", StoreDetailTab.ACCESS_SETTINGS.labelFa)
    }
}
