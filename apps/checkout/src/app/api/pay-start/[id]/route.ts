import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

const NO_STORE = { 'Cache-Control': 'private, no-store' };

function clientIp(request: NextRequest): string {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    '127.0.0.1'
  );
}

export const dynamic = 'force-dynamic';

/**
 * Turns the amount a payer typed into a payment of their own. Forwarded with the payer's own
 * address so the API counts them, not this server, against the limit that protects a shop's supply
 * of unique amounts.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  // Only this payment page may start one, so another site cannot mint payments in a visitor's name.
  const site = request.headers.get('sec-fetch-site');
  if (site !== null && site !== 'same-origin') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const { id } = await context.params;
  const body: unknown = await request.json().catch(() => null);
  const amount = (body as { amount_rial?: unknown } | null)?.amount_rial;
  if (typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount <= 0) {
    return NextResponse.json({ error: 'amount_required' }, { status: 400, headers: NO_STORE });
  }

  const apiBase = (process.env.API_BASE_URL ?? 'http://127.0.0.1:3001').replace(/\/+$/, '');
  try {
    const upstream = await fetch(
      `${apiBase}/v1/public/payment-pages/${encodeURIComponent(id)}/start`,
      {
        method: 'POST',
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-Forwarded-For': clientIp(request),
        },
        body: JSON.stringify({ amount_rial: amount }),
        signal: request.signal,
      },
    );
    return new NextResponse(await upstream.text(), {
      status: upstream.status,
      headers: {
        'Content-Type': upstream.headers.get('content-type') ?? 'application/json',
        ...NO_STORE,
      },
    });
  } catch {
    return NextResponse.json({ error: 'upstream_unreachable' }, { status: 502, headers: NO_STORE });
  }
}
