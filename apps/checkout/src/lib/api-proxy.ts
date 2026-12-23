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

/** Forwards a browser call to the public API, keeping the customer's own rate-limit bucket. */
export async function proxyPublicLinkCall(
  request: NextRequest,
  { method, id, action, query }: {
    method: 'GET' | 'POST';
    id: string;
    action: 'poll' | 'cancel';
    query?: Record<string, string | null>;
  },
): Promise<NextResponse> {
  const apiBase = (process.env.API_BASE_URL ?? 'http://127.0.0.1:3001').replace(/\/+$/, '');
  const url = new URL(`${apiBase}/v1/public/payment-links/${encodeURIComponent(id)}/${action}`);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value) url.searchParams.set(key, value);
  }

  try {
    const upstream = await fetch(url, {
      method,
      cache: 'no-store',
      headers: { Accept: 'application/json', 'X-Forwarded-For': clientIp(request) },
      signal: request.signal,
    });
    if (upstream.status === 204) return new NextResponse(null, { status: 204, headers: NO_STORE });
    return new NextResponse(await upstream.text(), {
      status: upstream.status,
      headers: {
        'Content-Type': upstream.headers.get('content-type') ?? 'application/json',
        ...NO_STORE,
      },
    });
  } catch {
    return NextResponse.json({ changed: false }, { status: 502, headers: NO_STORE });
  }
}
