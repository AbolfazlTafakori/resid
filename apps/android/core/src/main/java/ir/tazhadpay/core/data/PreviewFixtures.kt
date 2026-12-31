package ir.tazhadpay.core.data

import ir.tazhadpay.core.domain.AccountingOverviewModel
import ir.tazhadpay.core.domain.AlertModel
import ir.tazhadpay.core.domain.ApiIntegrationStatusModel
import ir.tazhadpay.core.domain.AppRole
import ir.tazhadpay.core.domain.AuditRecordModel
import ir.tazhadpay.core.domain.AuthUserModel
import ir.tazhadpay.core.domain.BankAccountItem
import ir.tazhadpay.core.domain.BankMessageItem
import ir.tazhadpay.core.domain.BankSalesBreakdown
import ir.tazhadpay.core.domain.DeviceItemModel
import ir.tazhadpay.core.domain.MerchantApiKeyModel
import ir.tazhadpay.core.domain.MerchantMembershipModel
import ir.tazhadpay.core.domain.MerchantPortalDashboardModel
import ir.tazhadpay.core.domain.MerchantUserModel
import ir.tazhadpay.core.domain.MessageFilterQuery
import ir.tazhadpay.core.domain.MessageProcessingStatus
import ir.tazhadpay.core.domain.OperationalHealthSummary
import ir.tazhadpay.core.domain.OrderSummaryItem
import ir.tazhadpay.core.domain.OwnerOverviewModel
import ir.tazhadpay.core.domain.PaymentLinkSummaryItem
import ir.tazhadpay.core.domain.PaymentMethodBreakdown
import ir.tazhadpay.core.domain.SettlementRowModel
import ir.tazhadpay.core.domain.StoreDetailBundle
import ir.tazhadpay.core.domain.StoreSummaryItem
import ir.tazhadpay.core.domain.WalletNetworkItem
import ir.tazhadpay.core.domain.WalletsOverviewModel
import ir.tazhadpay.core.domain.WebhookDeliveryModel
import ir.tazhadpay.core.domain.WebhookEndpointModel
import ir.tazhadpay.core.format.PersianFormatters
import ir.tazhadpay.core.ui.AuditTimelineStep
import ir.tazhadpay.core.ui.ChartPoint
import ir.tazhadpay.core.ui.PeriodPreset
import ir.tazhadpay.core.ui.TazhadTone
import java.time.Instant
import java.time.temporal.ChronoUnit

object PreviewFixtures {
    private val now = Instant.now()
    private fun agoMin(min: Long): String = now.minus(min, ChronoUnit.MINUTES).toString()

    val ownerUser = AuthUserModel(
        id = "usr-owner-1",
        email = "owner@tazhadpay.ir",
        role = AppRole.OWNER,
        totpEnabled = true,
        mustChangePassword = false,
        totpRequired = true,
        requiresSecuritySetup = false,
        memberships = listOf(
            MerchantMembershipModel("m-ava", "فروشگاه نمونه آوا", AppRole.OWNER),
            MerchantMembershipModel("m-pars", "دیجیتال استور پارس", AppRole.OWNER),
        ),
        tenancyMode = "multi",
    )

    val stores = listOf(
        StoreSummaryItem(
            id = "m-ava",
            name = "فروشگاه نمونه آوا",
            slug = "ava-store",
            ownerEmail = "ava@tazhadpay.ir",
            status = "active",
            salesTodayRial = 64_200_000L,
            salesPeriodRial = 482_500_000L,
            successfulPaymentsCount = 312,
            averagePaymentRial = 1_546_474L,
            pendingOrderCount = 3,
            unmatchedCount = 1,
            cardsCount = 1,
            devicesCount = 2,
            activeDevicesCount = 2,
            lastActivityIso = agoMin(4),
            webhookUrl = "https://api.ava-store.example/webhooks/tazhadpay",
            webhookHealthy = true,
            failedWebhooks24h = 0,
            settlementBalanceRial = 475_262_500L,
            planNameFa = "حرفه‌ای",
            feePercent = "1.5",
        ),
        StoreSummaryItem(
            id = "m-pars",
            name = "دیجیتال استور پارس",
            slug = "pars-digital",
            ownerEmail = "pars@tazhadpay.ir",
            status = "active",
            salesTodayRial = 21_400_000L,
            salesPeriodRial = 185_000_000L,
            successfulPaymentsCount = 109,
            averagePaymentRial = 1_697_247L,
            pendingOrderCount = 2,
            unmatchedCount = 2,
            cardsCount = 1,
            devicesCount = 1,
            activeDevicesCount = 0,
            lastActivityIso = agoMin(35),
            webhookUrl = "https://pars-digital.example/cb/tazhadpay",
            webhookHealthy = false,
            failedWebhooks24h = 2,
            settlementBalanceRial = 181_300_000L,
            planNameFa = "پایه",
            feePercent = "2.0",
        ),
        StoreSummaryItem(
            id = "m-nok",
            name = "کتاب‌سرای نُک",
            slug = "nok-books",
            ownerEmail = "books@tazhadpay.ir",
            status = "suspended",
            salesTodayRial = 0L,
            salesPeriodRial = 42_000_000L,
            successfulPaymentsCount = 28,
            averagePaymentRial = 1_500_000L,
            pendingOrderCount = 0,
            unmatchedCount = 0,
            cardsCount = 0,
            devicesCount = 0,
            activeDevicesCount = 0,
            lastActivityIso = agoMin(1800),
            webhookUrl = null,
            webhookHealthy = false,
            failedWebhooks24h = 0,
            settlementBalanceRial = 41_160_000L,
            planNameFa = "پایه",
            feePercent = "2.0",
        ),
    )

