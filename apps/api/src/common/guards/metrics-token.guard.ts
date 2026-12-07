import crypto from 'node:crypto';
import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { ERROR_CODES } from '@resid/shared';
import type { Request } from 'express';
import { AppConfigService } from '../config/app-config.service';
import { AppProblemException } from '../errors/problem.exception';

@Injectable()
export class MetricsTokenGuard implements CanActivate {
  constructor(private readonly config: AppConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const headerToken = req.header('x-metrics-token');
    const authHeader = req.header('authorization');
    const bearer =
      authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
    const provided = (headerToken ?? bearer ?? '').trim();
    const expected = this.config.env.METRICS_TOKEN;

    const bufA = Buffer.from(provided, 'utf8');
    const bufB = Buffer.from(expected, 'utf8');

    if (bufA.length === 0 || bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.UNAUTHORIZED,
        title: 'Unauthorized',
        detail: 'Valid internal metrics token required',
      });
    }
    return true;
  }
}
