import { Injectable } from '@nestjs/common';
import { getRequestContext } from '../../common/logger/request-context';
import { TenancyService } from '../../common/tenancy/tenancy.service';
import type { AdminAuthContext } from '../../common/types/auth.types';
import type { AuditQueryInput } from './audit.dto';
import { AuditRepository, type InsertAuditEntry } from './audit.repository';

@Injectable()
export class AuditService {
  constructor(
    private readonly repo: AuditRepository,
    private readonly tenancy: TenancyService,
  ) {}

  async log(entry: InsertAuditEntry): Promise<void> {
    const reqCtx = getRequestContext();
    await this.repo.insert({
      ...entry,
      ip: entry.ip ?? reqCtx?.ip ?? null,
      userAgent: entry.userAgent ?? reqCtx?.userAgent ?? null,
    });
  }

  async list(admin: AdminAuthContext, query: AuditQueryInput) {
    const allowedMerchantIds = admin.memberships.map((m) => m.merchantId);
    const scopedMerchantId = await this.tenancy.resolveMerchantScope(
      query.merchant_id,
      allowedMerchantIds,
    );

    if (allowedMerchantIds.length === 0 && !this.tenancy.isSingleTenant) {
      return { items: [], total: 0, page: query.page, limit: query.limit };
    }

    const result = await this.repo.findPaginated({
      allowedMerchantIds,
      merchantId: scopedMerchantId,
      actorUserId: query.actor_user_id,
      entity: query.entity,
      action: query.action,
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
      page: query.page,
      limit: query.limit,
      exportAll: query.export === 'csv',
    });

    return {
      items: result.items,
      total: result.total,
      page: query.page,
      limit: query.limit,
    };
  }
}
