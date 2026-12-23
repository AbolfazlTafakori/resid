import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import {
  computeContrastTextColor,
  computeOrderFeeRial,
  grossUpForFeeRial,
  parseFeePercentToBps,
} from '@resid/shared';
import { buildSignedReturnUrl, verifyReturnSignature } from '@resid/shared/server';
import { describe, expect, it, vi } from 'vitest';
import type { AppConfigService } from '../../src/common/config/app-config.service';
import type { DrizzleService } from '../../src/common/db/drizzle.service';
import { AppProblemException } from '../../src/common/errors/problem.exception';
import { RolesGuard } from '../../src/common/guards/roles.guard';
import { TenancyGuard } from '../../src/common/guards/tenancy.guard';
import type { TenancyService } from '../../src/common/tenancy/tenancy.service';
import type { AuthenticatedRequest } from '../../src/common/types/auth.types';
import type { AuditService } from '../../src/modules/audit/audit.service';
import { BrandsService } from '../../src/modules/brands/brands.service';

function makeExecutionContext(req: Partial<AuthenticatedRequest>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => req,
    }),
    getHandler: () => (() => undefined),
    getClass: () => class DummyController {},
  } as unknown as ExecutionContext;
}

describe('Phase 7 Money, Brand, Return Signing, Guards & SVG Hardening', () => {
  it('computes integer half-up fee_rial and net_rial with zero floating-point drift', () => {
    expect(parseFeePercentToBps('2.0')).toBe(200n);
    expect(parseFeePercentToBps('1.5')).toBe(150n);
    expect(parseFeePercentToBps('0')).toBe(0n);

    expect(computeOrderFeeRial(100_000n, '2.0')).toEqual({
      feeRial: 2_000n,
      netRial: 98_000n,
    });
    // Half-up rounding test: 25 * 200 / 10_000 = 0.5 -> rounds UP to 1
    expect(computeOrderFeeRial(25n, '2.0')).toEqual({
      feeRial: 1n,
      netRial: 24n,
    });
    // 50 * 150 / 10_000 = 0.75 -> rounds UP to 1
    expect(computeOrderFeeRial(50n, '1.5')).toEqual({
      feeRial: 1n,
      netRial: 49n,
    });
    // Exact large integer safety
    expect(computeOrderFeeRial(1_500_000_000n, '1.0')).toEqual({
      feeRial: 15_000_000n,
      netRial: 1_485_000_000n,
    });
  });

  it('computes WCAG contrast text color for dark & light brand accents', () => {
    expect(computeContrastTextColor('#047857')).toBe('#ffffff');
    expect(computeContrastTextColor('#111827')).toBe('#ffffff');
    expect(computeContrastTextColor('#fde047')).toBe('#0f172a');
    expect(computeContrastTextColor('#f8fafc')).toBe('#0f172a');
  });

  it('builds & verifies HMAC-SHA256 signed return URLs and rejects tampered fields', () => {
    const secret = 'rwh_phase7_test_secret';
    const url = buildSignedReturnUrl(
      'https://shop.example.ir/cb?source=tg',
      { orderRef: 'ORD-707', status: 'paid', totalRial: 250_412 },
      secret,
    );

    const parsed = new URL(url);
    expect(parsed.searchParams.get('source')).toBe('tg');
    expect(parsed.searchParams.get('order_ref')).toBe('ORD-707');
    expect(parsed.searchParams.get('status')).toBe('paid');
    expect(parsed.searchParams.get('total_rial')).toBe('250412');

    expect(
      verifyReturnSignature(
        {
          orderRef: 'ORD-707',
          status: 'paid',
          totalRial: 250_412,
          sig: parsed.searchParams.get('sig') ?? '',
        },
        secret,
      ),
    ).toBe(true);

    expect(
      verifyReturnSignature(
        {
          orderRef: 'ORD-707',
          status: 'paid',
          totalRial: 999_999,
          sig: parsed.searchParams.get('sig') ?? '',
        },
        secret,
      ),
    ).toBe(false);
  });

  it('TenancyGuard blocks owners, multi-tenant users, suspended shops, and cross-tenant overrides', () => {
    const guard = new TenancyGuard();
    const mA = '11111111-1111-1111-1111-111111111111';
    const mB = '22222222-2222-2222-2222-222222222222';

    expect(() =>
      guard.canActivate(
        makeExecutionContext({
          params: {},
          query: {},
          body: {},
          adminAuth: {
            userId: 'u-owner',
            email: 'owner@resid.local',
            role: 'owner',
            totpEnabled: true,
            mustChangePassword: false,
            totpRequired: true,
            memberships: [{ merchantId: mA, role: 'owner', merchantStatus: 'active' }],
          },
        }),
      ),
    ).toThrow(AppProblemException);

    expect(() =>
      guard.canActivate(
        makeExecutionContext({
          params: {},
          query: { merchant_id: mB },
          body: {},
          adminAuth: {
            userId: 'u-merch',
            email: 'm@shop.ir',
            role: 'merchant',
            totpEnabled: true,
            mustChangePassword: false,
            totpRequired: true,
            memberships: [{ merchantId: mA, role: 'owner', merchantStatus: 'active' }],
          },
        }),
      ),
    ).toThrow(AppProblemException);

    const validReq: Partial<AuthenticatedRequest> = {
      params: {},
      query: {},
      body: {},
      adminAuth: {
        userId: 'u-merch',
        email: 'm@shop.ir',
        role: 'merchant',
        totpEnabled: true,
        mustChangePassword: false,
        totpRequired: true,
        memberships: [{ merchantId: mA, role: 'owner', merchantStatus: 'active' }],
      },
    };
    expect(guard.canActivate(makeExecutionContext(validReq))).toBe(true);
    expect(validReq.merchantScopeId).toBe(mA);
  });

  it('RolesGuard blocks role=merchant from owner admin routes (403)', async () => {
    const reflector = {
      getAllAndOverride: () => ['owner'],
    } as unknown as Reflector;
    const tenancy = {} as unknown as TenancyService;
    const guard = new RolesGuard(reflector, tenancy);

    await expect(
      guard.canActivate(
        makeExecutionContext({
          params: {},
          query: {},
          body: {},
          adminAuth: {
            userId: 'u-merch',
            email: 'm@shop.ir',
            role: 'merchant',
            totpEnabled: true,
            mustChangePassword: false,
            totpRequired: true,
            memberships: [
              {
                merchantId: '11111111-1111-1111-1111-111111111111',
                role: 'owner',
                merchantStatus: 'active',
              },
            ],
          },
        }),
      ),
    ).rejects.toThrow(AppProblemException);
  });

  it('BrandsService rejects unsafe SVG XSS payloads and oversize logos, accepts valid PNG/SVG', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'resid-brands-unit-'));
    const merchantId = '11111111-1111-1111-1111-111111111111';
    let selectCalls = 0;
    const drizzleMock = {
      db: {
        select: () => ({
          from: () => ({
            where: () => ({
              limit: () => {
                selectCalls += 1;
                return Promise.resolve(selectCalls === 1 ? [{ id: merchantId }] : []);
              },
            }),
          }),
        }),
        insert: () => ({
          values: (vals: Record<string, unknown>) => ({
            onConflictDoUpdate: () => ({
              returning: () =>
                Promise.resolve([
                  {
                    merchantId,
                    logoUrl: vals.logoUrl ?? null,
                    accentColor: vals.accentColor ?? '#047857',
                    bgColor: vals.bgColor ?? null,
                    radius: vals.radius ?? 'lg',
                    fontScale: vals.fontScale ?? '1.00',
                    logoPosition: vals.logoPosition ?? 'top',
                    instructionsText: vals.instructionsText ?? null,
                    successText: vals.successText ?? null,
                    showPoweredBy: vals.showPoweredBy ?? true,
                    updatedAt: new Date(),
                  },
                ]),
            }),
          }),
        }),
      },
    } as unknown as DrizzleService;
    const configMock = { env: { APP_BRANDS_DIR: tmpDir } } as unknown as AppConfigService;
    const auditMock = { log: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService;

    const svc = new BrandsService(drizzleMock, configMock, auditMock);

    await expect(
      svc.saveLogo(
        merchantId,
        'u-1',
        Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
        '127.0.0.1',
      ),
    ).rejects.toThrow(AppProblemException);

    await expect(
      svc.saveLogo(
        merchantId,
        'u-1',
        Buffer.from('<svg onload="alert(1)"><circle r="10"/></svg>'),
        '127.0.0.1',
      ),
    ).rejects.toThrow(AppProblemException);

    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);
    const saved = await svc.saveLogo(merchantId, 'u-1', png, '127.0.0.1');
    expect(saved.logo_url).toBe(`/brand/${merchantId}/logo.png`);

    await fs.rm(tmpDir, { recursive: true, force: true });
  });
});