    val cards = listOf(
        BankAccountItem(
            id = "card-1",
            owningMerchantId = "m-ava",
            owningMerchantName = "فروشگاه نمونه آوا",
            bankCode = "mellat",
            bankNameFa = "بانک ملت",
            maskedCard = "6104-33**-****-8192",
            accountNumber = "9854948015",
            maskedSheba = "IR44••••••••••••8192",
            fullSheba = "IR440120020000009854948015",
            ownerName = "شرکت آوا پردازش نمونه",
            active = true,
            sharedWithStores = listOf("m-pars" to "دیجیتال استور پارس"),
            associatedDevicesCount = 2,
            latestMessageSummary = "واریز ۶٬۴۲۰٬۰۰۰ تومان · ۴ دقیقه پیش",
            lastActivityIso = agoMin(4),
        ),
        BankAccountItem(
            id = "card-2",
            owningMerchantId = "m-pars",
            owningMerchantName = "دیجیتال استور پارس",
            bankCode = "melli",
            bankNameFa = "بانک ملی ایران",
            maskedCard = "6037-99**-****-1234",
            accountNumber = "03105589001",
            maskedSheba = "IR19••••••••••••1234",
            fullSheba = "IR190170000000031055890012",
            ownerName = "رضا محمدی (نمونه)",
            active = true,
            sharedWithStores = emptyList(),
            associatedDevicesCount = 1,
            latestMessageSummary = "در انتظار تایید مغایرت · ۱۱ دقیقه پیش",
            lastActivityIso = agoMin(11),
        ),
    )

    val devices = listOf(
        DeviceItemModel(
            id = "dev-1",
            deviceUuid = "android-uuid-ava-1",
            merchantId = "m-ava",
            storeName = "فروشگاه نمونه آوا",
            label = "گوشی صندوق مرکزی آوا",
            status = "active",
            healthStatus = "online",
            lastHeartbeatIso = agoMin(1),
            battery = 88,
            network = "Wi-Fi",
            simLabel = "همراه اول (SIM 1)",
            androidVersion = "14",
            appVersion = "1.2.4",
            notifAccess = true,
            backgroundUnrestricted = true,
            pendingQueueCount = 0,
            lastSuccessfulSyncIso = agoMin(4),
            lastFailedSyncMessage = null,
            maskedCard = "6104-33**-****-8192",
            bankCode = "mellat",
            relayRoleLabel = "رله پیامک و اعلان",
            processedMessagesCount = 1284,
        ),
        DeviceItemModel(
            id = "dev-2",
            deviceUuid = "android-uuid-pars-2",
            merchantId = "m-pars",
            storeName = "دیجیتال استور پارس",
            label = "گوشی رله شعبه پارس",
            status = "active",
            healthStatus = "stale",
            lastHeartbeatIso = agoMin(9),
            battery = 15,
            network = "4G LTE",
            simLabel = "ایرانسل",
            androidVersion = "13",
            appVersion = "1.2.1",
            notifAccess = false,
            backgroundUnrestricted = false,
            pendingQueueCount = 3,
            lastSuccessfulSyncIso = agoMin(45),
            lastFailedSyncMessage = "محدودیت بهینه‌سازی باتری مانع اجرای پس‌زمینه شد",
            maskedCard = "6037-99**-****-1234",
            bankCode = "melli",
            relayRoleLabel = "رله پیامک بانکی",
            processedMessagesCount = 419,
        ),
    )

