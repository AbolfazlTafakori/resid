// Loopback-only UI demo. All records are ephemeral and no network payments are made.
const http = require('node:http');
const assets = {
  USDT: 'TRC20',
  BNB: 'BSC',
  ETH: 'Ethereum',
  DOGE: 'Dogecoin',
  TRX: 'TRON',
  GRAM: 'TON Jetton',
  BTC: 'Bitcoin',
  TON: 'TON',
};
const prices = [1000000, 600000000, 3000000000, 150000, 300000, 5000, 90000000000, 4000000];
const title = 'فونیکس ورفای · دمو';
const deposits = ['USDT', 'ETH', 'BTC', 'TRX'].map((asset, i) => ({
  id: crypto.randomUUID(),
  title,
  source: i % 2 ? 'international' : 'iran',
  wallet_slot: [1, 3, 2, 4][i],
  asset,
  network: assets[asset],
  address: 'DEMO-ONLY-WALLET-' + [1, 3, 2, 4][i],
  amount: ['12.500001', '0.001567', '0.00001815', '32.17'][i],
  net_rial: [12500000, 4700000, 1633000, 9650000][i],
  txid: 'DEMO-' + String(i + 1).repeat(38),
  status: ['review', 'review', 'approved', 'held'][i],
  review_note: i === 2 ? 'مدرک نمونه بررسی شد.' : 'در انتظار مدرک برداشت',
  created_at: new Date(Date.now() - i * 600000),
}));
let allowed = { iran: [], international: [] };
let revision = null;
const routes = Object.entries(assets).flatMap(([asset, network]) => [
  { key: asset, asset, network },
  ...(asset === 'USDT'
    ? ['ERC20', 'BEP20'].map((name) => ({ key: 'USDT:' + name, asset, network: name }))
    : []),
]);
const catalog = routes.map((r) => ({
  ...r,
  fixed: false,
  wallet: { addresses: [1, 2, 3, 4].map((n) => 'DEMO-ONLY-' + r.network + '-' + n) },
}));
const quotes = new Map();
const pages = [];
function addPage(input, public_id = crypto.randomUUID()) {
  const item = {
    id: crypto.randomUUID(),
    public_id,
    title: input.title,
    note: input.note || null,
    min_amount_rial: input.min_amount_rial,
    max_amount_rial: input.max_amount_rial ?? null,
    fee_percent: '1',
    ttl_seconds: 900,
    active: true,
    crypto_enabled: false,
    created_at: new Date(),
    url: 'http://127.0.0.1:3102/pay/' + public_id,
  };
  pages.unshift(item);
  return item;
}
addPage({ title, min_amount_rial: 10000 }, 'demo');
http
  .createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const b = JSON.parse(raw || '{}'),
      p = req.url.split('?')[0];
    res.setHeader('Content-Type', 'application/json');
    const send = (x) => res.end(JSON.stringify(x));
    if (p.endsWith('/auth/me'))
      return send({
        user: { role: 'owner', email: 'demo@example.test' },
        tenancy_mode: 'single',
        memberships: [{ merchantId: 'demo', role: 'owner', merchantName: title }],
      });
    if (p.endsWith('/summary'))
      return send({ unmatched_count: 0, online_devices_count: 1, total_devices_count: 1 });
    if (p.endsWith('/crypto-wallets') || p.endsWith('/crypto-sources')) {
      if (req.method === 'POST') {
        if (b.revision !== revision) {
          res.statusCode = 409;
          return send({});
        }
        if (p.endsWith('/crypto-wallets')) {
          const route = catalog.find((r) => r.key === b.key);
          if (
            !route ||
            !Array.isArray(b.addresses) ||
            b.addresses.length !== 4 ||
            new Set(b.addresses).size !== 4 ||
            !b.addresses.every((a) => a.startsWith('DEMO-ONLY-'))
          ) {
            res.statusCode = 400;
            return send({});
          }
          route.wallet = { addresses: b.addresses };
          for (const k of Object.keys(allowed))
            allowed[k] = allowed[k].filter((key) => key !== b.key);
        } else allowed = { iran: b.iran, international: b.international };
        revision = crypto.randomUUID();
      }
      return send({ routes, allowed, catalog, revision, demo: true });
    }
    if (p.endsWith('/crypto-deposits')) return send(deposits);
    if (p.endsWith('/review')) {
      const d = deposits.find((x) => x.id === b.id);
      if (!d || d.status !== 'review') {
        res.statusCode = 409;
        return send({});
      }
      if (d) Object.assign(d, { status: b.status, review_note: b.note });
      return send({ ok: true });
    }
    if (p === '/v1/admin/payment-pages') {
      if (req.method === 'GET') return send({ items: pages });
      if (req.method === 'POST' && b.title && b.min_amount_rial > 0) {
        res.statusCode = 201;
        return send(addPage(b));
      }
      res.statusCode = 400;
      return send({});
    }
    if (p.startsWith('/v1/admin/payment-pages/')) {
      const [, , , , id, action] = p.split('/');
      const item = pages.find((page) => page.id === id);
      if (
        item?.active &&
        action === 'crypto' &&
        req.method === 'POST' &&
        typeof b.enabled === 'boolean'
      ) {
        item.crypto_enabled = b.enabled;
        return send(item);
      }
      if (!item || !['enable', 'disable'].includes(action)) {
        res.statusCode = 404;
        return send({});
      }
      item.active = action === 'enable';
      if (!item.active) item.crypto_enabled = false;
      return send(item);
    }
    const selected = pages.find((page) => page.public_id === p.split('/')[4]);
    if (p.startsWith('/v1/public/payment-pages/') && !selected?.active) {
      res.statusCode = 404;
      return send({});
    }
    if (selected && p === '/v1/public/payment-pages/' + selected.public_id)
      return send({
        ...selected,
        id: selected.public_id,
        note: [
          selected.note,
          'نسخه آزمایشی · وجه واریز نکنید. برای تست، ۶۴ بار عدد ۱ را به‌عنوان TXID وارد کنید.',
        ]
          .filter(Boolean)
          .join(' · '),
        crypto: !selected.crypto_enabled
          ? []
          : routes
              .map(({ key, asset, network }) => ({
                asset,
                network,
                sources: Object.keys(allowed).filter((k) => allowed[k].includes(key)),
              }))
              .filter((a) => a.sources.length),
      });
    if (p.endsWith('/crypto/quote')) {
      const route = routes.find((r) => r.asset === b.asset && r.network === b.network);
      if (!selected?.crypto_enabled || !route || !allowed[b.source]?.includes(route.key)) {
        res.statusCode = 400;
        return send({});
      }
      const slot = (b.source === 'iran' ? 1 : 3) + (quotes.size % 2),
        rate = prices[Object.keys(assets).indexOf(b.asset)],
        gross = Math.ceil(b.amount_rial / 0.99),
        id = crypto.randomUUID();
      const q = {
        id,
        title: selected.title,
        page: selected.public_id,
        source: b.source,
        wallet_slot: slot,
        net_rial: b.amount_rial,
        created_at: new Date(),
        expires_at: new Date(Date.now() + 900000),
        asset: b.asset,
        network: route.network,
        rate_rial: rate,
        gross_rial: gross,
        address: 'DEMO-ONLY-' + route.network + '-WALLET-' + slot,
        amount: ((Math.ceil((gross / rate) * 1e8) + quotes.size + 1) / 1e8).toString(),
      };
      quotes.set(id, q);
      return send(q);
    }
    if (p.endsWith('/crypto/claim')) {
      const q = quotes.get(b.id);
      if (
        !q ||
        q.page !== selected?.public_id ||
        !/^1{64}$/.test(b.txid) ||
        deposits.some((d) => d.txid === b.txid && d.id !== b.id)
      )
        return send({ status: 'unconfirmed' });
      if (!q.status) deposits.unshift(Object.assign(q, { txid: b.txid, status: 'review' }));
      return send({ status: q.status });
    }
    if (req.method === 'POST') res.statusCode = 400;
    send({ items: [], unread_count: 0 });
  })
  .listen(3101, '127.0.0.1');
