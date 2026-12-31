import { expect, it, vi } from 'vitest';
import { PaymentPagesService } from '../../src/modules/payment-pages/payment-pages.service';
import { PaymentPagesController } from '../../src/modules/payment-pages/payment-pages.controller';
import type { AdminAuthContext } from '../../src/common/types/auth.types';
it('creates and lists the same public checkout URL on a custom domain', async () => {
  const create = vi.fn(async (data: object) => ({
    ...data,
    id: 'internal',
    active: true,
    createdAt: new Date(),
  }));
  const repo = { create, listForMerchant: vi.fn() };
  const env = {
    CHECKOUT_BASE_URL: 'https://cash.example/',
    CADDY_HTTP_PORT: 80,
    CADDY_HTTPS_PORT: 8443,
  };
  const service = new PaymentPagesService(
    { env } as never,
    repo as never,
    {} as never,
    {} as never,
  );
  const page = await service.create('shop', { title: ' Test ' });
  repo.listForMerchant.mockResolvedValue([await create.mock.results[0]!.value]);
  expect(page.title).toBe('Test');
  expect(page.min_amount_rial).toBe(10000);
  expect(page.url).toBe('https://cash.example:8443/pay/' + page.public_id);
  expect((await service.list('shop')).items).toEqual([page]);
  await expect(service.create('shop', { title: ' ' })).rejects.toThrow();
  await expect(service.create('shop', { title: 'Test', min_amount_rial: 1.5 })).rejects.toThrow();
  await expect(service.create('shop', { title: 'Test', max_amount_rial: 500 })).rejects.toThrow();
  expect(create).toHaveBeenCalledTimes(1);
});

it('keeps fixed-amount page links compatible and applies the merchant brand without changing the page data', async () => {
  const page = {
    id: 'page-internal',
    publicId: 'fixed-page-1',
    merchantId: 'shop',
    title: 'شارژ حساب',
    note: 'یادداشت فروشگاه',
    minAmountRial: 100_000n,
    maxAmountRial: 2_000_000n,
    cardId: null,
    ttlSeconds: 900,
    callbackUrl: 'https://shop.example/callback',
    active: true,
    cryptoApprovedBy: null,
    cryptoApprovedAt: null,
    createdAt: new Date('2026-12-01T10:00:00Z'),
  };
  const customBrand = {
    accent: '#123456',
    bg: '#F7F9FD',
    radius: 'md' as const,
    font_scale: 1.05,
    logo_url: '/brand/shop/logo.png',
    logo_position: 'center' as const,
    instructions_text: 'راهنمای فروشگاه',
    success_text: 'پرداخت ثبت شد',
    show_powered_by: false,
    support_url: 'https://shop.example/support',
  };
  const repo = {
    findByPublicId: vi.fn().mockResolvedValue(page),
    findFeePercent: vi.fn().mockResolvedValue('1.50'),
    findBrand: vi.fn().mockResolvedValue(customBrand),
    findMerchantSettings: vi.fn().mockResolvedValue({ callbackUrl: null }),
    stampPage: vi.fn(),
  };
  const createLink = vi.fn().mockResolvedValue({
    id: 'order-link-1',
    url: 'https://pay.example/p/order-link-1',
    total_amount_rial: 101_500,
    expires_at: '2026-12-01T10:15:00.000Z',
  });
  const service = new PaymentPagesService(
    {
      env: {
        CHECKOUT_BASE_URL: 'https://pay.example',
        CADDY_HTTP_PORT: 80,
        CADDY_HTTPS_PORT: 443,
      },
    } as never,
    repo as never,
    { createLink } as never,
    { findActiveCard: vi.fn() } as never,
  );

  const publicView = await service.publicView(page.publicId);
  expect(publicView).toMatchObject({
    id: page.publicId,
    title: page.title,
    min_amount_rial: 100_000,
    max_amount_rial: 2_000_000,
    brand: customBrand,
  });

  const started = await service.startPayment(page.publicId, 100_000, 'idem-fixed-page-1');
  expect(started.url).toBe('https://pay.example/p/order-link-1');
  expect(repo.stampPage).toHaveBeenCalledWith('order-link-1', page.id);
  expect(createLink).toHaveBeenCalledWith(
    expect.objectContaining({ merchantId: page.merchantId }),
    expect.objectContaining({
      ttl_seconds: page.ttlSeconds,
      callback_url: page.callbackUrl,
      metadata: expect.objectContaining({ payment_page_id: page.id }) as unknown,
    }),
    'idem-fixed-page-1',
  );
});

it('uses the blue visual fallback when a legacy shop has no brand row', async () => {
  const repo = {
    findByPublicId: vi.fn().mockResolvedValue({
      publicId: 'legacy-page',
      merchantId: 'legacy-shop',
      title: 'Legacy shop',
      note: null,
      minAmountRial: 10_000n,
      maxAmountRial: null,
      active: true,
    }),
    findFeePercent: vi.fn().mockResolvedValue('0.00'),
    findBrand: vi.fn().mockResolvedValue(null),
  };
  const service = new PaymentPagesService({} as never, repo as never, {} as never, {} as never);
  const view = await service.publicView('legacy-page');
  expect(view.brand).toMatchObject({
    accent: '#0055FF',
    radius: 'lg',
    font_scale: 1,
    show_powered_by: true,
  });
});

