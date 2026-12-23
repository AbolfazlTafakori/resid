import crypto from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type CreateDevicePairingInput,
  DEFAULT_ALLOWED_NOTIFICATION_PACKAGES,
  DEVICE_HEALTH_OFFLINE_SECONDS,
  DEVICE_HEALTH_STALE_SECONDS,
  ERROR_CODES,
  type HeartbeatDeviceInput,
  type HeartbeatEventEntry,
  PAIRING_CODE_TTL_MINUTES,
  PAIRING_LOCKOUT_FAILURES_PER_HOUR,
  PAIRING_RATE_LIMIT_PER_MIN,
  type PairDeviceInput,
} from '@resid/shared';
import { sealSecret, sha256Hex, timingSafeEqualStrings } from '@resid/shared/server';
import { AppConfigService } from '../../common/config/app-config.service';
import { AppProblemException } from '../../common/errors/problem.exception';
import { RedisService } from '../../common/redis/redis.service';
import { TenancyService } from '../../common/tenancy/tenancy.service';
import type { AdminAuthContext, DeviceAuthContext } from '../../common/types/auth.types';
import { AuditService } from '../audit/audit.service';
import type { DevicesQueryInput } from './devices.dto';
import { DevicesRepository } from './devices.repository';

function computeHealthStatus(
  status: 'pending' | 'active' | 'disabled',
  lastHeartbeatAt: Date | null,
): 'online' | 'stale' | 'offline' | 'pending' | 'disabled' {
  if (status === 'pending') return 'pending';
  if (status === 'disabled') return 'disabled';
  if (!lastHeartbeatAt) return 'offline';
  const ageSec = (Date.now() - lastHeartbeatAt.getTime()) / 1000;
  if (ageSec <= DEVICE_HEALTH_STALE_SECONDS) return 'online';
  if (ageSec <= DEVICE_HEALTH_OFFLINE_SECONDS) return 'stale';
  return 'offline';
}

function generateDevOverrideCode(): string {
  return crypto.randomBytes(16).toString('hex');
}

interface DeviceRowShape {
  id: string;
  merchantId: string;
  cardId: string;
  deviceUuid: string | null;
  label: string;
  simLabel: string | null;
  status: 'pending' | 'active' | 'disabled';
  pairingCodeHash: string | null;
  pairingExpiresAt: Date | null;
  lastHeartbeatAt: Date | null;
  appVersion: string | null;
  versionCode: number | null;
  deviceModel: string | null;
  androidVersion: string | null;
  manufacturer: string | null;
  batteryOptimized: boolean | null;
  exactAlarm: boolean | null;
  simCount: number | null;
  lastSmsAt: Date | null;
  battery: number | null;
  network: string | null;
  notifAccess: boolean;
  devOverride: boolean;
  devOverrideCode: string | null;
  createdAt: Date;
}

function serializeDeviceTelemetry(device: DeviceRowShape) {
  return {
    health_status: computeHealthStatus(device.status, device.lastHeartbeatAt),
    last_heartbeat_at: device.lastHeartbeatAt?.toISOString() ?? null,
    app_version: device.appVersion,
    version_code: device.versionCode,
    model: device.deviceModel,
    android_version: device.androidVersion,
    manufacturer: device.manufacturer,
    battery_optimized: device.batteryOptimized,
    exact_alarm: device.exactAlarm,
    sim_count: device.simCount,
    last_sms_at: device.lastSmsAt?.toISOString() ?? null,
    battery: device.battery,
    network: device.network,
    notif_access: device.notifAccess,
    dev_override: device.devOverride,
    dev_override_code: device.devOverrideCode,
  };
}

function hasActivePairingCode(device: DeviceRowShape, now: Date = new Date()): boolean {
  return (
    device.status === 'pending' &&
    Boolean(device.pairingCodeHash) &&
    Boolean(device.pairingExpiresAt && device.pairingExpiresAt > now)
  );
}

function serializeExtraDeviceFields(extra?: {
  cardMasked?: string;
  bankCode?: string;
  merchantName?: string;
  queueDepth?: number | null;
  recentEvents?: HeartbeatEventEntry[];
}) {
  return {
    queue_depth: extra?.queueDepth ?? null,
    ...(extra?.recentEvents ? { recent_events: extra.recentEvents } : {}),
    ...(extra?.cardMasked ? { card_number_masked: extra.cardMasked } : {}),
    ...(extra?.bankCode ? { bank_code: extra.bankCode } : {}),
    ...(extra?.merchantName ? { merchant_name: extra.merchantName } : {}),
  };
}

