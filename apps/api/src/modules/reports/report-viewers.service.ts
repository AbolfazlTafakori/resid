import crypto from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ERROR_CODES,
  PAIRING_CODE_TTL_MINUTES,
  PAIRING_LOCKOUT_FAILURES_PER_HOUR,
  PAIRING_RATE_LIMIT_PER_MIN,
} from '@resid/shared';
import { sha256Hex } from '@resid/shared/server';
import { AppConfigService } from '../../common/config/app-config.service';
import { AppProblemException } from '../../common/errors/problem.exception';
import { RedisService } from '../../common/redis/redis.service';
import { TenancyService } from '../../common/tenancy/tenancy.service';
import type { AdminAuthContext } from '../../common/types/auth.types';
import { AuditService } from '../audit/audit.service';
import { ReportViewersRepository } from './report-viewers.repository';

type Viewer = NonNullable<Awaited<ReturnType<ReportViewersRepository['create']>>>;

function serializeViewer(viewer: Viewer) {
  return {
    id: viewer.id,
    label: viewer.label,
    connected: viewer.tokenHash !== null,
    code_expires_at: viewer.codeExpiresAt?.toISOString() ?? null,
    last_seen_at: viewer.lastSeenAt?.toISOString() ?? null,
    created_at: viewer.createdAt.toISOString(),
  };
}

/** Phones that may read one shop's sales and nothing else. */
@Injectable()
export class ReportViewersService {
  constructor(
    private readonly repo: ReportViewersRepository,
    private readonly redis: RedisService,
    private readonly tenancy: TenancyService,
    private readonly audit: AuditService,
    private readonly config: AppConfigService,
  ) {}

  async list(admin: AdminAuthContext, merchantId: string) {
    await this.assertScope(admin, merchantId);
    return { items: (await this.repo.list(merchantId)).map(serializeViewer) };
  }

  async create(admin: AdminAuthContext, merchantId: string, label: string, ip: string) {
    await this.assertScope(admin, merchantId);
    const code = String(crypto.randomInt(10_000_000, 100_000_000));
    const viewer = await this.repo.create({
      merchantId,
      label,
      codeHash: sha256Hex(code),
      codeExpiresAt: new Date(Date.now() + PAIRING_CODE_TTL_MINUTES * 60_000),
      createdBy: admin.userId,
    });
    if (!viewer) throw new Error('Failed to create report viewer');
    await this.audit.log({
      actorUserId: admin.userId,
      merchantId,
      action: 'report_viewer.create',
      entity: 'report_viewer',
      entityId: viewer.id,
      before: null,
      after: { label },
      ip,
    });
    // The code is shown once and only its hash is stored.
    return {
      ...serializeViewer(viewer),
      access_code: code,
      server_url: this.config.env.PUBLIC_BASE_URL || null,
    };
  }

  async revoke(admin: AdminAuthContext, merchantId: string, id: string, ip: string) {
    await this.assertScope(admin, merchantId);
    const viewer = await this.repo.revoke(merchantId, id);
    if (!viewer) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'Report Viewer Not Found',
        detail: 'Report viewer does not exist for this merchant',
      });
    }
    await this.audit.log({
      actorUserId: admin.userId,
      merchantId,
      action: 'report_viewer.revoke',
      entity: 'report_viewer',
      entityId: id,
      before: { label: viewer.label },
      after: null,
      ip,
    });
    return { ok: true };
  }

  async connect(code: string, ip: string) {
    const scope = `report:${ip}`;
    await this.assertMayTry(scope);
    const token = `rrv_${crypto.randomBytes(32).toString('hex')}`;
    const viewer = await this.repo.exchangeCode(sha256Hex(code), sha256Hex(token));
    if (!viewer) {
      await this.redis.recordPairingFailure(scope);
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.PAIRING_CODE_UNKNOWN,
        title: 'Unknown Access Code',
        detail: 'Access code is wrong, expired or already used',
      });
    }
    return {
      viewer_id: viewer.id,
      token,
      merchant_id: viewer.merchantId,
      merchant_name: await this.repo.findShopName(viewer.merchantId),
    };
  }

  private async assertMayTry(scope: string): Promise<void> {
    const rate = await this.redis.consumeTokenBucket(`pair:${scope}`, PAIRING_RATE_LIMIT_PER_MIN);
    if (!rate.allowed) {
      throw new AppProblemException({
        status: HttpStatus.TOO_MANY_REQUESTS,
        code: ERROR_CODES.RATE_LIMITED,
        title: 'Too Many Attempts',
        detail: `Retry after ${rate.retryAfterSeconds} seconds`,
      });
    }
    if (await this.redis.isPairingLocked(scope, PAIRING_LOCKOUT_FAILURES_PER_HOUR)) {
      throw new AppProblemException({
        status: HttpStatus.TOO_MANY_REQUESTS,
        code: ERROR_CODES.PAIRING_LOCKED,
        title: 'Access Locked',
        detail: 'Too many wrong codes from this address; try again in an hour',
      });
    }
  }

  private async assertScope(admin: AdminAuthContext, merchantId: string): Promise<void> {
    await this.tenancy.resolveMerchantScope(
      merchantId,
      admin.memberships.map((m) => m.merchantId),
    );
  }
}
