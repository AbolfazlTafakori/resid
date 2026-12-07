import fs from 'node:fs/promises';
import path from 'node:path';

const rootDir = path.resolve(import.meta.dirname, '..');
const openApiPath = path.join(rootDir, 'packages/shared/openapi.json');
const checkoutPublicDir = path.join(rootDir, 'apps/checkout/public');
const postmanPath = path.join(rootDir, 'docs/resid.postman_collection.json');

const rawSpec = await fs.readFile(openApiPath, 'utf8');
const spec = JSON.parse(rawSpec);

await fs.mkdir(checkoutPublicDir, { recursive: true });
await fs.mkdir(path.dirname(postmanPath), { recursive: true });

// 1. Mirror OpenAPI JSON to apps/checkout/public/openapi.json
await fs.writeFile(path.join(checkoutPublicDir, 'openapi.json'), `${JSON.stringify(spec, null, 2)}\n`, 'utf8');

// 2. Render self-contained static HTML API reference (zero external CDN scripts, CSP safe)
const rows = [];
for (const [routePath, methods] of Object.entries(spec.paths ?? {})) {
  for (const [method, meta] of Object.entries(methods)) {
    rows.push({
      method: method.toUpperCase(),
      path: routePath,
      summary: meta.summary ?? '',
      tags: meta.tags ?? [],
      security: meta.security ?? [],
    });
  }
}

function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

const endpointHtml = rows
  .map(
    (r) => `<article class="card">
  <div class="row">
    <span class="badge m-${escapeHtml(r.method.toLowerCase())}">${escapeHtml(r.method)}</span>
    <code>${escapeHtml(r.path)}</code>
    <span class="tags">${escapeHtml(r.tags.join(', '))}</span>
  </div>
  <p>${escapeHtml(r.summary)}</p>
</article>`,
  )
  .join('\n');

const staticHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(spec.info?.title ?? 'Resid API Reference')}</title>
  <style>
    :root { color-scheme: light dark; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; }
    body { max-width: 960px; margin: 0 auto; padding: 2rem 1rem; line-height: 1.5; background: Canvas; color: CanvasText; }
    h1 { margin: 0 0 0.25rem; font-size: 1.75rem; }
    .meta { opacity: 0.75; margin-bottom: 1.5rem; }
    .card { border: 1px solid color-mix(in srgb, CanvasText 15%, transparent); border-radius: 12px; padding: 0.85rem 1rem; margin-bottom: 0.75rem; }
    .row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; }
    .badge { font-family: ui-monospace, monospace; font-size: 0.75rem; font-weight: 700; padding: 0.15rem 0.5rem; border-radius: 6px; background: #047857; color: #fff; }
    .m-get { background: #0284c7; }
    .m-delete { background: #b91c1c; }
    .m-patch { background: #b45309; }
    code { font-family: ui-monospace, monospace; font-size: 0.9rem; font-weight: 600; }
    .tags { margin-left: auto; font-size: 0.75rem; opacity: 0.7; }
    p { margin: 0.45rem 0 0; font-size: 0.9rem; opacity: 0.85; }
  </style>
</head>
<body>
  <h1>${escapeHtml(spec.info?.title ?? 'Resid Payment Gateway API')}</h1>
  <div class="meta">Version ${escapeHtml(spec.info?.version ?? '1.0.0')} &bull; Generated directly from OpenAPI specification</div>
  ${endpointHtml}
</body>
</html>
`;

await fs.writeFile(path.join(checkoutPublicDir, 'api-reference.html'), staticHtml, 'utf8');

// 3. Emit Postman v2.1 Collection with automatic merchant HMAC pre-request signing script
const postmanItems = rows.map((r) => {
  const sampleBody = r.path.endsWith('/payment-links') && r.method === 'POST'
    ? JSON.stringify({ base_amount_rial: 100000, order_ref: 'SHOP-1001', ttl_seconds: 900 }, null, 2)
    : r.path.endsWith('/webhooks') && r.method === 'POST'
      ? JSON.stringify({ url: 'https://bot.example.ir/webhooks/resid', events: ['payment_link.paid'] }, null, 2)
      : r.path.endsWith('/orders') && r.method === 'POST'
        ? JSON.stringify({ merchant_order_ref: 'INV-1001', base_amount_rial: 100000 }, null, 2)
        : undefined;

  return {
    name: `${r.method} ${r.path}`,
    request: {
      method: r.method,
      header: [{ key: 'Content-Type', value: 'application/json' }],
      ...(sampleBody ? { body: { mode: 'raw', raw: sampleBody } } : {}),
      url: {
        raw: `{{baseUrl}}${r.path}`,
        host: ['{{baseUrl}}'],
        path: r.path.replace(/^\//, '').split('/'),
      },
      description: r.summary,
    },
  };
});

const postmanCollection = {
  info: {
    _postman_id: 'f3d74b3e-8d4b-4b7f-a8fd-19f35c8d0001',
    name: 'Resid Payment Gateway API',
    description: 'Automated card-to-card payment gateway with HMAC signing & webhooks',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  variable: [
    { key: 'baseUrl', value: 'http://127.0.0.1:3001' },
    { key: 'apiId', value: 'rk_demo_001' },
    { key: 'apiSecret', value: 'YOUR_API_SECRET' },
  ],
  event: [
    {
      listen: 'prerequest',
      script: {
        type: 'text/javascript',
        exec: [
          'const ts = Math.floor(Date.now() / 1000).toString();',
          "const rawBody = pm.request.body && pm.request.body.raw ? pm.request.body.raw : '';",
          "const apiId = pm.collectionVariables.get('apiId');",
          "const apiSecret = pm.collectionVariables.get('apiSecret');",
          'const sig = CryptoJS.HmacSHA256(rawBody + ts, apiSecret).toString(CryptoJS.enc.Hex);',
          "pm.request.headers.upsert({ key: 'X-Api-Id', value: apiId });",
          "pm.request.headers.upsert({ key: 'X-Timestamp', value: ts });",
          "pm.request.headers.upsert({ key: 'X-Signature', value: sig });",
        ],
      },
    },
  ],
  item: postmanItems,
};

await fs.writeFile(postmanPath, `${JSON.stringify(postmanCollection, null, 2)}\n`, 'utf8');
console.log(`Generated ${rows.length} documented endpoints -> api-reference.html + postman collection`);