function serializeDevice(
  device: DeviceRowShape,
  extra?: {
    cardMasked?: string;
    bankCode?: string;
    merchantName?: string;
    queueDepth?: number | null;
    recentEvents?: HeartbeatEventEntry[];
  },
) {
  return {
    id: device.id,
    merchant_id: device.merchantId,
    card_id: device.cardId,
    device_uuid: device.deviceUuid,
    label: device.label,
    sim_label: device.simLabel,
    status: device.status,
    has_active_pairing_code: hasActivePairingCode(device),
    pairing_expires_at: device.pairingExpiresAt?.toISOString() ?? null,
    ...serializeDeviceTelemetry(device),
    ...serializeExtraDeviceFields(extra),
    created_at: device.createdAt.toISOString(),
  };
}

@Injectable()
export class DevicesService {
  constructor(
    private readonly repo: DevicesRepository,
    private readonly config: AppConfigService,
    private readonly redis: RedisService,
    private readonly tenancy: TenancyService,
    private readonly audit: AuditService,
  ) {}

  private async resolveAllowedPackages(merchantPackages?: string[]): Promise<string[]> {
    if (merchantPackages && merchantPackages.length > 0) {
      return [...merchantPackages];
    }
    const dbPackages = await this.repo.getActiveAllowedPackages();
    return dbPackages.length > 0 ? dbPackages : [...DEFAULT_ALLOWED_NOTIFICATION_PACKAGES];
  }

  async list(admin: AdminAuthContext, query: DevicesQueryInput, explicitMerchantId?: string) {
    const allowedMerchantIds = admin.memberships.map((m) => m.merchantId);
    const scopedMerchantId = await this.tenancy.resolveMerchantScope(
      explicitMerchantId ?? query.merchant_id,
      allowedMerchantIds,
    );

    const result = await this.repo.findPaginated({
      allowedMerchantIds,
      merchantId: scopedMerchantId,
      status: query.status,
      page: query.page,
      limit: query.limit,
      exportAll: query.export === 'csv',
    });

    const queueDepths = await this.redis.getDeviceQueueDepths(result.items.map((r) => r.device.id));

    return {
      items: result.items.map((r) =>
        serializeDevice(r.device, {
          cardMasked: r.cardMasked,
          bankCode: r.bankCode,
          merchantName: r.merchantName,
          queueDepth: queueDepths.get(r.device.id) ?? null,
        }),
      ),
      total: result.total,
      page: query.page,
      limit: query.limit,
    };
  }