    val messages = listOf(
        BankMessageItem(
            id = "msg-101",
            dedupeHash = "9f82a10c44e9b218",
            merchantId = "m-ava",
            storeCandidateName = "فروشگاه نمونه آوا",
            source = "sms",
            deviceId = "dev-1",
            sourceDeviceName = "گوشی صندوق مرکزی آوا",
            bankCode = "mellat",
            bankNameFa = "بانک ملت",
            maskedSender = "+982000400",
            maskedCardOrAccount = "6104-33**-****-8192",
            amountRial = 12_500_182L,
            bankTsIso = agoMin(4),
            receivedAtIso = agoMin(4),
            status = MessageProcessingStatus.MATCHED,
            processingConfidenceText = "الگوی قطعی بانک ملت (۹۸٪ شبیه‌سازی)",
            isDuplicate = false,
            duplicateStatusText = null,
            matchedOrderId = "ord-4092",
            matchedOrderRef = "INV-4092",
            failureReason = null,
            transactionKind = "card_transfer",
            previewSnippet = "بانک ملت: واریز مبلغ ۱۲٬۵۰۰٬۱۸۲ ریال به کارت *۸۱۹۲",
            timeline = listOf(
                AuditTimelineStep("دریافت روی دستگاه", "دریافت از سیم‌کارت ۱ (گوشی صندوق آوا)", PersianFormatters.formatJalaliDateTime(agoMin(4)), TazhadTone.Primary),
                AuditTimelineStep("ارسال به سرور", "احراز امضای HMAC دستگاه انجام شد", PersianFormatters.formatJalaliDateTime(agoMin(4)), TazhadTone.Primary),
                AuditTimelineStep("پارس پیام", "استخراج مبلغ ۱۲٬۵۰۰٬۱۸۲ ریال و کارت *۸۱۹۲", PersianFormatters.formatJalaliDateTime(agoMin(4)), TazhadTone.Success),
                AuditTimelineStep("نتیجه یکتاسازی", "رویداد جدید (عدم تکرار)", PersianFormatters.formatJalaliDateTime(agoMin(4)), TazhadTone.Success),
                AuditTimelineStep("تطبیق با سفارش", "سفارش INV-4092 پرداخت‌شده شد", PersianFormatters.formatJalaliDateTime(agoMin(4)), TazhadTone.Success),
                AuditTimelineStep("ارسال وب‌هوک", "پاسخ HTTP 200 از api.ava-store.example", PersianFormatters.formatJalaliDateTime(agoMin(3)), TazhadTone.Success),
            ),
        ),
        BankMessageItem(
            id = "msg-102",
            dedupeHash = "3b71c009128d771a",
            merchantId = "m-pars",
            storeCandidateName = "دیجیتال استور پارس",
            source = "notification",
            deviceId = "dev-2",
            sourceDeviceName = "گوشی رله شعبه پارس",
            bankCode = "melli",
            bankNameFa = "بانک ملی ایران",
            maskedSender = "BankMelli",
            maskedCardOrAccount = "6037-99**-****-1234",
            amountRial = 5_000_000L,
            bankTsIso = agoMin(11),
            receivedAtIso = agoMin(11),
            status = MessageProcessingStatus.NEEDS_REVIEW,
            processingConfidenceText = "مبلغ رند بدون کد یکتا",
            isDuplicate = false,
            duplicateStatusText = null,
            matchedOrderId = null,
            matchedOrderRef = null,
            failureReason = "ROUNDED_AMOUNT",
            transactionKind = "card_transfer",
            previewSnippet = "بانک ملی: واریز ۵٬۰۰۰٬۰۰۰ ریال به کارت *۱۲۳۴",
            timeline = listOf(
                AuditTimelineStep("دریافت روی دستگاه", "اعلان اپ بانکی دریافت شد", PersianFormatters.formatJalaliDateTime(agoMin(11)), TazhadTone.Primary),
                AuditTimelineStep("ارسال به سرور", "صف‌شده با تاخیر شبکه 4G", PersianFormatters.formatJalaliDateTime(agoMin(10)), TazhadTone.Primary),
                AuditTimelineStep("پارس پیام", "مبلغ بدون کد یکتای سفارش واریز شده است", PersianFormatters.formatJalaliDateTime(agoMin(10)), TazhadTone.Warning),
                AuditTimelineStep("نتیجه یکتاسازی", "عدم تکرار · در انتظار تصمیم اپراتور", PersianFormatters.formatJalaliDateTime(agoMin(10)), TazhadTone.Warning, completed = false),
            ),
        ),
        BankMessageItem(
            id = "msg-103",
            dedupeHash = "9f82a10c44e9b218",
            merchantId = "m-ava",
            storeCandidateName = "فروشگاه نمونه آوا",
            source = "notification",
            deviceId = "dev-1",
            sourceDeviceName = "گوشی صندوق مرکزی آوا",
            bankCode = "mellat",
            bankNameFa = "بانک ملت",
            maskedSender = "به‌پرداخت",
            maskedCardOrAccount = "6104-33**-****-8192",
            amountRial = 12_500_182L,
            bankTsIso = agoMin(4),
            receivedAtIso = agoMin(4),
            status = MessageProcessingStatus.DUPLICATE,
            processingConfidenceText = "هش یکتا مسدودشده",
            isDuplicate = true,
            duplicateStatusText = "تکراری (جلوگیری از ثبت دوم)",
            matchedOrderId = "ord-4092",
            matchedOrderRef = "INV-4092",
            failureReason = null,
            transactionKind = "card_transfer",
            previewSnippet = "اعلان هم‌زمان پیامک تاییدشده INV-4092؛ پرداخت دوم ساخته نشد.",
        ),
    )

    val orders = listOf(
        OrderSummaryItem("ord-4092", "m-ava", "فروشگاه نمونه آوا", "INV-4092", 12_500_000L, 12_500_182L, 182, "paid", "کارت‌به‌کارت", "6104-33**-****-8192", "mellat", agoMin(18), agoMin(4), agoMin(0)),
        OrderSummaryItem("ord-4095", "m-pars", "دیجیتال استور پارس", "INV-4095", 5_000_000L, 5_000_140L, 140, "pending", "کارت‌به‌کارت", "6037-99**-****-1234", "melli", agoMin(13), null, agoMin(-12)),
        OrderSummaryItem("ord-4096", "m-ava", "فروشگاه نمونه آوا", "INV-4096", 24_000_000L, 24_000_340L, 340, "paid_review", "کارت‌به‌کارت", "6104-33**-****-8192", "mellat", agoMin(28), agoMin(20), agoMin(-5)),
    )

