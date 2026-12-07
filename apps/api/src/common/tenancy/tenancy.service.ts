import { HttpStatus, Injectable } from '@nestjs/common';
import { merchants } from '@resid/db';
import { ERROR_CODES } from '@resid/shared';
import { and, asc, isNull } from 'drizzle-orm';
import { AppConfigService } from '../config/app-config.service';
import { DrizzleService } from '../db/drizzle.service';
import { AppProblemException } from '../errors/problem.exception';

@Injectable()
export class TenancyService {
  private cachedSingleMerchantId: string | null = null;

  constructor(
    private readonly config: AppConfigService,
    private readonly drizzle: DrizzleService,
  ) {}

  get isSingleTenant(): boolean {
    return this.config.isSingleTenant;
  }

  async getSingleTenantMerchantId(): Promise<string> {
    if (this.config.env.SINGLE_TENANT_MERCHANT_ID) {
      return this.config.env.SINGLE_TENANT_MERCHANT_ID;
    }
    if (this.cachedSingleMerchantId) {
      return this.cachedSingleMerchantId;
    }
    const rows = await this.drizzle.db
      .select({ id: merchants.id })
      .from(merchants)
      .where(and(isNull(merchants.deletedAt)))
      .orderBy(asc(merchants.createdAt))
      .limit(1);
    const first = rows[0];
    if (!first) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Single-tenant merchant not configured',
        detail: 'No active merchant found for single-tenant mode',
      });
    }
    this.cachedSingleMerchantId = first.id;
    return first.id;
  }

  async resolveMerchantScope(
    requestedMerchantId: string | undefined,
    allowedMerchantIds: string[],
  ): Promise<string | undefined> {
    if (this.isSingleTenant) {
      const singleId = await this.getSingleTenantMerchantId();
      if (requestedMerchantId && requestedMerchantId !== singleId) {
        throw new AppProblemException({
          status: HttpStatus.FORBIDDEN,
          code: ERROR_CODES.FORBIDDEN,
          title: 'Forbidden',
          detail: 'Single-tenant mode restricts access to the configured merchant',
        });
      }
      return singleId;
    }

    if (requestedMerchantId) {
      if (!allowedMerchantIds.includes(requestedMerchantId)) {
        throw new AppProblemException({
          status: HttpStatus.FORBIDDEN,
          code: ERROR_CODES.FORBIDDEN,
          title: 'Forbidden',
          detail: 'You do not have access to this merchant',
        });
      }
      return requestedMerchantId;
    }

    return undefined;
  }
}
