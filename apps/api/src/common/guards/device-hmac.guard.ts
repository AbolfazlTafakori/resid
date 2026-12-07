import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { cards, devices, merchants } from '@resid/db';
import { ERROR_CODES, normalizeDigits } from '@resid/shared';
import { openSecret } from '@resid/shared/server';
import { and, eq, isNull, or } from 'drizzle-orm';
import type { Response } from 'express';
import { AppConfigService } from '../config/app-config.service';
import { DrizzleService } from '../db/drizzle.service';
import { AppProblemException } from '../errors/problem.exception';
import { parseAndValidateTimestamp, verifyDeviceHmacSignature } from '../hmac/hmac.util';
import { patchRequestContext } from '../logger/request-context';
import { RedisService } from '../redis/redis.service';
import type { AuthenticatedRequest } from '../types/auth.types';
import { enforceRateLimitBucket, readDeviceHmacHeaders } from './hmac-guard.helper';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEVICE_RATE_LIMIT_PER_MIN = 120;

@Injectable()
export class DeviceHmacGuard implements CanActivate {
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly redis: RedisService,
    private readonly config: AppConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const req = http.getRequest<AuthenticatedRequest>();
    const res = http.getResponse<Response>();

    const headers = readDeviceHmacHeaders(req);
    const tsCheck = parseAndValidateTimestamp(headers?.rawTimestamp);
    if (!headers || !tsCheck.ok) {
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.DEVICE_NOT_PAIRED,
        title: 'Device Authentication Failed',
        detail: !tsCheck.ok ? tsCheck.reason : 'Missing device HMAC headers',
      });
    }

    const record = await this.loadActiveDevice(headers.deviceIdentifier);
    this.verifySignatureOrThrow(req, record.device.hmacSecretHash ?? '', {
      timestamp: tsCheck.timestampStr,
      nonce: headers.nonce,
      signature: headers.signature,
    });

    const acquired = await this.redis.acquireNonce(record.device.id, headers.nonce, 360);
    if (!acquired) {
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.UNAUTHORIZED,
        title: 'Replay Detected',
        detail: 'Nonce already used within replay window',
      });
    }

    await enforceRateLimitBucket({
      redis: this.redis,
      res,
      bucketKey: `device:${record.device.id}`,
      limitPerMin: DEVICE_RATE_LIMIT_PER_MIN,
      detailPrefix: 'Device rate limit exceeded',
    });

    const cardLast4 = normalizeDigits(record.card.cardNumberMasked).replace(/\D/g, '').slice(-4);
    req.deviceAuth = {
      deviceId: record.device.id,
      deviceUuid: record.device.deviceUuid ?? record.device.id,
      merchantId: record.merchant.id,
      cardId: record.card.id,
      cardBankCode: record.card.bankCode,
      cardLast4,
      settings: record.merchant.settings,
    };
    patchRequestContext({ merchantId: record.merchant.id, deviceId: record.device.id });
    return true;
  }

  private async loadActiveDevice(deviceIdentifier: string) {
    const whereCond = UUID_REGEX.test(deviceIdentifier)
      ? or(eq(devices.id, deviceIdentifier), eq(devices.deviceUuid, deviceIdentifier))
      : eq(devices.deviceUuid, deviceIdentifier);

    const rows = await this.drizzle.db
      .select({ device: devices, merchant: merchants, card: cards })
      .from(devices)
      .innerJoin(merchants, eq(devices.merchantId, merchants.id))
      .innerJoin(cards, eq(devices.cardId, cards.id))
      .where(and(whereCond, isNull(merchants.deletedAt), isNull(cards.deletedAt)))
      .limit(1);

    const record = rows[0];
    if (!record || record.device.status === 'pending' || !record.device.hmacSecretHash) {
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.DEVICE_NOT_PAIRED,
        title: 'Device Not Paired',
        detail: 'Device is unknown or not paired',
      });
    }
    if (record.device.status !== 'active') {
      throw new AppProblemException({
        status: HttpStatus.FORBIDDEN,
        code: ERROR_CODES.DEVICE_NOT_PAIRED,
        title: 'Device Disabled',
        detail: 'Device is disabled',
      });
    }
    if (record.merchant.status !== 'active') {
      throw new AppProblemException({
        status: HttpStatus.FORBIDDEN,
        code: ERROR_CODES.FORBIDDEN,
        title: 'Merchant Suspended',
        detail: 'Merchant account is suspended',
      });
    }
    return record;
  }

  private verifySignatureOrThrow(
    req: AuthenticatedRequest,
    sealedSecret: string,
    sig: { timestamp: string; nonce: string; signature: string },
  ): void {
    const deviceSecret = openSecret(
      sealedSecret,
      this.config.env.APP_ENCRYPTION_KEY,
      this.config.previousEncryptionKeys,
    );
    const rawBody = req.rawBody ? req.rawBody.toString('utf8') : '';
    const valid = verifyDeviceHmacSignature({
      timestamp: sig.timestamp,
      nonce: sig.nonce,
      rawBody,
      signature: sig.signature,
      deviceSecret,
    });
    if (!valid) {
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.UNAUTHORIZED,
        title: 'Invalid Signature',
        detail: 'Device HMAC signature verification failed',
      });
    }
  }
}