    val alerts = listOf(
        AlertModel(
            id = "al-1",
            merchantId = "m-pars",
            storeName = "دیجیتال استور پارس",
            rule = "DEVICE_OFFLINE",
            severity = "critical",
            entityId = "dev-2",
            title = "دستگاه رله شعبه پارس نیازمند توجه است",
            message = "باتری دستگاه ۱۵٪ است و دسترسی اعلان بانکی غیرفعال شده است؛ ۳ پیام در صف ارسال مانده‌اند.",
            acknowledged = false,
            readAtIso = null,
            createdAtIso = agoMin(9),
            auditNote = null,
        ),
        AlertModel(
            id = "al-2",
            merchantId = "m-pars",
            storeName = "دیجیتال استور پارس",
            rule = "WEBHOOK_DELIVERY_FAILURE",
            severity = "warning",
            entityId = "wh-2",
            title = "خطای ارسال وب‌هوک فروشگاه پارس",
            message = "۲ تلاش اخیر ارسال رویداد payment_link.paid با خطای HTTP 502 مواجه شد.",
            acknowledged = false,
            readAtIso = null,
            createdAtIso = agoMin(19),
            auditNote = null,
        ),
        AlertModel(
            id = "al-3",
            merchantId = "m-ava",
            storeName = "فروشگاه نمونه آوا",
            rule = "UNMATCHED_THRESHOLD",
            severity = "info",
            entityId = "msg-102",
            title = "واریز نیازمند بررسی مبلغ",
            message = "یک واریز ۵۰۰٬۰۰۰ تومانی بدون کد یکتا در صف بررسی اپراتور قرار دارد.",
            acknowledged = false,
            readAtIso = null,
            createdAtIso = agoMin(28),
            auditNote = null,
        ),
    )

    val walletsOverview = WalletsOverviewModel(
        totalEstimatedRial = 1_480_000_000L,
        activeNetworksCount = 3,
        networks = listOf(
            WalletNetworkItem(
                id = "wal-1",
                assetSymbol = "USDT",
                networkName = "شبکه ترون (TRC-20)",
                networkCode = "TRC20",
                maskedAddress = "TX9k••••••••••••7mQp",
                balanceLabel = "1,420.50 USDT",
                estimatedValueRial = 1_120_000_000L,
                confirmationsRequired = 19,
                assignedStoreName = "فروشگاه نمونه آوا",
                active = true,
                fullAddress = "TX9kR8vQpL1mN92aB6tYu4zWmKp9X7mQp",
                verificationStateFa = "تأییدشده",
                notes = "آدرس اصلی دریافت تتر فروشگاه آوا",
            ),
            WalletNetworkItem(
                id = "wal-2",
                assetSymbol = "TON",
                networkName = "شبکه تون (TON)",
                networkCode = "TON",
                maskedAddress = "UQBk••••••••••••3eRw",
                balanceLabel = "62.40 TON",
                estimatedValueRial = 260_000_000L,
                confirmationsRequired = 1,
                assignedStoreName = "دیجیتال استور پارس",
                active = true,
                fullAddress = "UQBk3eRwV7mNpZ2x8q9kLmN5pW4y3eRw",
                verificationStateFa = "تأییدشده",
                notes = "اتصال خودکار ربات تلگرام پارس",
            ),
            WalletNetworkItem(
                id = "wal-3",
                assetSymbol = "USDT",
                networkName = "اسمارت چین (BEP-20)",
                networkCode = "BEP20",
                maskedAddress = "0x94C••••••••••••8a12",
                balanceLabel = "125.00 USDT",
                estimatedValueRial = 100_000_000L,
                confirmationsRequired = 15,
                assignedStoreName = "عمومی پلتفرم",
                active = false,
                fullAddress = "0x94C7e8a1b2c3d4e5f6a7b8c9d0e1f2348a12",
                verificationStateFa = "در انتظار بررسی",
                notes = "غیرفعال تا پایان تست انطباق شبکه",
            ),
        ),
        serverGapNote = "مدیریت واریز و شبکه‌های کیف پول رمزارزی در کنسول موبایل با داده‌های نمونه طراحی نمایش داده می‌شود تا اندپوینت اختصاصی کیف پول در بک‌اند فعال گردد.",
    )

    val audits = listOf(
        AuditRecordModel("aud-1", "usr-owner-1", "m-ava", "order.confirm_review", "order", "ord-4096", "تایید سقف مبلغ سفارش INV-4096", "185.120.0.14", agoMin(21)),
        AuditRecordModel("aud-2", "usr-owner-1", "m-ava", "card.update_shares", "card", "card-1", "افزودن فروشگاه پارس به اشتراک کارت *۸۱۹۲", "185.120.0.14", agoMin(90)),
    )

    val webhookEndpoints = listOf(
        WebhookEndpointModel("wh-1", "m-ava", "https://api.ava-store.example/webhooks/tazhadpay", listOf("payment_link.paid", "payment_link.expired"), "سرویس سفارش اصلی آوا", true, agoMin(10000)),
        WebhookEndpointModel("wh-2", "m-pars", "https://pars-digital.example/cb/tazhadpay", listOf("payment_link.paid"), "ربات تلگرام پارس", true, agoMin(8000)),
    )

    val webhookDeliveries = listOf(
        WebhookDeliveryModel("del-1", "m-ava", "payment_link.paid", "https://api.ava-store.example/webhooks/tazhadpay", "sent", 1, 200, null, agoMin(3), agoMin(3)),
        WebhookDeliveryModel("del-2", "m-pars", "payment_link.paid", "https://pars-digital.example/cb/tazhadpay", "failed", 3, 502, "Bad Gateway", agoMin(19), null),
    )
}

class PreviewOwnerOperationsRepository : OwnerOperationsRepository {
    private val mutableStores = PreviewFixtures.stores.toMutableList()
    private val mutableCards = PreviewFixtures.cards.toMutableList()
    private val mutableAlerts = PreviewFixtures.alerts.toMutableList()
    private val mutableDevices = PreviewFixtures.devices.toMutableList()
    private val mutableMessages = PreviewFixtures.messages.toMutableList()
    private val mutableOrders = PreviewFixtures.orders.toMutableList()
    private val mutableWallets = PreviewFixtures.walletsOverview.networks.toMutableList()
    private val mutableWebhooks = PreviewFixtures.webhookEndpoints.toMutableList()

