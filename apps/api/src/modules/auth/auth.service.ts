import crypto from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { type ChangePasswordInput, ERROR_CODES, type LoginInput, type UserRole } from '@resid/shared';
import { hashPassword, openSecret, sealSecret, verifyPassword } from '@resid/shared/server';
import jwt from 'jsonwebtoken';
import QRCode from 'qrcode';
import { AppConfigService } from '../../common/config/app-config.service';
import { AppProblemException } from '../../common/errors/problem.exception';
import { RedisService } from '../../common/redis/redis.service';
import { AuditService } from '../audit/audit.service';
import { AuthRepository } from './auth.repository';
import { buildOtpAuthUri, generateTotpSecret, verifyTotpCode } from './totp.util';

interface RefreshPayload {
  sub: string;
  email: string;
  typ: 'refresh';
  rememberMe: boolean;
  fid?: string;
  jti?: string;
  iatMs: number;
}

const LOGIN_RATE_LIMIT_PER_MIN = 10;
const TOTP_RATE_LIMIT_PER_MIN = 5;
const TOTP_LOCKOUT_FAILURES = 10;
const TOTP_LOCKOUT_SECONDS = 900;

@Injectable()
export class AuthService {
  constructor(
    private readonly repo: AuthRepository,
    private readonly config: AppConfigService,
    private readonly redis: RedisService,
    private readonly audit: AuditService,
  ) {}

