import { HttpStatus } from '@nestjs/common';
import { ERROR_CODES } from '@resid/shared';
import { hashPassword } from '@resid/shared/server';
import jwt from 'jsonwebtoken';
import { describe, expect, it, vi } from 'vitest';
import type { AppConfigService } from '../../src/common/config/app-config.service';
import type { RedisService } from '../../src/common/redis/redis.service';
import type { AuditService } from '../../src/modules/audit/audit.service';
import type { AuthRepository } from '../../src/modules/auth/auth.repository';
import { AuthService } from '../../src/modules/auth/auth.service';

describe('AuthService remember_me and login auditing (E5)', () => {
  const userId = 'user-1111-1111-4111-8111-111111111111';
  const passwordHash = hashPassword('StrongPassword123!');

  function makeAuthService() {
    const repo = {
      findUserByEmail: vi.fn(async (email: string) =>
        email === 'admin@resid.local'
          ? {
              id: userId,
              email: 'admin@resid.local',
              passwordHash,
              status: 'active' as const,
              totpSecret: null,
              mustChangePassword: false,
              totpRequired: false,
            }
          : null,
      ),
      findUserById: vi.fn(async () => ({
        id: userId,
        email: 'admin@resid.local',
        passwordHash,
        status: 'active' as const,
        totpSecret: null,
        mustChangePassword: false,
        totpRequired: false,
      })),
      findMembershipsByUserId: vi.fn(async () => [
        { merchantId: 'merch-1', role: 'owner' as const },
      ]),
    } as unknown as AuthRepository;

    const config = {
      env: {
        JWT_SECRET: 'access-secret-for-unit-tests-only-32ch',
        JWT_REFRESH_SECRET: 'refresh-secret-for-unit-tests-only-32c',
        APP_ENCRYPTION_KEY: 'encryption-key-for-unit-tests-32char',
        ADMIN_ORIGIN: 'http://localhost:3000',
      },
    } as unknown as AppConfigService;

    const families = new Map<string, string>();
    const usedJtis = new Set<string>();
    const revokedUsers = new Map<string, number>();
    const buckets = new Map<string, number>();
    const failures = new Map<string, number>();

    const stringValues = new Map<string, string>();

    const redis = {
      client: {
        status: 'ready',
        set: vi.fn(async (k: string, v: string) => {
          stringValues.set(k, v);
          return 'OK';
        }),
        get: vi.fn(async (k: string) => stringValues.get(k) ?? null),
        del: vi.fn(async (k: string) => {
          stringValues.delete(k);
          return 1;
        }),
      },
      consumeTokenBucket: vi.fn(async (key: string, limit: number) => {
        const next = (buckets.get(key) ?? 0) + 1;
        buckets.set(key, next);
        return { allowed: next <= limit, remaining: Math.max(0, limit - next), retryAfterSeconds: 60 };
      }),
      getFailureCount: vi.fn(async (scope: string, keyId: string) => failures.get(`${scope}:${keyId}`) ?? 0),
      incrementFailureCounter: vi.fn(async (scope: string, keyId: string) => {
        const next = (failures.get(`${scope}:${keyId}`) ?? 0) + 1;
        failures.set(`${scope}:${keyId}`, next);
        return next;
      }),
      clearFailureCounter: vi.fn(async (scope: string, keyId: string) => {
        failures.delete(`${scope}:${keyId}`);
      }),
      getUserRevokedBeforeMs: vi.fn(async (uid: string) => revokedUsers.get(uid) ?? 0),
      revokeAllUserSessions: vi.fn(async (uid: string, atMs: number = Date.now()) => {
        revokedUsers.set(uid, atMs);
      }),
      revokeRefreshFamily: vi.fn(async (fid: string) => {
        families.delete(fid);
      }),
      createRefreshFamily: vi.fn(async (fid: string, jti: string) => {
        families.set(fid, jti);
      }),
      rotateRefreshToken: vi.fn(
        async (params: { familyId: string; userId: string; presentedJti: string; nextJti: string }) => {
          const current = families.get(params.familyId);
          if (!current) {
            return usedJtis.has(params.presentedJti) ? ('reused' as const) : ('missing' as const);
          }
          if (current !== params.presentedJti) {
            families.delete(params.familyId);
            revokedUsers.set(params.userId, Date.now());
            return 'reused' as const;
          }
          usedJtis.add(params.presentedJti);
          families.set(params.familyId, params.nextJti);
          return 'ok' as const;
        },
      ),
    } as unknown as RedisService;
    const audit = { log: vi.fn(async () => undefined) } as unknown as AuditService;

    return {
      service: new AuthService(repo, config, redis, audit),
      audit,
      redis,
      families,
    };
  }

  it('issues 30-day refresh token on remember_me=true vs 7-day default and audits IP + User-Agent', async () => {
    const { service, audit } = makeAuthService();

    const shortLogin = await service.login(
      { email: 'admin@resid.local', password: 'StrongPassword123!', remember_me: false },
      '192.168.1.25',
      'Mozilla/5.0 UnitTest',
    );
    const shortDecoded = jwt.decode(shortLogin.refresh_token) as { exp: number; iat: number; rememberMe?: boolean };
    expect(shortDecoded.rememberMe).toBe(false);
    expect(shortDecoded.exp - shortDecoded.iat).toBe(7 * 86_400);

    const longLogin = await service.login(
      { email: 'admin@resid.local', password: 'StrongPassword123!', remember_me: true },
      '192.168.1.25',
      'Mozilla/5.0 RememberBrowser',
    );
    const longDecoded = jwt.decode(longLogin.refresh_token) as { exp: number; iat: number; rememberMe?: boolean };
    expect(longDecoded.rememberMe).toBe(true);
    expect(longDecoded.exp - longDecoded.iat).toBe(30 * 86_400);

    const refreshed = await service.refresh(longLogin.refresh_token);
    expect(refreshed.remember_me).toBe(true);
    const refreshedDecoded = jwt.decode(refreshed.refresh_token) as { exp: number; iat: number };
    expect(refreshedDecoded.exp - refreshedDecoded.iat).toBe(30 * 86_400);

    const calls = (audit.log as unknown as { mock: { calls: Array<[Record<string, unknown>]> } }).mock.calls;
    const lastEntry = calls[calls.length - 1]?.[0];
    expect(lastEntry?.action).toBe('auth.login');
    expect(lastEntry?.ip).toBe('192.168.1.25');
    expect(lastEntry?.after).toEqual({
      email: 'admin@resid.local',
      remember_me: true,
      user_agent: 'Mozilla/5.0 RememberBrowser',
    });
  });

  it('writes auth.login_failed audit entry with IP and User-Agent on bad password', async () => {
    const { service, audit } = makeAuthService();

    await expect(
      service.login(
        { email: 'admin@resid.local', password: 'WrongPassword123!', remember_me: false },
        '10.20.30.40',
        'curl/8.5',
      ),
    ).rejects.toMatchObject({
      status: HttpStatus.UNAUTHORIZED,
      code: ERROR_CODES.UNAUTHORIZED,
    });

    const calls = (audit.log as unknown as { mock: { calls: Array<[Record<string, unknown>]> } }).mock.calls;
    const lastEntry = calls[calls.length - 1]?.[0];
    const after = lastEntry?.after as Record<string, unknown> | undefined;
    expect(lastEntry?.action).toBe('auth.login_failed');
    expect(lastEntry?.ip).toBe('10.20.30.40');
    expect(after?.reason).toBe('invalid_password');
    expect(after?.user_agent).toBe('curl/8.5');
  });

  it('rate-limits TOTP attempts at 5/min and revokes family + sessions on refresh reuse & logoutAll (B3)', async () => {
    const { service } = makeAuthService();

    // TOTP verification rate limit: 5 attempts per minute allowed, 6th hits 429
    for (let i = 0; i < 5; i += 1) {
      await expect(service.verifyAndEnableTotp('user-1', '000000', '203.0.113.10')).rejects.toMatchObject({
        status: HttpStatus.BAD_REQUEST,
      });
    }
    await expect(service.verifyAndEnableTotp('user-1', '000000', '203.0.113.10')).rejects.toMatchObject({
      status: HttpStatus.TOO_MANY_REQUESTS,
    });

    // Refresh token rotation and reuse detection
    const initial = await service.login(
      { email: 'admin@resid.local', password: 'StrongPassword123!', remember_me: false },
      '203.0.113.11',
    );
    const rotated = await service.refresh(initial.refresh_token, '203.0.113.11', 'TestAgent/1');
    expect(rotated.refresh_token).not.toBe(initial.refresh_token);

    // Reusing the already-rotated token triggers family + user session revocation
    await expect(service.refresh(initial.refresh_token, '203.0.113.11')).rejects.toMatchObject({
      status: HttpStatus.UNAUTHORIZED,
    });
    // The newly rotated token must also now fail because user sessions were revoked
    await expect(service.refresh(rotated.refresh_token, '203.0.113.11')).rejects.toMatchObject({
      status: HttpStatus.UNAUTHORIZED,
    });

    // Fresh login after reuse, then logoutAll revokes all prior sessions
    await new Promise((resolve) => setTimeout(resolve, 15));
    const fresh = await service.login(
      { email: 'admin@resid.local', password: 'StrongPassword123!', remember_me: false },
      '203.0.113.12',
    );
    await new Promise((resolve) => setTimeout(resolve, 15));
    await service.logoutAll(fresh.user.id, '203.0.113.12', 'TestAgent/1');
    await expect(service.refresh(fresh.refresh_token, '203.0.113.12')).rejects.toMatchObject({
      status: HttpStatus.UNAUTHORIZED,
    });
  });
});
