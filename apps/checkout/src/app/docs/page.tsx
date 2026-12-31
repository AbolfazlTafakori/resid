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
            {spec?.info?.title ?? 'TazhadPAY Payment Gateway API'}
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

      <section className="mb-6 rounded-2xl border border-border/80 bg-card p-5 shadow-sm">
        <h2 className="text-base font-bold">3-Step Quickstart</h2>
        <ol className="mt-3 list-inside list-decimal space-y-2 text-muted-foreground">
          <li>
            Create an API Key (<code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">X-Api-Id</code> +{' '}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">secret</code>). Keep the secret on your server. Send X-Timestamp (Unix seconds), X-Nonce and X-Signature (hex HMAC-SHA256 of raw body followed by timestamp). Register a Webhook Endpoint (
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">POST /v1/webhooks</code>).
          </li>
          <li>
            Call <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">POST /v1/payment-links</code> and redirect customers to the returned{' '}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">url</code> (<code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">/p/&lt;id&gt;</code>).
          </li>
          <li>
            Verify <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">X-Resid-Signature</code> (
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">HMAC-SHA256(timestamp + &quot;.&quot; + raw_body)</code>) in your webhook handler.
          </li>
        </ol>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold">API Endpoints ({entries.length})</h2>
        {entries.map((item) => {
          const methodTone =
            item.method === 'POST'
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
              : item.method === 'GET'
                ? 'bg-sky-500/15 text-sky-700 dark:text-sky-400'
                : item.method === 'PATCH'
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                  : 'bg-red-500/15 text-red-700 dark:text-red-400';
          return (
            <div
              key={`${item.method}-${item.path}`}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-card px-4 py-3 shadow-sm"
            >
              <div className="flex items-center gap-2.5">
                <span className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-bold ${methodTone}`}>
                  {item.method}
                </span>
                <code className="font-mono text-xs font-medium text-foreground">{item.path}</code>
              </div>
              <span className="text-xs text-muted-foreground">{item.summary}</span>
            </div>
          );
        })}
      </section>

      <footer className="mt-8 border-t pt-4 text-xs text-muted-foreground">
        <Link href="/" className="hover:underline">
          TazhadPAY Checkout Home
        </Link>
      </footer>
    </main>
  );
}