  private serializeAuthResponse(
    user: {
      id: string;
      email: string;
      role?: UserRole;
      totpSecret: string | null;
      mustChangePassword: boolean;
      totpRequired: boolean;
    },
    tokens: { access_token: string; refresh_token: string },
    rememberMe: boolean,
    memberships: Awaited<ReturnType<AuthRepository['findMembershipsByUserId']>>,
  ) {
    return {
      ...tokens,
      remember_me: rememberMe,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        totp_enabled: Boolean(user.totpSecret),
        must_change_password: user.mustChangePassword,
        totp_required: user.totpRequired,
      },
      requires_security_setup:
        user.mustChangePassword || (user.totpRequired && !user.totpSecret),
      memberships,
    };
  }

  private async enforceRateBucket(bucketKey: string, limitPerMin: number, title: string): Promise<void> {
    const rl = await this.redis.consumeTokenBucket(bucketKey, limitPerMin);
    if (!rl.allowed) {
      throw new AppProblemException({
        status: HttpStatus.TOO_MANY_REQUESTS,
        code: ERROR_CODES.RATE_LIMITED,
        title,
        detail: `Too many authentication attempts. Retry after ${rl.retryAfterSeconds} seconds.`,
      });
    }
  }

  private async enforceTotpLimits(userId: string, ip: string): Promise<void> {
    await this.enforceRateBucket(`totp:user:${userId}`, TOTP_RATE_LIMIT_PER_MIN, 'Too Many TOTP Attempts');
    await this.enforceRateBucket(`totp:ip:${ip}`, TOTP_RATE_LIMIT_PER_MIN, 'Too Many TOTP Attempts');
    const fails = await this.redis.getFailureCount('totp', userId);
    if (fails >= TOTP_LOCKOUT_FAILURES) {
      throw new AppProblemException({
        status: HttpStatus.TOO_MANY_REQUESTS,
        code: ERROR_CODES.RATE_LIMITED,
        title: 'TOTP Temporarily Locked',
        detail: 'Too many failed TOTP attempts; try again in 15 minutes',
      });
    }
  }

  private async verifyLoginPassword(
    input: LoginInput,
    ip: string,
    userAgent: string,
  ) {
    const user = await this.repo.findUserByEmail(input.email);
    if (user && user.status === 'active' && verifyPassword(input.password, user.passwordHash)) {
      return user;
    }
    const reason = !user ? 'unknown_email' : user.status !== 'active' ? 'inactive_user' : 'invalid_password';
    await this.audit.log({
      actorUserId: user?.id ?? null,
      merchantId: null,
      action: 'auth.login_failed',
      entity: 'user',
      entityId: user?.id ?? input.email,
      before: null,
      after: { email: input.email, reason, user_agent: userAgent },
      ip,
      userAgent,
    });
    throw new AppProblemException({
      status: HttpStatus.UNAUTHORIZED,
      code: ERROR_CODES.UNAUTHORIZED,
      title: 'Invalid Credentials',
      detail: 'Invalid email or password',
    });
  }

  private async verifyLoginTotp(
    user: { id: string; email: string; totpSecret: string },
    totpCode: string | undefined,
    ip: string,
    userAgent: string,
  ): Promise<void> {
    if (!totpCode) {
      await this.audit.log({
        actorUserId: user.id,
        merchantId: null,
        action: 'auth.login_failed',
        entity: 'user',
        entityId: user.id,
        before: null,
        after: { email: user.email, reason: 'totp_required', user_agent: userAgent },
        ip,
        userAgent,
      });
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.UNAUTHORIZED,
        title: 'TOTP Required',
        detail: 'TOTP_REQUIRED: 6-digit authenticator code is required',
      });
    }
    await this.enforceTotpLimits(user.id, ip);
    const rawSecret = openSecret(
      user.totpSecret,
      this.config.env.APP_ENCRYPTION_KEY,
      this.config.previousEncryptionKeys,
    );
    if (!verifyTotpCode(rawSecret, totpCode)) {
      await this.redis.incrementFailureCounter('totp', user.id, TOTP_LOCKOUT_SECONDS);
      await this.audit.log({
        actorUserId: user.id,
        merchantId: null,
        action: 'auth.login_failed',
        entity: 'user',
        entityId: user.id,
        before: null,
        after: { email: user.email, reason: 'invalid_totp', user_agent: userAgent },
        ip,
        userAgent,
      });
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.UNAUTHORIZED,
        title: 'Invalid TOTP Code',
        detail: 'Authenticator code is invalid or expired',
      });
    }
    await this.redis.clearFailureCounter('totp', user.id);
  }

  async login(input: LoginInput, ip: string, userAgent = '') {
    await this.enforceRateBucket(`login:ip:${ip}`, LOGIN_RATE_LIMIT_PER_MIN, 'Too Many Login Attempts');
    await this.enforceRateBucket(
      `login:email:${input.email.toLowerCase()}`,
      LOGIN_RATE_LIMIT_PER_MIN,
      'Too Many Login Attempts',
    );

    const user = await this.verifyLoginPassword(input, ip, userAgent);
    if (user.totpSecret) {
      await this.verifyLoginTotp({ id: user.id, email: user.email, totpSecret: user.totpSecret }, input.totp_code, ip, userAgent);
    }

    const memberships = await this.repo.findMembershipsByUserId(user.id);
    if (user.role === 'merchant' && !memberships.some((m) => m.merchantStatus === 'active')) {
      throw new AppProblemException({
        status: HttpStatus.FORBIDDEN,
        code: ERROR_CODES.FORBIDDEN,
        title: 'Merchant Account Suspended',
        detail: 'No active merchant binding exists for this account',
      });
    }
    const rememberMe = input.remember_me;
    const familyId = crypto.randomUUID();
    const tokens = await this.issueTokens(user.id, user.email, rememberMe, familyId);

    await this.audit.log({
      actorUserId: user.id,
      merchantId: memberships[0]?.merchantId ?? null,
      action: 'auth.login',
      entity: 'user',
      entityId: user.id,
      before: null,
      after: { email: user.email, remember_me: rememberMe, user_agent: userAgent },
      ip,
      userAgent,
    });

    return this.serializeAuthResponse(user, tokens, rememberMe, memberships);
  }

  private decodeRefreshToken(refreshToken: string): RefreshPayload {
    try {
      const decoded = jwt.verify(refreshToken, this.config.env.JWT_REFRESH_SECRET, {
        algorithms: ['HS256'],
      });
      if (
        typeof decoded !== 'object' ||
        typeof decoded.sub !== 'string' ||
        typeof decoded.email !== 'string' ||
        decoded.typ !== 'refresh'
      ) {
        throw new Error('Invalid token');
      }
      const record = decoded as { rememberMe?: boolean; fid?: string; jti?: string; iat?: number };
      return {
        sub: decoded.sub,
        email: decoded.email,
        typ: 'refresh',
        rememberMe: Boolean(record.rememberMe),
        fid: typeof record.fid === 'string' ? record.fid : undefined,
        jti: typeof record.jti === 'string' ? record.jti : undefined,
        iatMs: typeof record.iat === 'number' ? record.iat * 1000 : Date.now(),
      };
    } catch {
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.UNAUTHORIZED,
        title: 'Invalid Refresh Token',
        detail: 'Refresh token is invalid or expired',
      });
    }
  }

  private async rotateOrInitializeFamily(params: {
    userId: string;
    familyId: string | undefined;
    jti: string | undefined;
    nextFamilyId: string;
    nextJti: string;
    ttlSec: number;
    ip: string;
    userAgent: string;
  }): Promise<void> {
    if (!params.familyId || !params.jti) {
      await this.redis.createRefreshFamily(params.nextFamilyId, params.nextJti, params.ttlSec);
      return;
    }
    const rotation = await this.redis.rotateRefreshToken({
      familyId: params.familyId,
      userId: params.userId,
      presentedJti: params.jti,
      nextJti: params.nextJti,
      ttlSeconds: params.ttlSec,
    });
    if (rotation === 'ok') return;

    await this.audit.log({
      actorUserId: params.userId,
      merchantId: null,
      action: rotation === 'reused' ? 'auth.refresh_reuse_detected' : 'auth.refresh_rejected',
      entity: 'user',
      entityId: params.userId,
      before: null,
      after: { family_id: params.familyId, user_agent: params.userAgent },
      ip: params.ip,
      userAgent: params.userAgent,
    });
    throw new AppProblemException({
      status: HttpStatus.UNAUTHORIZED,
      code: ERROR_CODES.UNAUTHORIZED,
      title: 'Refresh Token Revoked',
      detail: 'Refresh token was already used or revoked',
    });
  }

  async refresh(refreshToken: string, ip = '0.0.0.0', userAgent = '') {
    const payload = this.decodeRefreshToken(refreshToken);
    const revokedBeforeMs = await this.redis.getUserRevokedBeforeMs(payload.sub);
    if (revokedBeforeMs > 0 && payload.iatMs <= revokedBeforeMs) {
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.UNAUTHORIZED,
        title: 'Session Revoked',
        detail: 'Refresh session has been revoked',
      });
    }

    const user = await this.repo.findUserById(payload.sub);
    if (!user || user.status !== 'active') {
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.UNAUTHORIZED,
        title: 'Unauthorized',
        detail: 'User is inactive or missing',
      });
    }

    const familyId = payload.fid ?? crypto.randomUUID();
    const nextJti = crypto.randomUUID();
    const ttlSec = (payload.rememberMe ? 30 : 7) * 86_400;
    await this.rotateOrInitializeFamily({
      userId: user.id,
      familyId: payload.fid,
      jti: payload.jti,
      nextFamilyId: familyId,
      nextJti,
      ttlSec,
      ip,
      userAgent,
    });

    const memberships = await this.repo.findMembershipsByUserId(user.id);
    const tokens = await this.issueTokensWithJti(user.id, user.email, payload.rememberMe, familyId, nextJti);
    return this.serializeAuthResponse(user, tokens, payload.rememberMe, memberships);
  }

  async logout(refreshToken: string | undefined, ip: string, userAgent = '') {
    let userId: string | null = null;
    if (refreshToken) {
      try {
        const payload = this.decodeRefreshToken(refreshToken);
        userId = payload.sub;
        if (payload.fid) {
          await this.redis.revokeRefreshFamily(payload.fid);
        }
        await this.redis.revokeAllUserSessions(payload.sub);
      } catch {
        // Ignore expired/malformed token during logout cookie clear
      }
    }
    if (userId) {
      await this.audit.log({
        actorUserId: userId,
        merchantId: null,
        action: 'auth.logout',
        entity: 'user',
        entityId: userId,
        before: null,
        after: { user_agent: userAgent },
        ip,
        userAgent,
      });
    }
    return { ok: true };
  }

  async logoutAll(userId: string, ip: string, userAgent = '') {
    await this.redis.revokeAllUserSessions(userId);
    await this.audit.log({
      actorUserId: userId,
      merchantId: null,
      action: 'auth.logout_all',
      entity: 'user',
      entityId: userId,
      before: null,
      after: { user_agent: userAgent },
      ip,
      userAgent,
    });
    return { ok: true };
  }

  async getMe(userId: string) {
    const user = await this.repo.findUserById(userId);
    if (!user) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'User Not Found',
        detail: 'Authenticated user no longer exists',
      });
    }
    const memberships = await this.repo.findMembershipsByUserId(user.id);
    return {
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        totp_enabled: Boolean(user.totpSecret),
        must_change_password: user.mustChangePassword,
        totp_required: user.totpRequired,
      },
      requires_security_setup:
        user.mustChangePassword || (user.totpRequired && !user.totpSecret),
      memberships,
      tenancy_mode: this.config.env.TENANCY_MODE,
    };
  }

  async changePassword(userId: string, input: ChangePasswordInput, ip: string) {
    const user = await this.repo.findUserById(userId);
    if (!user || user.status !== 'active') {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'User Not Found',
        detail: 'Authenticated user no longer exists',
      });
    }
    if (!verifyPassword(input.current_password, user.passwordHash)) {
      throw new AppProblemException({
        status: HttpStatus.UNAUTHORIZED,
        code: ERROR_CODES.UNAUTHORIZED,
        title: 'Invalid Current Password',
        detail: 'Current password is incorrect',
      });
    }
    if (input.current_password === input.new_password) {
      throw new AppProblemException({
        status: HttpStatus.BAD_REQUEST,
        code: ERROR_CODES.VALIDATION_ERROR,
        title: 'Weak Password',
        detail: 'New password must differ from current password',
      });
    }

    const newHash = hashPassword(input.new_password);
    await this.repo.updatePasswordAndClearMustChange(user.id, newHash);

    await this.audit.log({
      actorUserId: user.id,
      merchantId: null,
      action: 'auth.change_password',
      entity: 'user',
      entityId: user.id,
      before: { must_change_password: user.mustChangePassword },
      after: { must_change_password: false },
      ip,
    });

    return {
      ok: true,
      must_change_password: false,
      totp_required: user.totpRequired,
      totp_enabled: Boolean(user.totpSecret),
    };
  }

  async setupTotp(userId: string) {
    const user = await this.repo.findUserById(userId);
    if (!user) {
      throw new AppProblemException({
        status: HttpStatus.NOT_FOUND,
        code: ERROR_CODES.NOT_FOUND,
        title: 'User Not Found',
        detail: 'User not found',
      });
    }
    const secret = generateTotpSecret();
    const sealed = sealSecret(secret, this.config.env.APP_ENCRYPTION_KEY);
    if (this.redis.client.status === 'wait') {
      await this.redis.client.connect();
    }
    await this.redis.client.set(`resid:totp:pending:${userId}`, sealed, 'EX', 600);
    const otpauthUrl = buildOtpAuthUri(user.email, secret);
    const qrDataUrl = await QRCode.toDataURL(otpauthUrl, { width: 220, margin: 1 });
    return {
      secret,
      otpauth_url: otpauthUrl,
      qr_data_url: qrDataUrl,
    };
  }

  async verifyAndEnableTotp(userId: string, code: string, ip: string) {
    await this.enforceTotpLimits(userId, ip);
    if (this.redis.client.status === 'wait') {
      await this.redis.client.connect();
    }
    const pendingSealed = await this.redis.client.get(`resid:totp:pending:${userId}`);
    if (!pendingSealed) {
      throw new AppProblemException({
        status: HttpStatus.BAD_REQUEST,
        code: ERROR_CODES.VALIDATION_ERROR,
        title: 'TOTP Setup Expired',
        detail: 'No active TOTP enrollment found. Restart TOTP setup.',
      });
    }
    const secret = openSecret(
      pendingSealed,
      this.config.env.APP_ENCRYPTION_KEY,
      this.config.previousEncryptionKeys,
    );
    if (!verifyTotpCode(secret, code)) {
      await this.redis.incrementFailureCounter('totp', userId, TOTP_LOCKOUT_SECONDS);
      throw new AppProblemException({
        status: HttpStatus.BAD_REQUEST,
        code: ERROR_CODES.VALIDATION_ERROR,
        title: 'Invalid TOTP Code',
        detail: 'The 6-digit verification code did not match',
      });
    }

    await this.repo.setTotpSecret(userId, pendingSealed);
    await this.redis.clearFailureCounter('totp', userId);
    await this.redis.client.del(`resid:totp:pending:${userId}`);

    await this.audit.log({
      actorUserId: userId,
      merchantId: null,
      action: 'auth.totp_enable',
      entity: 'user',
      entityId: userId,
      before: { totp_enabled: false },
      after: { totp_enabled: true },
      ip,
    });

    return { totp_enabled: true };
  }

  private async issueTokens(
    userId: string,
    email: string,
    rememberMe: boolean,
    familyId: string,
  ) {
    const jti = crypto.randomUUID();
    const ttlSec = (rememberMe ? 30 : 7) * 86_400;
    await this.redis.createRefreshFamily(familyId, jti, ttlSec);
    return this.issueTokensWithJti(userId, email, rememberMe, familyId, jti);
  }

  private async issueTokensWithJti(
    userId: string,
    email: string,
    rememberMe: boolean,
    familyId: string,
    jti: string,
  ) {
    const accessToken = jwt.sign({ email, typ: 'access' }, this.config.env.JWT_SECRET, {
      subject: userId,
      expiresIn: '15m',
    });
    const refreshToken = jwt.sign(
      { email, typ: 'refresh', rememberMe, fid: familyId, jti },
      this.config.env.JWT_REFRESH_SECRET,
      {
        subject: userId,
        expiresIn: rememberMe ? '30d' : '7d',
      },
    );
    return {
      access_token: accessToken,
      refresh_token: refreshToken,
    };
  }
}