    override suspend fun getOverview(preset: PeriodPreset, fromIso: String?, toIso: String?) = RepoResult.Success(
        OwnerOverviewModel(
            periodPreset = preset,
            totalSalesTodayRial = 85_600_000L,
            successfulPaymentsToday = 42,
            totalSalesPeriodRial = 709_500_000L,
            activeStoresCount = mutableStores.count { it.status == "active" },
            activeBankAccountsCount = mutableCards.count { it.active },
            pendingOrdersCount = mutableOrders.count { it.status == "pending" },
            unmatchedMessagesCount = mutableMessages.count { it.status == MessageProcessingStatus.NEEDS_REVIEW },
            failedWebhooksCount = 2,
            unstableDevicesCount = mutableDevices.count { it.healthStatus != "online" },
            availableSettlementRial = 697_722_500L,
            criticalAlertsCount = mutableAlerts.count { !it.acknowledged },
            salesTrend = listOf(
                ChartPoint("۱۰/۰۱", 72_000_000L),
                ChartPoint("۱۰/۰۳", 94_500_000L),
                ChartPoint("۱۰/۰۵", 81_000_000L),
                ChartPoint("۱۰/۰۷", 112_000_000L),
                ChartPoint("۱۰/۰۹", 85_600_000L),
            ),
            topStores = mutableStores.toList(),
            health = OperationalHealthSummary(
                onlineDevices = mutableDevices.count { it.healthStatus == "online" },
                offlineDevices = mutableDevices.count { it.healthStatus == "offline" || it.status == "disabled" },
                delayedSyncDevices = mutableDevices.count { it.healthStatus == "stale" },
                failedWebhooks = 2,
                messagesWaitingReview = mutableMessages.count { it.status == MessageProcessingStatus.NEEDS_REVIEW },
            ),
            recentTransactions = mutableOrders.toList(),
        ),
    )

    override suspend fun listMessages(filter: MessageFilterQuery) = RepoResult.Success(
        mutableMessages.filter { item ->
            val q = filter.search.trim()
            (q.isEmpty() || item.bankNameFa.contains(q) || item.maskedCardOrAccount.contains(q) || item.storeCandidateName.contains(q)) &&
                (filter.storeId == null || item.merchantId == filter.storeId) &&
                (filter.status == null || item.status == filter.status) &&
                (!filter.onlyUnmatched || item.status == MessageProcessingStatus.NEEDS_REVIEW) &&
                (!filter.onlyDuplicates || item.isDuplicate) &&
                (!filter.onlyFailed || item.status == MessageProcessingStatus.FAILED || item.status == MessageProcessingStatus.INVALID)
        },
    )

    override suspend fun getRawMessage(id: String) = RepoResult.Success(
        PreviewFixtures.messages.firstOrNull { it.id == id } ?: PreviewFixtures.messages.first(),
    )

    override suspend fun replayMessage(id: String) = RepoResult.Success(Unit)

    override suspend fun confirmMessageToOrder(inboundId: String, orderId: String): RepoResult<Unit> {
        val idx = mutableMessages.indexOfFirst { it.id == inboundId }
        if (idx >= 0) {
            val old = mutableMessages[idx]
            mutableMessages[idx] = old.copy(
                status = MessageProcessingStatus.MATCHED,
                matchedOrderId = orderId,
                matchedOrderRef = orderId,
            )
        }
        return RepoResult.Success(Unit)
    }

    override suspend fun ignoreMessage(inboundId: String, reason: String?): RepoResult<Unit> {
        val idx = mutableMessages.indexOfFirst { it.id == inboundId }
        if (idx >= 0) {
            mutableMessages[idx] = mutableMessages[idx].copy(status = MessageProcessingStatus.IGNORED)
        }
        return RepoResult.Success(Unit)
    }

    override suspend fun listStores(search: String?) = RepoResult.Success(
        mutableStores.filter {
            val q = search?.trim().orEmpty()
            q.isEmpty() || it.name.contains(q, true) || it.slug.contains(q, true) || it.id.contains(q, true)
        },
    )

    override suspend fun createStore(name: String, slug: String, webhookUrl: String?): RepoResult<StoreSummaryItem> {
        val created = PreviewFixtures.stores.first().copy(
            id = "m-${mutableStores.size + 10}",
            name = name,
            slug = slug,
            ownerEmail = "ops@$slug.ir",
            salesTodayRial = 0L,
            salesPeriodRial = 0L,
            successfulPaymentsCount = 0,
            averagePaymentRial = 0L,
            pendingOrderCount = 0,
            unmatchedCount = 0,
            cardsCount = 0,
            devicesCount = 0,
            activeDevicesCount = 0,
            webhookUrl = webhookUrl,
            webhookHealthy = webhookUrl != null,
            failedWebhooks24h = 0,
            settlementBalanceRial = 0L,
        )
        mutableStores.add(0, created)
        return RepoResult.Success(created)
    }

