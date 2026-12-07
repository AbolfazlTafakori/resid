import crypto from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { type CreateApiKeyInput, ERROR_CODES } from '@resid/shared';
import { sealSecret } from '@resid/shared/server';
import { AppConfigService } from '../../common/config/app-config.service';
import { AppProblemException } from '../../common/errors/problem.exception';
import { TenancyService } from '../../common/tenancy/tenancy.service';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { AuditService } from '../audit/audit.service';
import { ApiKeysRepository } from './api-keys.repository';

function sanitizeKey(row: {
  id: string;
  merchantId: string;
  keyId: string;
  scopes: string[];
  lastUsedAt: Date | null;
  revokedAt: Date | null;
  expiresAt: Date | null;
  createdAt: Date;
}) {
  return {
    id: row.id,
    merchant_id: row.merchantId,
    key_id: row.keyId,
    scopes: row.scopes,
    last_used_at: row.lastUsedAt?.toISOString() ?? null,
    revoked_at: row.revokedAt?.toISOString() ?? null,
    expires_at: row.expiresAt?.toISOString() ?? null,
    created_at: row.createdAt.toISOString(),
  };
}

@Injectable()
export class ApiKeysService {
  constructor(
    private readonly repo: ApiKeysRepository,
    private readonly config: AppConfigService,
    private readonly tenancy: TenancyService,
    private readonly audit: AuditService,
  ) {}

  async list(admin: AdminAuthContext, merchantId: string) {
    await this.assertScope(admin, merchantId);
    const items = await this.repo.listByMerchant(merchantId);
    return { items: items.map(sanitizeKey) };
  }

  async issue(
    admin: AdminAuthContext,
    merchantId: string,
    input: CreateApiKeyInput,
    ip: string,
  ) {
    await this.assertScope(admin, merchantId);
    const keyId = `rk_${crypto.randomBytes(10).toString('hex')}`;
    const keySecret = `rsk_${crypto.randomBytes(24).toString('hex')}`;
    const sealed = sealSecret(keySecret, this.config.env.APP_ENCRYPTION_KEY);

    const created = await this.repo.create({
      merchantId,
      keyId,
      keySecretHash: sealed,
      scopes: input.scopes,
      expiresAt: input.expires_at ? new Date(input.expires_at) : null,
    });

    if (!created) {
      throw new Error('Failed to issue API key');
    }

    await this.audit.log({
      actorUserId: admin.userId,
      merchantId,
      action: 'api_key.issue',
      entity: 'api_key',
      entityId: created.id,
      before: null,
      after: sanitizeKey(created),
      ip,
    });

    return {
      ...sanitizeKey(created),
      key_secret: keySecret,
    };
  }

  private async requireExistingKey(admin: AdminAuthContext, merchantId: string, id: string) {
    await this.assertScope(admin, merchantId);
    const existing = await this.repo.findById(merchantId, id);
    if (!existing) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'API Key Not Found',
        detail: 'API key does not exist for this merchant',
      });
    }
    return existing;
  }

  private async mintKeyPair(
    merchantId: string,
    scopes: string[],
    expiresAt: Date | null,
    errorMsg: string,
  ) {
    const keyId = `rk_${crypto.randomBytes(10).toString('hex')}`;
    const keySecret = `rsk_${crypto.randomBytes(24).toString('hex')}`;
    const sealed = sealSecret(keySecret, this.config.env.APP_ENCRYPTION_KEY);
    const created = await this.repo.create({
      merchantId,
      keyId,
      keySecretHash: sealed,
      scopes,
      expiresAt,
    });
    if (!created) throw new Error(errorMsg);
    return { created, keySecret };
  }

  async rotate(admin: AdminAuthContext, merchantId: string, id: string, ip: string) {
    const existing = await this.requireExistingKey(admin, merchantId, id);
    await this.repo.revoke(merchantId, id, new Date());

    const { created, keySecret } = await this.mintKeyPair(
      merchantId,
      existing.scopes,
      existing.expiresAt,
      'Failed to rotate API key',
    );

    await this.audit.log({
      actorUserId: admin.userId,
      merchantId,
      action: 'api_key.rotate',
      entity: 'api_key',
      entityId: created.id,
      before: sanitizeKey(existing),
      after: sanitizeKey(created),
      ip,
    });

    return {
      ...sanitizeKey(created),
      key_secret: keySecret,
    };
  }

  async revoke(admin: AdminAuthContext, merchantId: string, id: string, ip: string) {
    const existing = await this.requireExistingKey(admin, merchantId, id);

    const updated = await this.repo.revoke(merchantId, id, new Date());
    await this.audit.log({
      actorUserId: admin.userId,
      merchantId,
      action: 'api_key.revoke',
      entity: 'api_key',
      entityId: id,
      before: sanitizeKey(existing),
      after: updated ? sanitizeKey(updated) : null,
      ip,
    });

    return updated ? sanitizeKey(updated) : sanitizeKey(existing);
  }

  private async assertScope(admin: AdminAuthContext, merchantId: string): Promise<void> {
    await this.tenancy.resolveMerchantScope(
      merchantId,
      admin.memberships.map((m) => m.merchantId),
    );
  }
}
