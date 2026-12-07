import { type NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await context.params;
  const apiBase = (process.env.API_BASE_URL ?? 'http://127.0.0.1:3001').replace(/\/+$/, '');
  const url = new URL(`${apiBase}/v1/public/payment-links/${encodeURIComponent(id)}/poll`);

  const after = request.nextUrl.searchParams.get('after');
  const waitMs = request.nextUrl.searchParams.get('wait_ms');
  if (after) url.searchParams.set('after', after);
  if (waitMs) url.searchParams.set('wait_ms', waitMs);

  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    '127.0.0.1';

  try {
    const upstream = await fetch(url.toString(), {
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        'X-Forwarded-For': clientIp,
      },
      signal: request.signal,
    });

    if (upstream.status === 204) {
      return new NextResponse(null, {
        status: 204,
        headers: { 'Cache-Control': 'private, no-store' },
      });
    }

    const body = await upstream.text();
    return new NextResponse(body, {
      status: upstream.status,
      headers: {
        'Content-Type': upstream.headers.get('content-type') ?? 'application/json',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch {
    return NextResponse.json(
      { changed: false },
      { status: 502, headers: { 'Cache-Control': 'private, no-store' } },
    );
  }
}
