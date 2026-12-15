import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Injectable,
  Optional,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { merchants, merchantUsers, users } from '@resid/db';
import { ERROR_CODES } from '@resid/shared';
import { and, eq, isNull } from 'drizzle-orm';
import jwt from 'jsonwebtoken';
import { AppConfigService } from '../config/app-config.service';
import { DrizzleService } from '../db/drizzle.service';
import { ALLOW_PENDING_SECURITY_KEY } from '../decorators/auth.decorators';
import { AppProblemException } from '../errors/problem.exception';
import { patchRequestContext } from '../logger/request-context';
import { RedisService } from '../redis/redis.service';
import type { AuthenticatedRequest } from '../types/auth.types';

interface AccessJwtPayload {
  sub: string;
  email: string;
  typ: 'access';
  iatMs: number;
}

@Injectable()
export class AdminJwtGuard implements CanActivate {
  constructor(
    private readonly config: AppConfigService,
    private readonly drizzle: DrizzleService,
    private readonly reflector: Reflector,
    @Optional() private readonly redis?: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = this.extractToken(req);
    const payload = this.verifyAccessJwt(token);
    await this.assertNotRevoked(payload);
    const user = await this.loadActiveUser(payload.sub);
    this.assertSecuritySetupComplete(context, user);

    const memberships = await this.drizzle.db
      .select({
        merchantId: merchantUsers.merchantId,
        role: merchantUsers.role,
        merchantStatus: merchants.status,
      })
      .from(merchantUsers)
      .innerJoin(merchants, eq(merchantUsers.merchantId, merchants.id))
      .where(and(eq(merchantUsers.userId, user.id), isNull(merchants.deletedAt)));

    req.adminAuth = {
      userId: user.id,
      email: user.email,
      role: user.role,
      mustChangePassword: user.mustChangePassword,
      totpRequired: user.totpRequired,
      totpEnabled: Boolean(user.totpSecret),
      memberships: memberships.map((m) => ({
        merchantId: m.merchantId,
        role: m.role,
        merchantStatus: m.merchantStatus,
      })),
    };
    patchRequestContext({ userId: user.id });
    return true;
  }

  private extractToken(req: AuthenticatedRequest): string {
    const authHeader = req.header('authorization');
    const bearerToken =
      authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
    const token = bearerToken ?? req.cookies['resid_access_token'];
    if (!token) {
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.UNAUTHORIZED,
        title: 'Unauthorized',
        detail: 'Missing admin session token',
      });
    }
    return token;
  }

  private verifyAccessJwt(token: string): AccessJwtPayload {
    try {
      const decoded = jwt.verify(token, this.config.env.JWT_SECRET, { algorithms: ['HS256'] });
      if (
        typeof decoded !== 'object' ||
        typeof decoded.sub !== 'string' ||
        typeof decoded.email !== 'string' ||
        decoded.typ !== 'access'
      ) {
        throw new Error('Malformed token');
      }
      const iatMs = typeof decoded.iat === 'number' ? decoded.iat * 1000 : Date.now();
      return { sub: decoded.sub, email: decoded.email, typ: 'access', iatMs };
    } catch {
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.UNAUTHORIZED,
        title: 'Unauthorized',
        detail: 'Invalid or expired admin session token',
      });
    }
  }

  private async assertNotRevoked(payload: AccessJwtPayload): Promise<void> {
    if (!this.redis) return;
    const revokedBeforeMs = await this.redis.getUserRevokedBeforeMs(payload.sub);
    if (revokedBeforeMs > 0 && payload.iatMs <= revokedBeforeMs) {
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.UNAUTHORIZED,
        title: 'Session Revoked',
        detail: 'Admin session has been revoked; please sign in again',
      });
    }
  }

  private async loadActiveUser(userId: string) {
    const rows = await this.drizzle.db.select().from(users).where(eq(users.id, userId)).limit(1);
    const user = rows[0];
    if (!user || user.status !== 'active') {
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.UNAUTHORIZED,
        title: 'Unauthorized',
        detail: 'User account is disabled or missing',
      });
    }
    return user;
  }

  private assertSecuritySetupComplete(
    context: ExecutionContext,
    user: typeof users.$inferSelect,
  ): void {
    const allowPending = this.reflector.getAllAndOverride<boolean | undefined>(
      ALLOW_PENDING_SECURITY_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (allowPending) return;

    if (user.mustChangePassword) {
      throw new AppProblemException({
        status: HttpStatus.FORBIDDEN,
        code: ERROR_CODES.PASSWORD_CHANGE_REQUIRED,
        title: 'Password Change Required',
        detail: 'You must change your initial password before accessing admin endpoints',
      });
    }
    if (user.totpRequired && !user.totpSecret) {
      throw new AppProblemException({
        status: HttpStatus.FORBIDDEN,
        code: ERROR_CODES.TOTP_ENROLLMENT_REQUIRED,
        title: 'TOTP Enrollment Required',
        detail: 'Two-factor authentication (TOTP) enrollment is required before proceeding',
      });
    }
  }
}
