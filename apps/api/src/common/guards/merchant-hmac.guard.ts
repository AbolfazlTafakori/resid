import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { apiKeys, merchants } from '@resid/db';
import { DEFAULT_RATE_LIMIT_PER_MIN, ERROR_CODES } from '@resid/shared';
import { openSecret } from '@resid/shared/server';
import { and, eq, isNull } from 'drizzle-orm';
import type { Response } from 'express';
import { AppConfigService } from '../config/app-config.service';
import { DrizzleService } from '../db/drizzle.service';
import { SCOPES_METADATA_KEY } from '../decorators/auth.decorators';
import { AppProblemException } from '../errors/problem.exception';
import { parseAndValidateTimestamp, verifyMerchantHmacSignature } from '../hmac/hmac.util';
import { patchRequestContext } from '../logger/request-context';
import { RedisService } from '../redis/redis.service';
import type { AuthenticatedRequest } from '../types/auth.types';
import { enforceRateLimitBucket, readMerchantHmacHeaders } from './hmac-guard.helper';

@Injectable()
export class MerchantHmacGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly drizzle: DrizzleService,
    private readonly redis: RedisService,
    private readonly config: AppConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const req = http.getRequest<AuthenticatedRequest>();
    const res = http.getResponse<Response>();

    const headers = readMerchantHmacHeaders(req);
    const tsCheck = parseAndValidateTimestamp(headers?.rawTimestamp);
    if (!headers || !tsCheck.ok) {
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.UNAUTHORIZED,
        title: 'Unauthorized',
        detail: !tsCheck.ok ? tsCheck.reason : 'Missing X-Api-Id or X-Signature headers',
      });
    }

    const { apiKey, merchant } = await this.loadActiveKeyAndMerchant(headers.apiId);
    this.verifySignatureOrThrow(req, apiKey.keySecretHash, tsCheck.timestampStr, headers.signature);
    // Replay protection: when the client sends a unique X-Nonce (first-party SDKs do), reject any
    // reuse within the window. The merchant signature covers only timestamp+body, so it is not
    // itself unique per request; enforcing a signature-based key would wrongly block legitimate
    // same-second requests. Clients without a nonce fall back to the ±300s timestamp window.
    if (headers.nonce) {
      const fresh = await this.redis.acquireNonce(`merchant:${apiKey.id}`, headers.nonce, 360);
      if (!fresh) {
        throw new AppProblemException({
          status: HttpStatus.UNAUTHORIZED,
          code: ERROR_CODES.UNAUTHORIZED,
          title: 'Replay Detected',
          detail: 'Merchant request nonce already used within replay window',
        });
      }
    }
    this.assertScopes(context, apiKey.scopes);

    const rateLimit = merchant.settings.rateLimitPerMin ?? DEFAULT_RATE_LIMIT_PER_MIN;
    await enforceRateLimitBucket({
      redis: this.redis,
      res,
      bucketKey: apiKey.keyId,
      limitPerMin: rateLimit,
      detailPrefix: 'API key rate limit exceeded',
    });

    req.merchantAuth = {
      merchantId: merchant.id,
      apiKeyId: apiKey.id,
      keyId: apiKey.keyId,
      scopes: apiKey.scopes,
      settings: merchant.settings,
    };
    patchRequestContext({ merchantId: merchant.id });
    this.touchLastUsedAsync(apiKey.id);
    return true;
  }

  private async loadActiveKeyAndMerchant(apiId: string) {
    const rows = await this.drizzle.db
      .select({ apiKey: apiKeys, merchant: merchants })
      .from(apiKeys)
      .innerJoin(merchants, eq(apiKeys.merchantId, merchants.id))
      .where(and(eq(apiKeys.keyId, apiId), isNull(merchants.deletedAt)))
      .limit(1);

    const record = rows[0];
    if (!record) {
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.UNAUTHORIZED,
        title: 'Unauthorized',
        detail: 'Invalid API key',
      });
    }
    const { apiKey, merchant } = record;
    const now = new Date();
    if (apiKey.revokedAt !== null || (apiKey.expiresAt !== null && apiKey.expiresAt <= now)) {
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.UNAUTHORIZED,
        title: 'Unauthorized',
        detail: 'API key revoked or expired',
      });
    }
    if (merchant.status !== 'active') {
      throw new AppProblemException({
        status: HttpStatus.FORBIDDEN,
        code: ERROR_CODES.FORBIDDEN,
        title: 'Merchant Suspended',
        detail: 'Merchant account is suspended',
      });
    }
    const singleTenantId = this.config.env.SINGLE_TENANT_MERCHANT_ID;
    if (this.config.isSingleTenant && singleTenantId && merchant.id !== singleTenantId) {
      throw new AppProblemException({
        status: HttpStatus.FORBIDDEN,
        code: ERROR_CODES.FORBIDDEN,
        title: 'Forbidden',
        detail: 'Single-tenant configuration mismatch',
      });
    }
    return record;
  }

  private verifySignatureOrThrow(
    req: AuthenticatedRequest,
    sealedSecret: string,
    timestamp: string,
    signature: string,
  ): void {
    const keySecret = openSecret(
      sealedSecret,
      this.config.env.APP_ENCRYPTION_KEY,
      this.config.previousEncryptionKeys,
    );
    const rawBody = req.rawBody ? req.rawBody.toString('utf8') : '';
    const valid = verifyMerchantHmacSignature({ rawBody, timestamp, signature, keySecret });
    if (!valid) {
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.UNAUTHORIZED,
        title: 'Unauthorized',
        detail: 'Invalid merchant HMAC signature',
      });
    }
  }

  private hasScope(grantedScopes: string[], requiredScope: string): boolean {
    if (grantedScopes.includes('*') || grantedScopes.includes(requiredScope)) {
      return true;
    }
    if (
      (requiredScope === 'payment_links:write' || requiredScope === 'webhooks:manage') &&
      grantedScopes.includes('orders:write')
    ) {
      return true;
    }
    return false;
  }

  private assertScopes(context: ExecutionContext, grantedScopes: string[]): void {
    const required =
      this.reflector.getAllAndOverride<string[] | undefined>(SCOPES_METADATA_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? [];
    for (const scope of required) {
      if (!this.hasScope(grantedScopes, scope)) {
        throw new AppProblemException({
          status: HttpStatus.FORBIDDEN,
          code: ERROR_CODES.FORBIDDEN,
          title: 'Insufficient Scope',
          detail: `API key lacks required scope: ${scope}`,
        });
      }
    }
  }

  private touchLastUsedAsync(apiKeyId: string): void {
    const now = new Date();
    void this.drizzle.db
      .update(apiKeys)
      .set({ lastUsedAt: now, updatedAt: now })
      .where(eq(apiKeys.id, apiKeyId))
      .catch(() => undefined);
  }
}