    override suspend fun updateStore(merchantId: String, name: String, webhookUrl: String?, active: Boolean): RepoResult<Unit> {
        val idx = mutableStores.indexOfFirst { it.id == merchantId }
        if (idx >= 0) {
            val cleanHook = webhookUrl?.trim()?.takeIf { it.isNotBlank() }
            mutableStores[idx] = mutableStores[idx].copy(
                name = name.trim(),
                status = if (active) "active" else "suspended",
                webhookUrl = cleanHook,
                webhookHealthy = cleanHook != null,
            )
        }
        return RepoResult.Success(Unit)
    }

    override suspend fun setStoreStatus(merchantId: String, active: Boolean): RepoResult<Unit> {
        val idx = mutableStores.indexOfFirst { it.id == merchantId }
        if (idx >= 0) {
            mutableStores[idx] = mutableStores[idx].copy(status = if (active) "active" else "suspended")
        }
        return RepoResult.Success(Unit)
    }

    override suspend fun softDeleteStore(merchantId: String): RepoResult<Unit> {
        mutableStores.removeAll { it.id == merchantId }
        return RepoResult.Success(Unit)
    }

    override suspend fun configureWebhook(merchantId: String, webhookUrl: String, rotateSecret: Boolean): RepoResult<String?> {
        val cleanUrl = webhookUrl.trim()
        val sIdx = mutableStores.indexOfFirst { it.id == merchantId }
        if (sIdx >= 0) {
            mutableStores[sIdx] = mutableStores[sIdx].copy(
                webhookUrl = cleanUrl.ifBlank { null },
                webhookHealthy = cleanUrl.isNotBlank(),
            )
        }
        val wIdx = mutableWebhooks.indexOfFirst { it.merchantId == merchantId }
        if (wIdx >= 0) {
            mutableWebhooks[wIdx] = mutableWebhooks[wIdx].copy(url = cleanUrl, active = cleanUrl.isNotBlank())
        } else if (cleanUrl.isNotBlank()) {
            mutableWebhooks.add(
                WebhookEndpointModel(
                    id = "wh-${mutableWebhooks.size + 10}",
                    merchantId = merchantId,
                    url = cleanUrl,
                    events = listOf("payment_link.paid", "payment_link.expired"),
                    description = "وب‌هوک تنظیم‌شده از پنل مالک",
                    active = true,
                    createdAtIso = Instant.now().toString(),
                ),
            )
        }
        return RepoResult.Success(if (rotateSecret) "rwh_preview_rotated_${merchantId}_72cd" else null)
    }

    override suspend fun rotateWebhookSecret(merchantId: String) = RepoResult.Success("rwh_preview_91ab72cd84ef1100")

    override suspend fun getStoreDetail(merchantId: String): RepoResult<StoreDetailBundle> {
        val store = mutableStores.firstOrNull { it.id == merchantId } ?: mutableStores.first()
        val storePendingOrders = mutableOrders.filter { it.merchantId == store.id && it.status == "paid_review" }
        return RepoResult.Success(
            StoreDetailBundle(
                summary = store,
                orders = mutableOrders.filter { it.merchantId == store.id },
                cards = mutableCards.filter { it.owningMerchantId == store.id || it.sharedWithStores.any { s -> s.first == store.id } },
                devices = mutableDevices.filter { it.merchantId == store.id },
                messages = mutableMessages.filter { it.merchantId == store.id },
                paymentLinks = listOf(
                    PaymentLinkSummaryItem("pl-1", "K9vP2mNx", "ord-4092", store.name, "INV-4092", 12_500_182L, "paid", "https://pay.tazhadpay.example/p/K9vP2mNx", store.lastActivityIso.orEmpty(), null),
                ),
                webhookEndpoints = mutableWebhooks.filter { it.merchantId == store.id },
                webhookDeliveries = PreviewFixtures.webhookDeliveries.filter { it.merchantId == store.id },
                settlementRow = SettlementRowModel(
                    merchantId = store.id,
                    storeName = store.name,
                    planNameFa = store.planNameFa,
                    feePercent = store.feePercent,
                    paidCount = store.successfulPaymentsCount,
                    grossRial = store.salesPeriodRial,
                    feeRial = store.salesPeriodRial - store.settlementBalanceRial,
                    netRial = store.settlementBalanceRial,
                    pendingReviewCount = storePendingOrders.size,
                    pendingReviewRial = storePendingOrders.sumOf { it.totalAmountRial },
                ),
                users = listOf(
                    MerchantUserModel("usr-1", "ops@${store.slug}.ir", AppRole.OWNER, "active", true, store.lastActivityIso.orEmpty()),
                    MerchantUserModel("usr-2", "support@${store.slug}.ir", AppRole.SUPPORT, "active", false, store.lastActivityIso.orEmpty()),
                ),
                auditLogs = PreviewFixtures.audits,
            ),
        )
    }

    override suspend fun listBankAccounts() = RepoResult.Success(mutableCards.toList())

    override suspend fun createBankAccount(merchantId: String, bankCode: String, cardNumber: String, sheba: String, accountNumber: String?, ownerName: String): RepoResult<BankAccountItem> {
        val storeName = mutableStores.firstOrNull { it.id == merchantId }?.name ?: "فروشگاه"
        val item = BankAccountItem(
            id = "card-${mutableCards.size + 10}",
            owningMerchantId = merchantId,
            owningMerchantName = storeName,
            bankCode = bankCode,
            bankNameFa = PersianFormatters.formatBankName(bankCode),
            maskedCard = PersianFormatters.maskCardNumber(cardNumber),
            accountNumber = accountNumber,
            maskedSheba = PersianFormatters.maskSheba(sheba),
            fullSheba = sheba,
            ownerName = ownerName,
            active = true,
            sharedWithStores = emptyList(),
            associatedDevicesCount = 0,
            latestMessageSummary = "جدید · بدون تراکنش",
            lastActivityIso = null,
        )
        mutableCards.add(0, item)
        return RepoResult.Success(item)
    }