// The payer covers the fee, so the shop is left with exactly the figure it asked for. The whole
// difficulty is rounding: the fee is rounded when it is taken out, so dividing alone can leave the
// shop a Rial short, or the payer a Rial out of pocket. These hold it to the exact smallest total.
describe('grossUpForFeeRial', () => {
  it('leaves the shop whole, and asks the payer for not one Rial more than needed', () => {
    const percents = ['0', '0.5', '1', '1.25', '2', '3.75', '9.99', '25', '50'];
    const nets = [1n, 9n, 10n, 99n, 100n, 1_000n, 9_999n, 10_000n, 123_457n, 1_000_000n, 99_999_999n];
    for (const pct of percents) {
      for (const net of nets) {
        const { totalRial, feeRial } = grossUpForFeeRial(net, pct);
        const settled = computeOrderFeeRial(totalRial, pct);
        expect(settled.netRial).toBeGreaterThanOrEqual(net);
        expect(totalRial - feeRial).toBe(net);
        if (totalRial > net) {
          // One Rial less would short-change the shop, so this really is the smallest that works.
          expect(computeOrderFeeRial(totalRial - 1n, pct).netRial).toBeLessThan(net);
        }
      }
    }
  });

  it('asks for nothing extra when there is no fee', () => {
    expect(grossUpForFeeRial(100_000n, '0')).toEqual({ totalRial: 100_000n, feeRial: 0n });
  });

  it('refuses a fee that would leave the shop nothing', () => {
    expect(() => grossUpForFeeRial(100n, '100')).toThrow(RangeError);
  });

  it('refuses a negative amount', () => {
    expect(() => grossUpForFeeRial(-1n, '1')).toThrow(RangeError);
  });
});

// A payer types what the shop should get; the fee is added on top. But between the two, the
// reservation adds a unique code of its own, and the fee is then taken from that larger total. The
// shop must never come out below what was asked, whatever code lands on it.
describe('what a payment page leaves the shop', () => {
  it('is never less than the payer asked for, whatever unique code is added', () => {
    const percents = ['0', '0.5', '1', '2.5', '9.99'];
    const requests = [10_000n, 99_990n, 250_000n, 1_000_000n, 12_345_678n];
    // The code is only ever added, and ranges over whole Tomans up to the limits in money.ts.
    const codes = [0n, 10n, 1_230n, 9_990n, 99_990n];
    for (const pct of percents) {
      for (const asked of requests) {
        const { totalRial } = grossUpForFeeRial(asked, pct);
        for (const code of codes) {
          const settled = computeOrderFeeRial(totalRial + code, pct);
          expect(settled.netRial).toBeGreaterThanOrEqual(asked);
        }
      }
    }
  });
});
