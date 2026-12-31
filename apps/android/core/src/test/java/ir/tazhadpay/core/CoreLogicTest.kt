package ir.tazhadpay.core

import ir.tazhadpay.core.data.PreviewFixtures
import ir.tazhadpay.core.data.PreviewOwnerOperationsRepository
import ir.tazhadpay.core.domain.AppRole
import ir.tazhadpay.core.domain.MessageFilterQuery
import ir.tazhadpay.core.domain.MessageProcessingStatus
import ir.tazhadpay.core.format.CurrencyDisplayMode
import ir.tazhadpay.core.format.PersianFormatters
import ir.tazhadpay.core.theme.TazhadPalette
import ir.tazhadpay.core.theme.TazhadSpacing
import ir.tazhadpay.core.theme.TazhadTextTokens
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class CoreLogicTest {
    @Test
    fun `currency formatting renders toman and rial with Persian digits`() {
        val toman = PersianFormatters.formatMoney(12_500_000L, CurrencyDisplayMode.TOMAN)
        assertEquals("۱٬۲۵۰٬۰۰۰ تومان", toman)

        val rial = PersianFormatters.formatMoney(12_500_000L, CurrencyDisplayMode.RIAL)
        assertEquals("۱۲٬۵۰۰٬۰۰۰ ریال", rial)

        val withRemainder = PersianFormatters.formatMoney(12_500_005L, CurrencyDisplayMode.TOMAN)
        assertTrue(withRemainder.contains("(+۵ ریال)"))
    }

    @Test
    fun `gregorian to jalali conversion matches known reference date`() {
        val (jy, jm, jd) = PersianFormatters.gregorianToJalali(2026, 3, 21)
        assertEquals(Triple(1405, 1, 1), Triple(jy, jm, jd))

        val dayLabel = PersianFormatters.formatJalaliDay("2026-03-21")
        assertEquals("۱۴۰۵/۰۱/۰۱", dayLabel)
    }

    @Test
    fun `sensitive value masking hides full PAN, SHEBA, personal mobile sender, and secret`() {
        val card = PersianFormatters.maskCardNumber("6104337912348192")
        assertEquals("6104-33**-****-8192", card)
        assertFalse(card.contains("7912"))

        val sheba = PersianFormatters.maskSheba("ir120120000000009911223344")
        assertTrue(sheba.startsWith("IR1201"))
        assertTrue(sheba.endsWith("3344"))
        assertFalse(sheba.contains("991122"))

        val mobileSender = PersianFormatters.maskSender("09123456789")
        assertTrue(mobileSender.contains("***"))
        assertEquals("MELLAT", PersianFormatters.maskSender("MELLAT"))

        val logClean = PersianFormatters.redactSecretsForLog(
            "Auth failed Bearer eyJhbGci.123.xyz rwh_secret123 device_secret=abcdef",
        )
        assertFalse(logClean.contains("eyJhbGci"))
        assertFalse(logClean.contains("rwh_secret123"))
        assertFalse(logClean.contains("abcdef"))
    }

    @Test
    fun `role permissions distinguish owner, admin, support, and merchant`() {
        assertTrue(AppRole.OWNER.isOwner)
        assertTrue(AppRole.OWNER.canOperateAdmin)
        assertFalse(AppRole.ADMIN.isOwner)
        assertTrue(AppRole.ADMIN.canOperateAdmin)
        assertFalse(AppRole.SUPPORT.canOperateAdmin)
        assertFalse(AppRole.MERCHANT.canOperateAdmin)
    }

    @Test
    fun `message status mapper flags duplicates and maps backend statuses accurately`() {
        assertEquals(
            MessageProcessingStatus.DUPLICATE,
            MessageProcessingStatus.fromBackend("matched", null, isDuplicate = true),
        )
        assertEquals(
            MessageProcessingStatus.MATCHED,
            MessageProcessingStatus.fromBackend("matched", null, isDuplicate = false),
        )
        assertEquals(
            MessageProcessingStatus.NEEDS_REVIEW,
            MessageProcessingStatus.fromBackend("unmatched", "AMOUNT_MISMATCH", isDuplicate = false),
        )
        assertEquals(
            MessageProcessingStatus.FAILED,
            MessageProcessingStatus.fromBackend("unmatched", "WEBHOOK_FAILED", isDuplicate = false),
        )
    }

    @Test
    fun `preview owner messages filter duplicates and review queues cleanly`() = runBlocking {
        val repo = PreviewOwnerOperationsRepository()
        val all = (repo.listMessages(MessageFilterQuery()) as ir.tazhadpay.core.data.RepoResult.Success).value
        assertEquals(PreviewFixtures.messages.size, all.size)

        val dupes = (repo.listMessages(MessageFilterQuery(onlyDuplicates = true)) as ir.tazhadpay.core.data.RepoResult.Success).value
        assertTrue(dupes.isNotEmpty())
        assertTrue(dupes.all { it.isDuplicate && it.status == MessageProcessingStatus.DUPLICATE })
    }

    @Test
    fun `design system meets accessibility touch target and WCAG AA contrast ratios`() {
        assertTrue(TazhadSpacing.touchTargetMin >= 48.dp)
        assertEquals(16.dp, TazhadSpacing.cardRadius)
        assertEquals(12.dp, TazhadSpacing.inputRadius)
        assertEquals(14.dp, TazhadSpacing.buttonRadius)
        assertEquals(52.dp, TazhadSpacing.inputHeight)
        assertEquals(48.dp, TazhadSpacing.buttonHeight)
        assertEquals(64.dp, TazhadSpacing.appBarHeight)
        assertEquals(16.dp, TazhadSpacing.screenHorizontal)

        fun contrastRatio(fg: Color, bg: Color): Double {
            val l1 = fg.luminance().toDouble()
            val l2 = bg.luminance().toDouble()
            val lighter = maxOf(l1, l2) + 0.05
            val darker = minOf(l1, l2) + 0.05
            return lighter / darker
        }

        // MainText on BackgroundLight (>= 4.5:1 AA)
        assertTrue(contrastRatio(TazhadPalette.MainText, TazhadPalette.BackgroundLight) >= 4.5)
        // SecondaryText on SurfaceLight (>= 4.5:1 AA)
        assertTrue(contrastRatio(TazhadPalette.SecondaryText, TazhadPalette.SurfaceLight) >= 4.5)
        // White text on PrimaryBlue (>= 4.5:1 AA)
        assertTrue(contrastRatio(Color.White, TazhadPalette.PrimaryBlue) >= 4.5)
        // DarkText, DarkTextSecondary, DarkMutedText on DarkSurface (>= 4.5:1 AA)
        assertTrue(contrastRatio(TazhadPalette.DarkText, TazhadPalette.DarkBackground) >= 4.5)
        assertTrue(contrastRatio(TazhadPalette.DarkText, TazhadPalette.DarkSurface) >= 4.5)
        assertTrue(contrastRatio(TazhadPalette.DarkTextSecondary, TazhadPalette.DarkSurface) >= 4.5)
        assertTrue(contrastRatio(TazhadPalette.DarkMutedText, TazhadPalette.DarkSurface) >= 4.5)
        assertEquals(Color(0xFF0755D6), TazhadPalette.BrandBluePressed)
        assertEquals(13.sp, TazhadTextTokens.fieldLabel.fontSize)
        assertEquals(14.sp, TazhadTextTokens.fieldText.fontSize)
    }

    @Test
    fun `preview repository supports store edit, wallet add toggle, webhook config, and settlement review`() = runBlocking {
        val repo = PreviewOwnerOperationsRepository()
        val editRes = repo.updateStore("m-ava", "فروشگاه ویرایش‌شده", "https://new.ava.example/wh", true)
        assertTrue(editRes is ir.tazhadpay.core.data.RepoResult.Success)
        val detail = (repo.getStoreDetail("m-ava") as ir.tazhadpay.core.data.RepoResult.Success).value
        assertEquals("فروشگاه ویرایش‌شده", detail.summary.name)

        val addWallet = repo.addWallet("TRX", "شبکه ترون", "TRC20", "TX9kNewWalletAddress1234567", "فروشگاه ویرایش‌شده", 19, "تست")
        assertTrue(addWallet is ir.tazhadpay.core.data.RepoResult.Success)
        val walletsAfterAdd = (repo.listWallets() as ir.tazhadpay.core.data.RepoResult.Success).value
        assertEquals(PreviewFixtures.walletsOverview.networks.size + 1, walletsAfterAdd.networks.size)

        val whRes = repo.configureWebhook("m-pars", "https://pars.example/wh-v2", true)
        assertTrue(whRes is ir.tazhadpay.core.data.RepoResult.Success)
        assertNotNull((whRes as ir.tazhadpay.core.data.RepoResult.Success).value)

        val settlementRes = repo.approveSettlementReview("m-ava")
        assertTrue(settlementRes is ir.tazhadpay.core.data.RepoResult.Success)
    }
}
