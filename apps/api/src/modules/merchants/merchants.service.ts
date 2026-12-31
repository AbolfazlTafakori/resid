import crypto from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type CreateMerchantInput,
  DEFAULT_ALLOWED_NOTIFICATION_PACKAGES,
  ERROR_CODES,
  type MerchantSettings,
  type UpdateMerchantInput,
} from '@resid/shared';
import { sealSecret } from '@resid/shared/server';
import { AppConfigService } from '../../common/config/app-config.service';
import { AppProblemException } from '../../common/errors/problem.exception';
import { TenancyService } from '../../common/tenancy/tenancy.service';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { AuditService } from '../audit/audit.service';
import type { MerchantsQueryInput } from './merchants.dto';
import { MerchantsRepository } from './merchants.repository';

function sanitizeMerchant(row: {
  id: string;
  name: string;
  slug: string;
  status: 'active' | 'suspended';
  planId?: string | null;
  webhookUrl: string | null;
  webhookSecret: string | null;
  settings: MerchantSettings;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    status: row.status,
    plan_id: row.planId ?? null,
    webhook_url: row.webhookUrl,
    has_webhook_secret: Boolean(row.webhookSecret),
    settings: row.settings,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class MerchantsService {
  constructor(
    private readonly repo: MerchantsRepository,
    private readonly config: AppConfigService,
    private readonly tenancy: TenancyService,
    private readonly audit: AuditService,
  ) {}

  async list(admin: AdminAuthContext, query: MerchantsQueryInput) {
    const allowedMerchantIds = admin.memberships.map((m) => m.merchantId);
    const singleTenantMerchantId = this.tenancy.isSingleTenant
      ? await this.tenancy.getSingleTenantMerchantId()
      : undefined;

    const result = await this.repo.findPaginated({
      allowedMerchantIds,
      singleTenantMerchantId,
      status: query.status,
      search: query.search,
      page: query.page,
      limit: query.limit,
      exportAll: query.export === 'csv',
    });

    return {
      items: result.items.map(sanitizeMerchant),
      total: result.total,
      page: query.page,
      limit: query.limit,
    };
  }

  async getOne(admin: AdminAuthContext, merchantId: string) {
    await this.assertMembership(admin, merchantId);
    const merchant = await this.repo.findById(merchantId);
    if (!merchant) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Merchant Not Found',
        detail: 'Merchant does not exist',
      });
    }
    return sanitizeMerchant(merchant);
  }

  async create(admin: AdminAuthContext, input: CreateMerchantInput, ip: string) {
    if (this.tenancy.isSingleTenant) {
      throw new AppProblemException({
        status: HttpStatus.FORBIDDEN,
        code: ERROR_CODES.FORBIDDEN,
        title: 'Single-Tenant Mode',
        detail: 'Creating additional merchants is disabled in single-tenant mode',
      });
    }

    const existing = await this.repo.findBySlug(input.slug);
    if (existing) {
      throw new AppProblemException({
        status: HttpStatus.CONFLICT,
        code: ERROR_CODES.CONFLICT,
        title: 'Duplicate Merchant Slug',
        detail: `Merchant slug "${input.slug}" already exists`,
      });
    }

    const rawWebhookSecret = `rwh_${crypto.randomBytes(24).toString('hex')}`;
    const sealedWebhookSecret = sealSecret(rawWebhookSecret, this.config.env.APP_ENCRYPTION_KEY);

    const settings: MerchantSettings = {
      rateLimitPerMin: input.settings?.rateLimitPerMin ?? 60,
      orderTtlMinutes: input.settings?.orderTtlMinutes ?? 15,
      cooldownMinutes: input.settings?.cooldownMinutes ?? 45,
      allowedNotificationPackages: input.settings?.allowedNotificationPackages ?? [
        ...DEFAULT_ALLOWED_NOTIFICATION_PACKAGES,
      ],
    };

    const merchant = await this.repo.createWithOwner({
      name: input.name,
      slug: input.slug,
      webhookUrl: input.webhook_url ?? null,
      sealedWebhookSecret,
      settings,
      ownerUserId: admin.userId,
    });

    await this.audit.log({
      actorUserId: admin.userId,
      merchantId: merchant.id,
      action: 'merchant.create',
      entity: 'merchant',
      entityId: merchant.id,
      before: null,
      after: sanitizeMerchant(merchant),
      ip,
    });

    return {
      ...sanitizeMerchant(merchant),
      webhook_secret: rawWebhookSecret,
    };
  }

  async update(
    admin: AdminAuthContext,
    merchantId: string,
    input: UpdateMerchantInput,
    ip: string,
  ) {
    await this.assertMembership(admin, merchantId);
    const before = await this.repo.findById(merchantId);
    if (!before) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Merchant Not Found',
        detail: 'Merchant does not exist',
      });
    }

    let rawNewSecret: string | undefined;
    let sealedNewSecret: string | undefined;
    if (input.rotate_webhook_secret) {
      rawNewSecret = `rwh_${crypto.randomBytes(24).toString('hex')}`;
      sealedNewSecret = sealSecret(rawNewSecret, this.config.env.APP_ENCRYPTION_KEY);
    }

    const mergedSettings = input.settings ? { ...before.settings, ...input.settings } : undefined;

    const updated = await this.repo.updateById(merchantId, {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.webhook_url !== undefined ? { webhookUrl: input.webhook_url } : {}),
      ...(sealedNewSecret !== undefined ? { webhookSecret: sealedNewSecret } : {}),
      ...(mergedSettings !== undefined ? { settings: mergedSettings } : {}),
    });

    if (!updated) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Merchant Not Found',
        detail: 'Merchant does not exist',
      });
    }

    await this.audit.log({
      actorUserId: admin.userId,
      merchantId,
      action: 'merchant.update',
      entity: 'merchant',
      entityId: merchantId,
      before: sanitizeMerchant(before),
      after: sanitizeMerchant(updated),
      ip,
    });

    return {
      ...sanitizeMerchant(updated),
      ...(rawNewSecret ? { webhook_secret: rawNewSecret } : {}),
    };
  }

  async setStatus(
    admin: AdminAuthContext,
    merchantId: string,
    status: 'active' | 'suspended',
    ip: string,
  ) {
    return this.update(admin, merchantId, { status }, ip);
  }

  async remove(admin: AdminAuthContext, merchantId: string, ip: string) {
    await this.assertMembership(admin, merchantId);
    const before = await this.repo.findById(merchantId);
    if (!before) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Merchant Not Found',
        detail: 'Merchant does not exist',
      });
    }

    const deleted = await this.repo.softDeleteById(merchantId);
    if (!deleted) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Merchant Not Found',
        detail: 'Merchant does not exist',
      });
    }

    await this.audit.log({
      actorUserId: admin.userId,
      merchantId,
      action: 'merchant.delete',
      entity: 'merchant',
      entityId: merchantId,
      before: sanitizeMerchant(before),
      after: { deleted_at: new Date().toISOString(), status: 'suspended' },
      ip,
    });

    return { ok: true };
  }

  private async assertMembership(admin: AdminAuthContext, merchantId: string): Promise<void> {
    await this.tenancy.resolveMerchantScope(
      merchantId,
      admin.memberships.map((m) => m.merchantId),
    );
  }
}