    override suspend fun updateBankAccount(
        merchantId: String,
        cardId: String,
        ownerName: String?,
        sheba: String?,
        accountNumber: String?,
        active: Boolean?,
    ): RepoResult<BankAccountItem> {
        val idx = mutableCards.indexOfFirst { it.id == cardId }
        val current = mutableCards.getOrNull(idx) ?: return RepoResult.Error("کارت مورد نظر یافت نشد")
        val updated = current.copy(
            ownerName = ownerName ?: current.ownerName,
            fullSheba = sheba ?: current.fullSheba,
            maskedSheba = sheba?.let { PersianFormatters.maskSheba(it) } ?: current.maskedSheba,
            accountNumber = accountNumber ?: current.accountNumber,
            active = active ?: current.active,
        )
        mutableCards[idx] = updated
        return RepoResult.Success(updated)
    }

    override suspend fun updateCardShares(merchantId: String, cardId: String, targetMerchantIds: List<String>): RepoResult<Unit> {
        val idx = mutableCards.indexOfFirst { it.id == cardId }
        if (idx >= 0) {
            val mapped = targetMerchantIds.mapNotNull { id ->
                mutableStores.firstOrNull { it.id == id }?.let { it.id to it.name }
            }
            mutableCards[idx] = mutableCards[idx].copy(sharedWithStores = mapped)
        }
        return RepoResult.Success(Unit)
    }

    override suspend fun softDeleteBankAccount(merchantId: String, cardId: String): RepoResult<Unit> {
        mutableCards.removeAll { it.id == cardId }
        return RepoResult.Success(Unit)
    }

    override suspend fun listDevices(merchantId: String?) = RepoResult.Success(mutableDevices.filter { merchantId == null || it.merchantId == merchantId })
    override suspend fun generatePairingCode(merchantId: String, cardId: String, label: String, simLabel: String?) = RepoResult.Success("74910284")
    override suspend fun rePairDevice(deviceId: String) = RepoResult.Success("61829403")

    override suspend fun toggleDevice(deviceId: String, enable: Boolean): RepoResult<Unit> {
        val idx = mutableDevices.indexOfFirst { it.id == deviceId }
        if (idx >= 0) {
            mutableDevices[idx] = mutableDevices[idx].copy(
                status = if (enable) "active" else "disabled",
                healthStatus = if (enable) "online" else "disabled",
            )
        }
        return RepoResult.Success(Unit)
    }

    override suspend fun listWallets() = RepoResult.Success(
        PreviewFixtures.walletsOverview.copy(
            totalEstimatedRial = mutableWallets.sumOf { it.estimatedValueRial },
            activeNetworksCount = mutableWallets.count { it.active },
            networks = mutableWallets.toList(),
        ),
    )

    override suspend fun addWallet(
        assetSymbol: String,
        networkName: String,
        networkCode: String,
        fullAddress: String,
        assignedStoreName: String?,
        confirmations: Int,
        notes: String?,
    ): RepoResult<WalletNetworkItem> {
        val clean = fullAddress.trim()
        val masked = if (clean.length > 10) "${clean.take(4)}••••••••••••${clean.takeLast(4)}" else clean
        val item = WalletNetworkItem(
            id = "wal-${mutableWallets.size + 10}",
            assetSymbol = assetSymbol.trim().uppercase(),
            networkName = networkName.trim(),
            networkCode = networkCode.trim().uppercase(),
            maskedAddress = masked,
            balanceLabel = "0.00 ${assetSymbol.trim().uppercase()}",
            estimatedValueRial = 0L,
            confirmationsRequired = confirmations,
            assignedStoreName = assignedStoreName ?: "عمومی پلتفرم",
            active = true,
            fullAddress = clean,
            verificationStateFa = "تأییدشده",
            notes = notes?.takeIf { it.isNotBlank() },
        )
        mutableWallets.add(0, item)
        return RepoResult.Success(item)
    }

    override suspend fun toggleWallet(walletId: String, active: Boolean): RepoResult<Unit> {
        val idx = mutableWallets.indexOfFirst { it.id == walletId }
        if (idx >= 0) mutableWallets[idx] = mutableWallets[idx].copy(active = active)
        return RepoResult.Success(Unit)
    }

    override suspend fun getAccountingOverview(preset: PeriodPreset, fromIso: String?, toIso: String?) = RepoResult.Success(
        AccountingOverviewModel(
            periodLabel = preset.labelFa,
            grossSalesRial = 709_500_000L,
            successfulPaymentsCount = 449,
            reversedPaymentsCount = 2,
            reversedRial = 12_000_000L,
            failedPaymentsCount = 6,
            failedRial = 24_500_000L,
            feesRial = 11_777_500L,
            netRial = 697_722_500L,
            availableSettlementRial = 697_722_500L,
            pendingSettlementRial = mutableOrders.filter { it.status == "paid_review" }.sumOf { it.totalAmountRial },
            byStore = mutableStores.toList(),
            byBankAccount = listOf(
                BankSalesBreakdown("mellat", "بانک ملت", "6104-33**-****-8192", 340, 524_500_000L),
                BankSalesBreakdown("melli", "بانک ملی ایران", "6037-99**-****-1234", 109, 185_000_000L),
            ),
            byPaymentMethod = listOf(
                PaymentMethodBreakdown("انتقال کارت‌به‌کارت تاییدشده", 449, 709_500_000L),
            ),
            byDay = listOf(
                ChartPoint("۱۰/۰۱", 72_000_000L),
                ChartPoint("۱۰/۰۴", 128_000_000L),
                ChartPoint("۱۰/۰۷", 190_000_000L),
                ChartPoint("۱۰/۰۹", 85_600_000L),
            ),
            csvExportAllowed = true,
        ),
    )

