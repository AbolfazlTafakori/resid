import fs from 'node:fs/promises';
import path from 'node:path';
import Link from 'next/link';

interface OpenApiSpec {
  info?: { title?: string; version?: string; description?: string };
  paths?: Record<
    string,
    Record<
      string,
      {
        summary?: string;
        tags?: string[];
      }
    >
  >;
}

async function loadOpenApiSpec(): Promise<OpenApiSpec | null> {
  const candidates = [
    path.resolve(process.cwd(), 'public/openapi.json'),
    path.resolve(process.cwd(), 'apps/checkout/public/openapi.json'),
    path.resolve(process.cwd(), '../../packages/shared/openapi.json'),
  ];
  for (const filePath of candidates) {
    try {
      const raw = await fs.readFile(filePath, 'utf8');
      return JSON.parse(raw) as OpenApiSpec;
    } catch {
      continue;
    }
  }
  return null;
}

export const dynamic = 'force-dynamic';

export default async function CheckoutDocsPage() {
  const spec = await loadOpenApiSpec();
  const entries: Array<{ path: string; method: string; summary: string; tags: string[] }> = [];

  if (spec?.paths) {
    for (const [routePath, methods] of Object.entries(spec.paths)) {
      for (const [method, meta] of Object.entries(methods)) {
        entries.push({
          path: routePath,
          method: method.toUpperCase(),
          summary: meta.summary ?? '',
          tags: meta.tags ?? [],
        });
      }
    }
  }

  return (
    <main dir="ltr" className="mx-auto max-w-4xl px-4 py-8 text-sm">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            {spec?.info?.title ?? 'Resid Payment Gateway API'}
          </h1>
          <p className="mt-1 text-muted-foreground">
            {spec?.info?.description ?? 'Card-to-card payment links, webhooks, and status polling'}
          </p>
        </div>
        <div className="flex gap-2">
          <a
            href="/api-reference.html"
            className="inline-flex min-h-[44px] items-center rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground"
          >
            Static HTML Reference
          </a>
          <a
            href="/openapi.json"
            className="inline-flex min-h-[44px] items-center rounded-xl border bg-card px-4 text-xs font-medium"
          >
            openapi.json
          </a>
        </div>
      </div>

      <section className="mb-6 rounded-2xl border bg-card p-4">
        <h2 className="text-base font-bold">3-Step Quickstart</h2>
        <ol className="mt-2 list-inside list-decimal space-y-1 text-muted-foreground">
          <li>Create an API Key (`X-Api-Id` + `X-Api-Secret`) and register a Webhook Endpoint (`POST /v1/webhooks`).</li>
          <li>Call `POST /v1/payment-links` and redirect customers to the returned `url` (`/p/&lt;id&gt;`).</li>
          <li>Verify `X-Resid-Signature` (`HMAC-SHA256(timestamp + "." + raw_body)`) in your webhook handler.</li>
        </ol>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold">API Endpoints ({entries.length})</h2>
        {entries.map((item) => (
          <div
            key={`${item.method}-${item.path}`}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-4 py-3"
          >
            <div className="flex items-center gap-2.5">
              <span className="rounded bg-primary/15 px-2 py-0.5 font-mono text-xs font-bold text-primary">
                {item.method}
              </span>
              <code className="font-mono text-xs text-foreground">{item.path}</code>
            </div>
            <span className="text-xs text-muted-foreground">{item.summary}</span>
          </div>
        ))}
      </section>

      <footer className="mt-8 border-t pt-4 text-xs text-muted-foreground">
        <Link href="/" className="hover:underline">
          Resid Checkout Home
        </Link>
      </footer>
    </main>
  );
}
