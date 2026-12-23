import { type CanActivate, type ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { DEFAULT_RATE_LIMIT_PER_MIN, ERROR_CODES } from '@resid/shared';
import { sha256Hex } from '@resid/shared/server';
import type { Response } from 'express';
import { AppProblemException } from '../../common/errors/problem.exception';
import { enforceRateLimitBucket } from '../../common/guards/hmac-guard.helper';
import { RedisService } from '../../common/redis/redis.service';
import type { AuthenticatedRequest } from '../../common/types/auth.types';
import { ReportViewersRepository } from './report-viewers.repository';

/** Lets a connected phone read the sales of the one shop its token was issued for. */
@Injectable()
export class ReportViewerGuard implements CanActivate {
  constructor(
    private readonly repo: ReportViewersRepository,
    private readonly redis: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const req = http.getRequest<AuthenticatedRequest>();
    const token = /^Bearer (rrv_[0-9a-f]{64})$/.exec(req.header('authorization') ?? '')?.[1];
    const found = token ? await this.repo.findByToken(sha256Hex(token)) : null;
    if (!found) {
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.UNAUTHORIZED,
        title: 'Unauthorized',
        detail: 'Report access is unknown or has been revoked',
      });
    }
    if (found.merchant.status !== 'active') {
      throw new AppProblemException({
        status: HttpStatus.FORBIDDEN,
        code: ERROR_CODES.FORBIDDEN,
        title: 'Merchant Suspended',
        detail: 'Merchant account is suspended',
      });
    }
    await enforceRateLimitBucket({
      redis: this.redis,
      res: http.getResponse<Response>(),
      bucketKey: `report-viewer:${found.viewer.id}`,
      limitPerMin: DEFAULT_RATE_LIMIT_PER_MIN,
      detailPrefix: 'Report rate limit exceeded',
    });
    await this.repo.touch(found.viewer.id);
    req.merchantScopeId = found.merchant.id;
    return true;
  }
}
