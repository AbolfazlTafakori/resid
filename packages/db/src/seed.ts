import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import {
  DEFAULT_ALLOWED_NOTIFICATION_PACKAGES,
  DEFAULT_BANK_APP_PACKAGES,
} from '@resid/shared';
import { hashPassword, loadWorkspaceEnv, sealSecret } from '@resid/shared/server';
import { BANK_CATALOG } from './bank-catalog.js';
import { createDb, createDbPool } from './index.js';
import {
  apiKeys,
  bankPackages,
  bankPatterns,
  bankSenders,
  cards,
  devices,
  merchantBrands,
  merchants,
  merchantUsers,
  plans,
  users,
} from './schema.js';

/**
 * Iranian banks cap one card-to-card transfer at 150,000,000 Rial, and the unique code adds up to
 * 9,990 Rial to an order this close to it, so the base amount has to leave room for it.
 */
const MAX_CARD_TO_CARD_BASE_RIAL = 149_990_000n;

export interface SeedOutput {
  merchantId: string;
  merchantSlug: string;
  adminEmail: string;
  adminPassword: string;
  apiKeyId: string;
  apiKeySecret: string;
  cardId: string;
  deviceId: string;
  deviceUuid: string;
  deviceSecret: string;
}

export async function seedDatabase(
  connectionString: string,
  encryptionKey: string,
): Promise<SeedOutput> {
  const pool = createDbPool(connectionString);
  const db = createDb(pool);

  try {
    const adminEmail = process.env.SEED_ADMIN_EMAIL ?? 'admin@resid.local';
    const adminPassword =
      process.env.SEED_ADMIN_PASSWORD ?? `Resid-${crypto.randomBytes(6).toString('hex')}!`;
    const apiKeySecret =
      process.env.SEED_API_KEY_SECRET ?? `rsk_${crypto.randomBytes(24).toString('hex')}`;
    const deviceSecret =
      process.env.SEED_DEVICE_SECRET ?? `rds_${crypto.randomBytes(24).toString('hex')}`;
    const webhookSecret =
      process.env.SEED_WEBHOOK_SECRET ?? `rwh_${crypto.randomBytes(24).toString('hex')}`;

    const defaultPlans = [
      {
        name: 'starter',
        displayNameFa: 'پایه (Starter)',
        feePercent: '2.00',
        minAmountRial: 1_000n,
        maxAmountRial: MAX_CARD_TO_CARD_BASE_RIAL,
        autoConfirmLimitRial: null,
        features: { custom_brand: false, webhooks: true, manual_flag: false },
        active: true,
      },
      {
        name: 'business',
        displayNameFa: 'حرفه‌ای (Business)',
        feePercent: '1.50',
        minAmountRial: 1_000n,
        maxAmountRial: MAX_CARD_TO_CARD_BASE_RIAL,
        autoConfirmLimitRial: null,
        features: { custom_brand: true, webhooks: true, manual_flag: false },
        active: true,
      },
      {
        name: 'enterprise',
        displayNameFa: 'سازمانی (Enterprise)',
        feePercent: '1.00',
        minAmountRial: 1_000n,
        maxAmountRial: MAX_CARD_TO_CARD_BASE_RIAL,
        autoConfirmLimitRial: null,
        features: { custom_brand: true, webhooks: true, manual_flag: true },
        active: true,
      },
    ];
    await db.insert(plans).values(defaultPlans).onConflictDoNothing({ target: plans.name });
    const starterPlanRows = await db
      .select()
      .from(plans)
      .where(eq(plans.name, 'starter'))
      .limit(1);
    const starterPlan = starterPlanRows[0];

    const existingMerchants = await db
      .select()
      .from(merchants)
      .where(eq(merchants.slug, 'demo-store'))
      .limit(1);

    let merchant =
      existingMerchants[0] ??
      (
        await db
          .insert(merchants)
          .values({
            name: 'فروشگاه نمونه رسید',
            slug: 'demo-store',
            status: 'active',
            planId: starterPlan?.id ?? null,
            webhookUrl: process.env.SEED_WEBHOOK_URL ?? 'http://localhost:4010/webhook',
            webhookSecret: sealSecret(webhookSecret, encryptionKey),
            settings: {
              rateLimitPerMin: 60,
              orderTtlMinutes: 15,
              cooldownMinutes: 45,
              allowedNotificationPackages: [...DEFAULT_ALLOWED_NOTIFICATION_PACKAGES],
            },
          })
          .returning()
      )[0];

    if (merchant && !merchant.planId && starterPlan) {
      merchant =
        (
          await db
            .update(merchants)
            .set({ planId: starterPlan.id })
            .where(eq(merchants.id, merchant.id))
            .returning()
        )[0] ?? merchant;
    }

    if (!merchant) {
      throw new Error('Failed to insert or load demo merchant');
    }

    await db
      .insert(merchantBrands)
      .values({
        merchantId: merchant.id,
        accentColor: '#047857',
        radius: 'lg',
        fontScale: '1.00',
        logoPosition: 'top',
        showPoweredBy: true,
      })
      .onConflictDoNothing({ target: merchantBrands.merchantId });

    const existingUsers = await db.select().from(users).where(eq(users.email, adminEmail)).limit(1);
    const shouldResetAdmin =
      process.env.RESET_ADMIN_PASSWORD === 'true' && Boolean(process.env.SEED_ADMIN_PASSWORD);

    let adminUser = existingUsers[0];
    if (!adminUser) {
      adminUser = (
        await db
          .insert(users)
          .values({
            email: adminEmail,
            passwordHash: hashPassword(adminPassword),
            role: 'owner',
            mustChangePassword: true,
            totpRequired: true,
            status: 'active',
          })
          .returning()
      )[0];
    } else if (shouldResetAdmin) {
      adminUser = (
        await db
          .update(users)
          .set({
            passwordHash: hashPassword(adminPassword),
            mustChangePassword: true,
            updatedAt: new Date(),
          })
          .where(eq(users.id, adminUser.id))
          .returning()
      )[0];
    }

    if (!adminUser) {
      throw new Error('Failed to insert or load admin user');
    }

    await db
      .insert(merchantUsers)
      .values({
        userId: adminUser.id,
        merchantId: merchant.id,
        role: 'owner',
      })
      .onConflictDoNothing();

    const apiKeyId = 'rk_demo_001';
    const existingKeys = await db
      .select()
      .from(apiKeys)
      .where(eq(apiKeys.keyId, apiKeyId))
      .limit(1);

    if (existingKeys.length === 0) {
      await db.insert(apiKeys).values({
        merchantId: merchant.id,
        keyId: apiKeyId,
        keySecretHash: sealSecret(apiKeySecret, encryptionKey),
        scopes: ['orders:read', 'orders:write'],
      });
    }

    const existingCards = await db
      .select()
      .from(cards)
      .where(eq(cards.merchantId, merchant.id))
      .limit(1);

    const card =
      existingCards[0] ??
      (
        await db
          .insert(cards)
          .values({
            merchantId: merchant.id,
            bankCode: 'melli',
            cardNumberMasked: '6037-99**-****-1234',
            cardNumberEncrypted: sealSecret('6037997512341234', encryptionKey),
            sheba: 'IR060170000000100324200001',
            ownerName: 'فروشگاه نمونه رسید',
            status: 'active',
          })
          .returning()
      )[0];

    if (card && !card.cardNumberEncrypted) {
      await db
        .update(cards)
        .set({ cardNumberEncrypted: sealSecret('6037997512341234', encryptionKey) })
        .where(eq(cards.id, card.id));
    }

    if (!card) {
      throw new Error('Failed to insert or load demo card');
    }

    const deviceUuid = 'demo-device-001';
    const existingDevices = await db
      .select()
      .from(devices)
      .where(eq(devices.deviceUuid, deviceUuid))
      .limit(1);

    const device =
      existingDevices[0] ??
      (
        await db
          .insert(devices)
          .values({
            merchantId: merchant.id,
            cardId: card.id,
            deviceUuid,
            label: 'گوشی اصلی فروشگاه (نمونه)',
            hmacSecretHash: sealSecret(deviceSecret, encryptionKey),
            simLabel: 'MCI-SIM1',
            status: 'active',
            notifAccess: true,
            appVersion: '1.0.0',
            battery: 92,
            network: 'wifi',
            devOverride: false,
            devOverrideCode: crypto.randomBytes(16).toString('hex'),
            lastHeartbeatAt: new Date(),
          })
          .returning()
      )[0];

    if (device && !device.devOverrideCode) {
      await db
        .update(devices)
        .set({ devOverrideCode: crypto.randomBytes(16).toString('hex') })
        .where(eq(devices.id, device.id));
    }

    if (!device) {
      throw new Error('Failed to insert or load demo device');
    }

    const existingPatternRows = await db
      .select({ bankCode: bankPatterns.bankCode })
      .from(bankPatterns);
    const existingBankCodes = new Set(existingPatternRows.map((r) => r.bankCode));
    const missingPatterns = BANK_CATALOG.filter((b) => !existingBankCodes.has(b.bankCode));
    if (missingPatterns.length > 0) {
      await db.insert(bankPatterns).values(
        missingPatterns.map((entry) => ({
          bankCode: entry.bankCode,
          priority: entry.priority,
          regex: entry.regex,
          fields: entry.fields,
          active: true,
          version: 1,
          createdBy: adminUser.id,
        })),
      );
    }

    const senderValues = BANK_CATALOG.flatMap((entry) =>
      entry.senders.map((sender) => ({
        bankCode: entry.bankCode,
        sender,
      })),
    );
    if (senderValues.length > 0) {
      await db.insert(bankSenders).values(senderValues).onConflictDoNothing();
    }

    await db
      .insert(bankPackages)
      .values(
        DEFAULT_BANK_APP_PACKAGES.map((pkg) => ({
          bankCode: pkg.bankCode,
          packageName: pkg.packageName,
          appNameFa: pkg.appNameFa,
          verified: pkg.verified,
          active: true,
        })),
      )
      .onConflictDoNothing();

    return {
      merchantId: merchant.id,
      merchantSlug: merchant.slug,
      adminEmail,
      adminPassword:
        existingUsers.length === 0 || shouldResetAdmin ? adminPassword : '(existing user unchanged)',
      apiKeyId,
      apiKeySecret: existingKeys.length === 0 ? apiKeySecret : '(existing key unchanged)',
      cardId: card.id,
      deviceId: device.id,
      deviceUuid,
      deviceSecret: existingDevices.length === 0 ? deviceSecret : '(existing device unchanged)',
    };
  } finally {
    await pool.end();
  }
}

async function main(): Promise<void> {
  loadWorkspaceEnv(__dirname);
  const connectionString =
    process.env.DATABASE_URL ?? 'postgresql://resid:resid_dev_password@127.0.0.1:5433/resid';
  const encryptionKey =
    process.env.APP_ENCRYPTION_KEY ?? 'change-me-app-encryption-key-min-32-chars';
  const result = await seedDatabase(connectionString, encryptionKey);
  console.log('Seed completed successfully:');
  console.log(JSON.stringify(result, null, 2));
}

if (require.main === module) {
  main().catch((err: unknown) => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
}