  async createPairing(
    admin: AdminAuthContext,
    merchantId: string,
    input: CreateDevicePairingInput,
    ip: string,
  ) {
    await this.tenancy.resolveMerchantScope(
      merchantId,
      admin.memberships.map((m) => m.merchantId),
    );
    const card = await this.repo.findCardForMerchant(merchantId, input.card_id);
    if (!card) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Card Not Found',
        detail: 'Target card does not belong to this merchant',
      });
    }

    const pairingCode = String(crypto.randomInt(10_000_000, 100_000_000));
    const pairingCodeHash = sha256Hex(pairingCode);
    const pairingExpiresAt = new Date(Date.now() + PAIRING_CODE_TTL_MINUTES * 60 * 1000);
    const devOverrideCode = generateDevOverrideCode();

    const created = await this.repo.createPending({
      merchantId,
      cardId: input.card_id,
      label: input.label,
      simLabel: input.sim_label ?? null,
      pairingCodeHash,
      pairingExpiresAt,
      devOverrideCode,
    });
    if (!created) {
      throw new Error('Failed to create device pairing');
    }

    const serialized = serializeDevice(created);
    await this.audit.log({
      actorUserId: admin.userId,
      merchantId,
      action: 'device.create_pairing',
      entity: 'device',
      entityId: created.id,
      before: null,
      after: {
        ...serialized,
        dev_override_code: '[REDACTED]',
      },
      ip,
    });

    // Plaintext pairing_code is returned exactly once upon generation and never stored or re-listed.
    return {
      ...serialized,
      pairing_code: pairingCode,
    };
  }

  private async enforcePairingLimit(key: string, title: string, lockDetail: string): Promise<void> {
    const rate = await this.redis.consumeTokenBucket(`pair:${key}`, PAIRING_RATE_LIMIT_PER_MIN);
    if (!rate.allowed) {
      throw new AppProblemException({
        status: HttpStatus.TOO_MANY_REQUESTS,
        code: ERROR_CODES.RATE_LIMITED,
        title: 'Too Many Pairing Attempts',
        detail: `${title} Retry after ${rate.retryAfterSeconds} seconds.`,
      });
    }
    if (await this.redis.isPairingLocked(key, PAIRING_LOCKOUT_FAILURES_PER_HOUR)) {
      throw new AppProblemException({
        status: HttpStatus.TOO_MANY_REQUESTS,
        code: ERROR_CODES.PAIRING_LOCKED,
        title: 'Pairing Locked',
        detail: lockDetail,
      });
    }
  }

  private async assertPairingDeviceReady(
    match: NonNullable<Awaited<ReturnType<DevicesRepository['findByPairingCodeHash']>>>,
    now: Date,
    recordFailure: () => Promise<void>,
  ): Promise<void> {
    if (match.merchant.status !== 'active') {
      await recordFailure();
      throw new AppProblemException({
        status: HttpStatus.FORBIDDEN,
        code: ERROR_CODES.FORBIDDEN,
        title: 'Merchant Suspended',
        detail: 'Merchant account is suspended',
      });
    }
    if (match.device.status === 'disabled') {
      await recordFailure();
      throw new AppProblemException({
        status: HttpStatus.FORBIDDEN,
        code: ERROR_CODES.DEVICE_DISABLED,
        title: 'Device Disabled',
        detail: 'This device is disabled in the admin panel',
      });
    }
    if (!match.device.pairingExpiresAt || match.device.pairingExpiresAt <= now) {
      await recordFailure();
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.PAIRING_CODE_EXPIRED,
        title: 'Pairing Code Expired',
        detail: 'Pairing code has expired; generate a new code in the admin panel',
      });
    }
    if (match.device.status !== 'pending') {
      await recordFailure();
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.PAIRING_CODE_UNKNOWN,
        title: 'Pairing Code Already Used',
        detail: 'Pairing code has already been used',
      });
    }
  }

  private async validatePairingCandidate(
    input: PairDeviceInput,
    match: Awaited<ReturnType<DevicesRepository['findByPairingCodeHash']>>,
    now: Date,
    recordFailure: () => Promise<void>,
  ) {
    if (!match || (input.merchant_id && match.device.merchantId !== input.merchant_id)) {
      await recordFailure();
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.PAIRING_CODE_UNKNOWN,
        title: 'Unknown Pairing Code',
        detail: 'Pairing code does not exist or has already been used',
      });
    }
    await this.assertPairingDeviceReady(match, now, recordFailure);
    if (
      input.dev_override === true &&
      !timingSafeEqualStrings(input.dev_override_code, match.device.devOverrideCode)
    ) {
      await recordFailure();
      throw new AppProblemException({
        status: HttpStatus.FORBIDDEN,
        code: ERROR_CODES.INVALID_DEV_OVERRIDE_CODE,
        title: 'Invalid Developer Override Code',
        detail: 'The 32-character developer override code does not match this device',
      });
    }
    return match;
  }

  private async enforceInitialPairLimits(ip: string, merchantId?: string): Promise<void> {
    await this.enforcePairingLimit(
      `ip:${ip}`,
      'Rate limit exceeded.',
      'Pairing temporarily locked from this IP after too many failed attempts.',
    );
    if (merchantId) {
      await this.enforcePairingLimit(
        `merchant:${merchantId}`,
        'Merchant pairing rate limit exceeded.',
        'Merchant pairing temporarily locked after too many failed attempts.',
      );
    }
  }

  async pair(input: PairDeviceInput, ip = '0.0.0.0') {
    await this.enforceInitialPairLimits(ip, input.merchant_id);

    const now = new Date();
    const pairingCodeHash = sha256Hex(input.pairing_code.trim());
    const match = await this.repo.findByPairingCodeHash(pairingCodeHash);
    const merchantScopeId = input.merchant_id ?? match?.device.merchantId;
    if (!input.merchant_id && merchantScopeId) {
      await this.enforceInitialPairLimits(ip, merchantScopeId);
    }

    const recordFailure = async () => {
      await this.redis.recordPairingFailure(`ip:${ip}`);
      if (merchantScopeId) await this.redis.recordPairingFailure(`merchant:${merchantScopeId}`);
    };
    const validMatch = await this.validatePairingCandidate(input, match, now, recordFailure);

    const rawSecret = `rds_${crypto.randomBytes(24).toString('hex')}`;
    const sealedSecret = sealSecret(rawSecret, this.config.env.APP_ENCRYPTION_KEY);
    const updated = await this.repo.completePairing({
      id: validMatch.device.id,
      pairingCodeHash,
      deviceUuid: input.device_uuid,
      hmacSecretHash: sealedSecret,
      label: input.label,
      appVersion: input.app_version,
      versionCode: input.version_code,
      simLabel: input.sim_label,
      model: input.model,
      manufacturer: input.manufacturer,
      androidVersion: input.android_version,
      devOverride: input.dev_override === true,
      now,
    });
    if (!updated) {
      await recordFailure();
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.PAIRING_CODE_UNKNOWN,
        title: 'Pairing Code Already Used',
        detail: 'Pairing code is invalid, already used, or expired',
      });
    }

    return {
      device_id: updated.id,
      device_secret: rawSecret,
      merchant_id: updated.merchantId,
      card_id: updated.cardId,
      dev_override: updated.devOverride,
      allowed_packages: await this.resolveAllowedPackages(
        validMatch.merchant.settings.allowedNotificationPackages,
      ),
    };
  }

  async heartbeat(device: DeviceAuthContext, input: HeartbeatDeviceInput) {
    const now = new Date();
    if (input.dev_override === true) {
      const row = await this.repo.findById(device.deviceId);
      if (!row || !timingSafeEqualStrings(input.dev_override_code, row.devOverrideCode)) {
        throw new AppProblemException({
          status: HttpStatus.FORBIDDEN,
          code: ERROR_CODES.INVALID_DEV_OVERRIDE_CODE,
          title: 'Invalid Developer Override Code',
          detail: 'The 32-character developer override code does not match this device',
        });
      }
    }

    await this.repo.recordHeartbeat({
      id: device.deviceId,
      battery: input.battery,
      network: input.network,
      notifAccess: input.notif_access,
      appVersion: input.version_name ?? input.app_version,
      versionCode: input.version_code,
      deviceModel: input.model,
      androidVersion: input.android_version,
      manufacturer: input.manufacturer,
      batteryOptimized: input.battery_optimized,
      exactAlarm: input.exact_alarm,
      simCount: input.sim_count,
      lastSmsAt: input.last_sms_at ? new Date(input.last_sms_at) : input.last_sms_at === null ? null : undefined,
      ...(input.dev_override !== undefined ? { devOverride: input.dev_override } : {}),
      now,
    });
    await this.persistHeartbeatTelemetry(device.deviceId, input, now);
    return {
      ok: true,
      server_time: now.toISOString(),
      allowed_packages: await this.resolveAllowedPackages(device.settings.allowedNotificationPackages),
    };
  }

  private async persistHeartbeatTelemetry(
    deviceId: string,
    input: HeartbeatDeviceInput,
    now: Date,
  ): Promise<void> {
    if (input.queue_depth !== undefined) {
      await this.redis.setDeviceQueueDepth(deviceId, input.queue_depth);
    }
    if (input.recent_events && input.recent_events.length > 0) {
      await this.redis.setDeviceRecentEvents(deviceId, input.recent_events);
      return;
    }
    await this.redis.appendDeviceHeartbeatEvent(deviceId, {
      ts: now.toISOString(),
      level: input.notif_access ? 'INFO' : 'WARN',
      category: 'HEARTBEAT',
      message: `Heartbeat (${input.network}, ${input.battery}%, notif=${input.notif_access ? 'on' : 'off'})`,
      detail: input.dev_override ? 'dev_override=true' : null,
    });
  }

  async rotateDeviceSecret(device: DeviceAuthContext, ip: string) {
    const rawSecret = `rds_${crypto.randomBytes(24).toString('hex')}`;
    const sealed = sealSecret(rawSecret, this.config.env.APP_ENCRYPTION_KEY);
    await this.repo.rotateHmacSecret(device.deviceId, sealed);
    await this.audit.log({
      actorUserId: null,
      merchantId: device.merchantId,
      action: 'device.rotate_hmac_secret',
      entity: 'device',
      entityId: device.deviceId,
      before: null,
      after: { rotated: true },
      ip,
    });
    return { device_id: device.deviceId, device_secret: rawSecret };
  }

  async getConfig(device: DeviceAuthContext) {
    return {
      device_id: device.deviceId,
      merchant_id: device.merchantId,
      card_id: device.cardId,
      allowed_packages: await this.resolveAllowedPackages(
        device.settings.allowedNotificationPackages,
      ),
    };
  }

  async getDiagnosticBundle(admin: AdminAuthContext, deviceId: string) {
    const row = await this.repo.findByIdWithMeta(deviceId);
    if (!row) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Device Not Found',
        detail: 'Device does not exist',
      });
    }

    await this.tenancy.resolveMerchantScope(
      row.device.merchantId,
      admin.memberships.map((m) => m.merchantId),
    );

    const [queueDepths, recentEvents] = await Promise.all([
      this.redis.getDeviceQueueDepths([deviceId]),
      this.redis.getDeviceRecentEvents(deviceId),
    ]);
    const queueDepth = queueDepths.get(deviceId) ?? null;

    return {
      generated_at: new Date().toISOString(),
      device: serializeDevice(row.device, {
        cardMasked: row.cardMasked,
        bankCode: row.bankCode,
        merchantName: row.merchantName,
        queueDepth,
        recentEvents,
      }),
      telemetry: {
        health_status: computeHealthStatus(row.device.status, row.device.lastHeartbeatAt),
        last_heartbeat_at: row.device.lastHeartbeatAt?.toISOString() ?? null,
        battery: row.device.battery,
        network: row.device.network,
        notif_access: row.device.notifAccess,
        battery_optimized: row.device.batteryOptimized,
        exact_alarm: row.device.exactAlarm,
        app_version: row.device.appVersion,
        version_code: row.device.versionCode,
        model: row.device.deviceModel,
        manufacturer: row.device.manufacturer,
        android_version: row.device.androidVersion,
        sim_count: row.device.simCount,
        queue_depth: queueDepth,
        last_sms_at: row.device.lastSmsAt?.toISOString() ?? null,
        dev_override: row.device.devOverride,
      },
      recent_events: recentEvents,
      phone_export_instructions: {
        fa: 'در اپلیکیشن رسید گوشی: وارد تب «عیب‌یابی» شوید، دکمه «خروجی گزارش رویدادها» را بزنید و فایل resid-logs-*.txt را همراه این بسته JSON ارسال کنید.',
        en: 'On the Resid Android app -> Diagnostics tab -> tap "Export Event Log" and share resid-logs-*.txt alongside this JSON bundle.',
      },
    };
  }

  private async requireScopedDevice(admin: AdminAuthContext, deviceId: string) {
    const before = await this.repo.findById(deviceId);
    if (!before) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Device Not Found',
        detail: 'Device does not exist',
      });
    }
    await this.tenancy.resolveMerchantScope(
      before.merchantId,
      admin.memberships.map((m) => m.merchantId),
    );
    return before;
  }

  /**
   * The shops a phone carries. One phone stands next to a set of bank accounts and relays their
   * messages; which shop a deposit belongs to is settled by the card the message names, so a phone can
   * serve several shops at once. The phone is told nothing of this and needs no change: it relays the
   * same messages either way. The shop it was paired with is always one of them and cannot be removed —
   * re-pair the phone to change that one.
   */
  async listMerchants(admin: AdminAuthContext, deviceId: string) {
    const device = await this.requireScopedDevice(admin, deviceId);
    const extra = await this.repo.findExtraMerchants(deviceId);
    return {
      paired_merchant_id: device.merchantId,
      merchants: extra.map((m) => ({ id: m.id, name: m.name, slug: m.slug })),
    };
  }

  async addMerchant(admin: AdminAuthContext, deviceId: string, merchantId: string, ip: string) {
    const device = await this.requireScopedDevice(admin, deviceId);

    // Only shops this admin actually administers, so adding a shop to a phone can never be a way to
    // read another tenant's deposits.
    await this.tenancy.resolveMerchantScope(
      merchantId,
      admin.memberships.map((m) => m.merchantId),
    );

    if (merchantId === device.merchantId) {
      throw new AppProblemException({
        status: HttpStatus.CONFLICT,
        code: ERROR_CODES.VALIDATION_ERROR,
        title: 'Already Paired',
        detail: 'This phone is already paired with that merchant',
      });
    }
    if (!(await this.repo.merchantExists(merchantId))) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Merchant Not Found',
        detail: 'Merchant does not exist',
      });
    }

    await this.repo.addExtraMerchant(deviceId, merchantId);
    await this.audit.log({
      actorUserId: admin.userId,
      merchantId: device.merchantId,
      action: 'device.add_merchant',
      entity: 'device',
      entityId: deviceId,
      before: null,
      after: { merchant_id: merchantId },
      ip,
    });
    return this.listMerchants(admin, deviceId);
  }

  async removeMerchant(admin: AdminAuthContext, deviceId: string, merchantId: string, ip: string) {
    const device = await this.requireScopedDevice(admin, deviceId);
    if (merchantId === device.merchantId) {
      throw new AppProblemException({
        status: HttpStatus.CONFLICT,
        code: ERROR_CODES.VALIDATION_ERROR,
        title: 'Paired Merchant',
        detail: 'The merchant a phone is paired with is removed by re-pairing it, not here',
      });
    }

    await this.repo.removeExtraMerchant(deviceId, merchantId);
    await this.audit.log({
      actorUserId: admin.userId,
      merchantId: device.merchantId,
      action: 'device.remove_merchant',
      entity: 'device',
      entityId: deviceId,
      before: { merchant_id: merchantId },
      after: null,
      ip,
    });
    return this.listMerchants(admin, deviceId);
  }

  async rotateDevOverrideCode(admin: AdminAuthContext, deviceId: string, ip: string) {
    const before = await this.requireScopedDevice(admin, deviceId);

    const nextCode = generateDevOverrideCode();
    const updated = await this.repo.rotateDevOverrideCode(deviceId, nextCode);
    const serialized = updated ? serializeDevice(updated) : serializeDevice(before);

    await this.audit.log({
      actorUserId: admin.userId,
      merchantId: before.merchantId,
      action: 'device.rotate_dev_override_code',
      entity: 'device',
      entityId: deviceId,
      before: { dev_override: before.devOverride },
      after: { dev_override: serialized.dev_override },
      ip,
    });

    return serialized;
  }

  async setDevOverride(
    admin: AdminAuthContext,
    deviceId: string,
    enabled: boolean,
    ip: string,
  ) {
    const before = await this.requireScopedDevice(admin, deviceId);
    const code = before.devOverrideCode ?? generateDevOverrideCode();
    const updated = await this.repo.setDevOverrideFlag(deviceId, enabled, code);
    const serialized = updated ? serializeDevice(updated) : serializeDevice(before);

    await this.audit.log({
      actorUserId: admin.userId,
      merchantId: before.merchantId,
      action: enabled ? 'device.dev_override_enable' : 'device.dev_override_disable',
      entity: 'device',
      entityId: deviceId,
      before: { dev_override: before.devOverride },
      after: { dev_override: serialized.dev_override },
      ip,
    });

    return serialized;
  }

  async setStatus(
    admin: AdminAuthContext,
    deviceId: string,
    targetStatus: 'active' | 'disabled',
    ip: string,
  ) {
    const before = await this.requireScopedDevice(admin, deviceId);

    const nextStatus =
      targetStatus === 'active' && !before.hmacSecretHash ? 'pending' : targetStatus;
    const updated = await this.repo.setStatus(deviceId, nextStatus);

    await this.audit.log({
      actorUserId: admin.userId,
      merchantId: before.merchantId,
      action: targetStatus === 'disabled' ? 'device.disable' : 'device.enable',
      entity: 'device',
      entityId: deviceId,
      before: serializeDevice(before),
      after: updated ? serializeDevice(updated) : null,
      ip,
    });

    return updated ? serializeDevice(updated) : serializeDevice(before);
  }

  async rePair(admin: AdminAuthContext, deviceId: string, ip: string) {
    const before = await this.requireScopedDevice(admin, deviceId);

    const pairingCode = String(crypto.randomInt(10_000_000, 100_000_000));
    const pairingCodeHash = sha256Hex(pairingCode);
    const pairingExpiresAt = new Date(Date.now() + PAIRING_CODE_TTL_MINUTES * 60 * 1000);
    const devOverrideCode = before.devOverrideCode ?? generateDevOverrideCode();
    const updated = await this.repo.reissuePairing(
      deviceId,
      pairingCodeHash,
      pairingExpiresAt,
      devOverrideCode,
    );

    const serialized = updated ? serializeDevice(updated) : serializeDevice(before);
    await this.audit.log({
      actorUserId: admin.userId,
      merchantId: before.merchantId,
      action: 'device.re_pair',
      entity: 'device',
      entityId: deviceId,
      before: { ...serializeDevice(before), dev_override_code: '[REDACTED]' },
      after: { ...serialized, dev_override_code: '[REDACTED]' },
      ip,
    });

    return {
      ...serialized,
      pairing_code: pairingCode,
    };
  }
}
