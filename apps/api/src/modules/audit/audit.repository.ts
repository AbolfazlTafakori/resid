import { Injectable } from '@nestjs/common';
import { auditLog } from '@resid/db';
import { and, count, desc, eq, gte, inArray, lte, type SQL } from 'drizzle-orm';
import { DrizzleService } from '../../common/db/drizzle.service';
import { executePaginatedQuery } from '../../common/db/pagination.util';

export interface InsertAuditEntry {
  actorUserId: string | null;
  merchantId: string | null;
  action: string;
  entity: string;
  entityId: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  ip: string | null;
  userAgent?: string | null;
}

interface FindAuditParams {
  allowedMerchantIds: string[];
  merchantId?: string;
  actorUserId?: string;
  entity?: string;
  action?: string;
  from?: Date;
  to?: Date;
  page: number;
  limit: number;
  exportAll?: boolean;
}

@Injectable()
export class AuditRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  async insert(entry: InsertAuditEntry): Promise<void> {
    await this.drizzle.db.insert(auditLog).values({
      actorUserId: entry.actorUserId,
      merchantId: entry.merchantId,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId,
      before: entry.before,
      after: entry.after,
      ip: entry.ip,
      userAgent: entry.userAgent ?? null,
    });
  }

  async findPaginated(params: FindAuditParams) {
    const conditions: SQL[] = [];

    if (params.merchantId) {
      conditions.push(eq(auditLog.merchantId, params.merchantId));
    } else if (params.allowedMerchantIds.length > 0) {
      conditions.push(inArray(auditLog.merchantId, params.allowedMerchantIds));
    }

    if (params.actorUserId) {
      conditions.push(eq(auditLog.actorUserId, params.actorUserId));
    }
    if (params.entity) {
      conditions.push(eq(auditLog.entity, params.entity));
    }
    if (params.action) {
      conditions.push(eq(auditLog.action, params.action));
    }
    if (params.from) {
      conditions.push(gte(auditLog.createdAt, params.from));
    }
    if (params.to) {
      conditions.push(lte(auditLog.createdAt, params.to));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    return executePaginatedQuery({
      page: params.page,
      limit: params.limit,
      exportAll: params.exportAll,
      runTotal: () => this.drizzle.db.select({ count: count() }).from(auditLog).where(whereClause),
      runRows: (offset, limit) =>
        this.drizzle.db
          .select()
          .from(auditLog)
          .where(whereClause)
          .orderBy(desc(auditLog.createdAt))
          .limit(limit)
          .offset(offset),
    });
  }
}