it('checks the role of the resolved merchant for each write and permits support reads', async () => {
  const pages = { create: vi.fn(), list: vi.fn(), setActive: vi.fn() };
  const tenancy = { resolveMerchantScope: async (id?: string) => id };
  const controller = new PaymentPagesController(
    pages as never,
    {} as never,
    tenancy as never,
    {} as never,
  );
  const admin: AdminAuthContext = {
    userId: 'user',
    email: 'user@example.org',
    memberships: [
      { merchantId: 'first', role: 'support', merchantStatus: 'active' },
      { merchantId: 'second', role: 'owner', merchantStatus: 'active' },
      { merchantId: 'paused', role: 'admin', merchantStatus: 'suspended' },
    ],
  };
  await controller.listAdmin(admin, 'first');
  expect(pages.list).toHaveBeenCalledWith('first');
  for (const id of ['first', 'paused', 'unknown', undefined]) {
    const body = { title: 'Test', ...(id ? { merchant_id: id } : {}) };
    await expect(controller.createAdmin(admin, body)).rejects.toMatchObject({ status: 403 });
    await expect(controller.enableAdmin(admin, 'page', id)).rejects.toMatchObject({ status: 403 });
    await expect(controller.disableAdmin(admin, 'page', id)).rejects.toMatchObject({ status: 403 });
  }
  expect(pages.create).not.toHaveBeenCalled();
  expect(pages.setActive).not.toHaveBeenCalled();
  const body = { title: 'Test', merchant_id: 'second' };
  await controller.createAdmin(admin, body);
  expect(pages.create).toHaveBeenCalledWith('second', body);
});

it('rejects invalid page options before persistence and checks pinned card access', async () => {
  const repo = { create: vi.fn() };
  const orders = { findActiveCard: vi.fn().mockResolvedValue(null) };
  const service = new PaymentPagesService({} as never, repo as never, {} as never, orders as never);
  const card = '203cbdfd-f86f-43dd-a57d-1ed52dd2c113';
  for (const options of [
    { ttl_seconds: 59 },
    { ttl_seconds: 3601 },
    { callback_url: 'invalid' },
    { card_id: 'invalid' },
    { card_id: card },
    { min_amount_rial: 150_000_000 },
    { note: 123 },
  ]) {
    await expect(
      service.create('shop', { title: 'Test', ...options } as never),
    ).rejects.toMatchObject({ status: 400 });
  }
  expect(orders.findActiveCard).toHaveBeenCalledWith('shop', card);
  expect(repo.create).not.toHaveBeenCalled();
});

it('does not reserve funds for invalid amounts, closed pages or unavailable shops', async () => {
  const page = { active: true, minAmountRial: 100n, maxAmountRial: 200n, merchantId: 'shop' };
  const repo = {
    findByPublicId: vi.fn().mockResolvedValue(page),
    findFeePercent: async () => '0.00',
    findMerchantSettings: async () => null,
  };
  const links = { createLink: vi.fn() };
  const service = new PaymentPagesService({} as never, repo as never, links as never, {} as never);
  for (const amount of [undefined, '150', 100.5, 0, -1, 99, 201, Number.MAX_SAFE_INTEGER]) {
    await expect(service.startPayment('id', amount as number)).rejects.toMatchObject({
      status: 400,
    });
  }
  await expect(service.startPayment('id', 150)).rejects.toMatchObject({ status: 404 });
  repo.findByPublicId.mockResolvedValue({ ...page, active: false });
  await expect(service.startPayment('id', 150)).rejects.toMatchObject({ status: 404 });
  await expect(service.publicView('id')).rejects.toMatchObject({ status: 404 });
  expect(links.createLink).not.toHaveBeenCalled();
});

it('requires both panel ownership and ownership of the exact shop for crypto changes', async () => {
  const crypto = { authorizePage: vi.fn(), saveWallet: vi.fn(), saveSettings: vi.fn() };
  const controller = new PaymentPagesController(
    {} as never,
    {} as never,
    { resolveMerchantScope: async (id: string) => id } as never,
    crypto as never,
  );
  const owner: AdminAuthContext = {
    role: 'owner',
    userId: 'owner',
    email: 'o@example.test',
    memberships: [
      { role: 'owner', merchantId: 'own' },
      { role: 'admin', merchantId: 'another' },
      { role: 'owner', merchantId: 'closed', merchantStatus: 'suspended' },
    ],
  };
  for (const [admin, shop] of [
    [owner, 'another'],
    [owner, 'closed'],
    [owner, ''],
    [{ ...owner, role: 'merchant' }, 'own'],
  ] as const) {
    await expect(
      controller.authorizePage(admin, 'page', shop, { enabled: true }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(controller.saveWallet(admin, shop, {})).rejects.toMatchObject({ status: 403 });
    await expect(controller.saveSources(admin, shop, {})).rejects.toMatchObject({ status: 403 });
  }
  expect(crypto.authorizePage).not.toHaveBeenCalled();
  await controller.authorizePage(owner, 'page', 'own', { enabled: true });
  expect(crypto.authorizePage).toHaveBeenCalledWith('own', 'owner', 'page', { enabled: true });
});