    override suspend fun approveSettlementReview(merchantId: String): RepoResult<Unit> {
        for (i in mutableOrders.indices) {
            if (mutableOrders[i].merchantId == merchantId && mutableOrders[i].status == "paid_review") {
                mutableOrders[i] = mutableOrders[i].copy(status = "paid")
            }
        }
        return RepoResult.Success(Unit)
    }

    override suspend fun listOrders(merchantId: String?) = RepoResult.Success(mutableOrders.filter { merchantId == null || it.merchantId == merchantId })
    override suspend fun confirmOrderReview(orderId: String): RepoResult<Unit> {
        val idx = mutableOrders.indexOfFirst { it.id == orderId }
        if (idx >= 0) mutableOrders[idx] = mutableOrders[idx].copy(status = "paid")
        return RepoResult.Success(Unit)
    }

    override suspend fun cancelOrder(orderId: String): RepoResult<Unit> {
        val idx = mutableOrders.indexOfFirst { it.id == orderId }
        if (idx >= 0) mutableOrders[idx] = mutableOrders[idx].copy(status = "cancelled")
        return RepoResult.Success(Unit)
    }

    override suspend fun listAlerts() = RepoResult.Success(mutableAlerts.toList())
    override suspend fun acknowledgeAlert(alertId: String): RepoResult<Unit> {
        val idx = mutableAlerts.indexOfFirst { it.id == alertId }
        if (idx >= 0) mutableAlerts[idx] = mutableAlerts[idx].copy(acknowledged = true, auditNote = "رسیدگی ثبت شد")
        return RepoResult.Success(Unit)
    }
    override suspend fun listAuditLogs(merchantId: String?) = RepoResult.Success(PreviewFixtures.audits)
    override suspend fun getIntegrationStatus() = RepoResult.Success(
        ApiIntegrationStatusModel(
            apiHealthy = true,
            apiReachableLabel = "آماده (پیش‌نمایش طراحی)",
            activePlansCount = 3,
            loadedBankPatternsCount = 17,
            pendingSenderProposalsCount = 1,
            activeEndpointsCount = 2,
            failedDeliveriesCount = 1,
        ),
    )
}

class PreviewMerchantPortalRepository : MerchantPortalRepository {
    private val store = PreviewFixtures.stores.first()

    override suspend fun getDashboard(days: Int) = RepoResult.Success(
        MerchantPortalDashboardModel(
            storeName = store.name,
            salesTodayRial = store.salesTodayRial,
            paidCountToday = 19,
            periodSalesRial = store.salesPeriodRial,
            pendingOrdersCount = store.pendingOrderCount,
            unmatchedCount = store.unmatchedCount,
            paidReviewCount = 1,
            activeCardsCount = store.cardsCount,
            onlineDevicesCount = store.activeDevicesCount,
            totalDevicesCount = store.devicesCount,
            failedWebhooksCount = store.failedWebhooks24h,
            availableSettlementEstimateRial = store.settlementBalanceRial,
            planNameFa = store.planNameFa,
            feePercent = store.feePercent,
            salesTrend = listOf(
                ChartPoint("۱۰/۰۱", 58_000_000L),
                ChartPoint("۱۰/۰۴", 91_000_000L),
                ChartPoint("۱۰/۰۷", 104_000_000L),
                ChartPoint("۱۰/۰۹", 64_200_000L),
            ),
        ),
    )

    override suspend fun listOwnOrders(status: String?) = RepoResult.Success(
        PreviewFixtures.orders.filter { it.merchantId == store.id && (status == null || it.status == status) },
    )

    override suspend fun listOwnCards() = RepoResult.Success(
        PreviewFixtures.cards.filter { it.owningMerchantId == store.id }.map { it.copy(sharedWithStores = emptyList()) },
    )

    override suspend fun listOwnDevices() = RepoResult.Success(
        PreviewFixtures.devices.filter { it.merchantId == store.id },
    )

    override suspend fun listOwnMessages() = RepoResult.Success(
        PreviewFixtures.messages.filter { it.merchantId == store.id },
    )

    override suspend fun listOwnUnmatched() = RepoResult.Success(
        PreviewFixtures.messages.filter { it.merchantId == store.id && it.status == MessageProcessingStatus.NEEDS_REVIEW },
    )

    override suspend fun confirmOwnUnmatched(inboundId: String, orderId: String) = RepoResult.Success(Unit)

    override suspend fun listOwnWebhooks() = RepoResult.Success(
        PreviewFixtures.webhookEndpoints.filter { it.merchantId == store.id } to
            PreviewFixtures.webhookDeliveries.filter { it.merchantId == store.id },
    )

    override suspend fun listOwnApiKeys() = RepoResult.Success(
        listOf(
            MerchantApiKeyModel("ak-1", "rsk_live••••••••4f82", listOf("orders:read", "payment_links:write"), store.lastActivityIso, false, "2026-12-01T10:00:00Z"),
        ),
    )
}
