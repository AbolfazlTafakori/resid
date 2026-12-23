import { Injectable } from '@nestjs/common';
import { bankPackages, cards, deviceMerchants, devices, merchants } from '@resid/db';
import { and, asc, count, desc, eq, gt, inArray, isNull, type SQL } from 'drizzle-orm';
import { DrizzleService } from '../../common/db/drizzle.service';

@Injectable()
export class DevicesRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  async findPaginated(params: {
    allowedMerchantIds: string[];
    merchantId?: string;
    status?: 'pending' | 'active' | 'disabled';
    page: number;
    limit: number;
    exportAll?: boolean;
  }) {
    const conditions: SQL[] = [];
    if (params.merchantId) {
      conditions.push(eq(devices.merchantId, params.merchantId));
    } else if (params.allowedMerchantIds.length > 0) {
      conditions.push(inArray(devices.merchantId, params.allowedMerchantIds));
    } else {
      return { items: [], total: 0 };
    }

    if (params.status) {
      conditions.push(eq(devices.status, params.status));
    }

    const whereClause = and(...conditions);
    const totalRows = await this.drizzle.db
      .select({ total: count() })
      .from(devices)
      .where(whereClause);
    const total = totalRows[0]?.total ?? 0;

    const query = this.drizzle.db
      .select({
        device: devices,
        cardMasked: cards.cardNumberMasked,
        bankCode: cards.bankCode,
        merchantName: merchants.name,
      })
      .from(devices)
      .innerJoin(cards, eq(devices.cardId, cards.id))
      .innerJoin(merchants, eq(devices.merchantId, merchants.id))
      .where(whereClause)
      .orderBy(desc(devices.createdAt));

    const items = params.exportAll
      ? await query.limit(5000)
      : await query.limit(params.limit).offset((params.page - 1) * params.limit);

    return { items, total };
  }

  async findById(id: string) {
    const rows = await this.drizzle.db.select().from(devices).where(eq(devices.id, id)).limit(1);
    return rows[0] ?? null;
  }

  async findByIdWithMeta(id: string) {
    const rows = await this.drizzle.db
      .select({
        device: devices,
        cardMasked: cards.cardNumberMasked,
        bankCode: cards.bankCode,
        merchantName: merchants.name,
      })
      .from(devices)
      .innerJoin(cards, eq(devices.cardId, cards.id))
      .innerJoin(merchants, eq(devices.merchantId, merchants.id))
      .where(eq(devices.id, id))
      .limit(1);
    return rows[0] ?? null;
  }

  async findByPairingCodeHash(pairingCodeHash: string) {
    const rows = await this.drizzle.db
      .select({
        device: devices,
        merchant: merchants,
      })
      .from(devices)
      .innerJoin(merchants, eq(devices.merchantId, merchants.id))
      .where(and(eq(devices.pairingCodeHash, pairingCodeHash), isNull(merchants.deletedAt)))
      .limit(1);
    return rows[0] ?? null;
  }

  async findCardForMerchant(merchantId: string, cardId: string) {
    const rows = await this.drizzle.db
      .select()
      .from(cards)
      .where(and(eq(cards.id, cardId), eq(cards.merchantId, merchantId), isNull(cards.deletedAt)))
      .limit(1);
    return rows[0] ?? null;
  }

  async createPending(params: {
    merchantId: string;
    cardId: string;
    label: string;
    simLabel: string | null;
    pairingCodeHash: string;
    pairingExpiresAt: Date;
    devOverrideCode: string;
  }) {
    const inserted = await this.drizzle.db
      .insert(devices)
      .values({
        merchantId: params.merchantId,
        cardId: params.cardId,
        label: params.label,
        simLabel: params.simLabel,
        status: 'pending',
        pairingCode: null,
        pairingCodeHash: params.pairingCodeHash,
        pairingExpiresAt: params.pairingExpiresAt,
        devOverride: false,
        devOverrideCode: params.devOverrideCode,
      })
      .returning();
    return inserted[0] ?? null;
  }

  async findValidPairing(pairingCodeHash: string, now: Date) {
    const rows = await this.drizzle.db
      .select({
        device: devices,
        merchant: merchants,
      })
      .from(devices)
      .innerJoin(merchants, eq(devices.merchantId, merchants.id))
      .where(
        and(
          eq(devices.pairingCodeHash, pairingCodeHash),
          eq(devices.status, 'pending'),
          gt(devices.pairingExpiresAt, now),
          isNull(merchants.deletedAt),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  }

  async completePairing(params: {
    id: string;
    pairingCodeHash: string;
    deviceUuid: string;
    hmacSecretHash: string;
    label?: string;
    appVersion?: string;
    versionCode?: number;
    simLabel?: string;
    model?: string;
    manufacturer?: string;
    androidVersion?: string;
    devOverride?: boolean;
    now: Date;
  }) {
    const updated = await this.drizzle.db
      .update(devices)
      .set({
        deviceUuid: params.deviceUuid,
        hmacSecretHash: params.hmacSecretHash,
        status: 'active',
        pairingCode: null,
        pairingCodeHash: null,
        pairingExpiresAt: null,
        lastHeartbeatAt: params.now,
        devOverride: params.devOverride ?? false,
        ...(params.label ? { label: params.label } : {}),
        ...(params.appVersion ? { appVersion: params.appVersion } : {}),
        ...(params.versionCode !== undefined ? { versionCode: params.versionCode } : {}),
        ...(params.simLabel ? { simLabel: params.simLabel } : {}),
        ...(params.model ? { deviceModel: params.model } : {}),
        ...(params.manufacturer ? { manufacturer: params.manufacturer } : {}),
        ...(params.androidVersion ? { androidVersion: params.androidVersion } : {}),
        updatedAt: params.now,
      })
      .where(
        and(
          eq(devices.id, params.id),
          eq(devices.pairingCodeHash, params.pairingCodeHash),
          eq(devices.status, 'pending'),
          gt(devices.pairingExpiresAt, params.now),
        ),
      )
      .returning();
    return updated[0] ?? null;
  }

  async recordHeartbeat(params: {
    id: string;
    battery: number;
    network: string;
    notifAccess: boolean;
    appVersion: string;
    versionCode?: number;
    deviceModel?: string;
    androidVersion?: string;
    manufacturer?: string;
    batteryOptimized?: boolean;
    exactAlarm?: boolean;
    simCount?: number;
    lastSmsAt?: Date | null;
    devOverride?: boolean;
    now: Date;
  }) {
    await this.drizzle.db
      .update(devices)
      .set({
        battery: params.battery,
        network: params.network,
        notifAccess: params.notifAccess,
        appVersion: params.appVersion,
        ...(params.versionCode !== undefined ? { versionCode: params.versionCode } : {}),
        ...(params.deviceModel !== undefined ? { deviceModel: params.deviceModel } : {}),
        ...(params.androidVersion !== undefined ? { androidVersion: params.androidVersion } : {}),
        ...(params.manufacturer !== undefined ? { manufacturer: params.manufacturer } : {}),
        ...(params.batteryOptimized !== undefined
          ? { batteryOptimized: params.batteryOptimized }
          : {}),
        ...(params.exactAlarm !== undefined ? { exactAlarm: params.exactAlarm } : {}),
        ...(params.simCount !== undefined ? { simCount: params.simCount } : {}),
        ...(params.lastSmsAt !== undefined ? { lastSmsAt: params.lastSmsAt } : {}),
        ...(params.devOverride !== undefined ? { devOverride: params.devOverride } : {}),
        lastHeartbeatAt: params.now,
        updatedAt: params.now,
      })
      .where(eq(devices.id, params.id));
  }

  async setStatus(id: string, status: 'pending' | 'active' | 'disabled') {
    const updated = await this.drizzle.db
      .update(devices)
      .set({ status, updatedAt: new Date() })
      .where(eq(devices.id, id))
      .returning();
    return updated[0] ?? null;
  }

  async rotateHmacSecret(id: string, sealedSecret: string) {
    const updated = await this.drizzle.db
      .update(devices)
      .set({ hmacSecretHash: sealedSecret, updatedAt: new Date() })
      .where(eq(devices.id, id))
      .returning();
    return updated[0] ?? null;
  }

  async setDevOverrideFlag(id: string, enabled: boolean, ensureCode: string) {
    const updated = await this.drizzle.db
      .update(devices)
      .set({
        devOverride: enabled,
        devOverrideCode: ensureCode,
        updatedAt: new Date(),
      })
      .where(eq(devices.id, id))
      .returning();
    return updated[0] ?? null;
  }

  async rotateDevOverrideCode(id: string, devOverrideCode: string) {
    const updated = await this.drizzle.db
      .update(devices)
      .set({
        devOverride: false,
        devOverrideCode,
        updatedAt: new Date(),
      })
      .where(eq(devices.id, id))
      .returning();
    return updated[0] ?? null;
  }

  async reissuePairing(
    id: string,
    pairingCodeHash: string,
    pairingExpiresAt: Date,
    devOverrideCode: string,
  ) {
    const updated = await this.drizzle.db
      .update(devices)
      .set({
        status: 'pending',
        deviceUuid: null,
        hmacSecretHash: null,
        pairingCode: null,
        pairingCodeHash,
        pairingExpiresAt,
        devOverride: false,
        devOverrideCode,
        updatedAt: new Date(),
      })
      .where(eq(devices.id, id))
      .returning();
    return updated[0] ?? null;
  }

  /** The extra shops a phone carries, besides the one it is paired with. */
  async findExtraMerchants(deviceId: string): Promise<{ id: string; name: string; slug: string }[]> {
    return this.drizzle.db
      .select({ id: merchants.id, name: merchants.name, slug: merchants.slug })
      .from(deviceMerchants)
      .innerJoin(merchants, eq(deviceMerchants.merchantId, merchants.id))
      .where(eq(deviceMerchants.deviceId, deviceId))
      .orderBy(asc(merchants.name));
  }

  /** Adding one twice is not an error: the phone already carries it, which is what was asked for. */
  async addExtraMerchant(deviceId: string, merchantId: string): Promise<void> {
    await this.drizzle.db
      .insert(deviceMerchants)
      .values({ deviceId, merchantId })
      .onConflictDoNothing();
  }

  async removeExtraMerchant(deviceId: string, merchantId: string): Promise<void> {
    await this.drizzle.db
      .delete(deviceMerchants)
      .where(
        and(eq(deviceMerchants.deviceId, deviceId), eq(deviceMerchants.merchantId, merchantId)),
      );
  }

  async merchantExists(merchantId: string): Promise<boolean> {
    const [row] = await this.drizzle.db
      .select({ id: merchants.id })
      .from(merchants)
      .where(eq(merchants.id, merchantId))
      .limit(1);
    return !!row;
  }

  async getActiveAllowedPackages(): Promise<string[]> {
    const rows = await this.drizzle.db
      .select({ packageName: bankPackages.packageName })
      .from(bankPackages)
      .where(eq(bankPackages.active, true))
      .orderBy(asc(bankPackages.bankCode), asc(bankPackages.packageName));
    return rows.map((r) => r.packageName);
  }
}
