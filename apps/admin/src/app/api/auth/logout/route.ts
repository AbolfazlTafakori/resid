import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { clearSessionCookies, getApiBaseUrl, REFRESH_COOKIE } from '@/lib/bff-server';

export async function POST(req: Request): Promise<NextResponse> {
  const cookieStore = await cookies();
  const refreshToken = cookieStore.get(REFRESH_COOKIE)?.value;
  const forwardedFor = req.headers.get('x-forwarded-for');
  const userAgent = req.headers.get('user-agent');

  await fetch(`${getApiBaseUrl()}/v1/admin/auth/logout`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(forwardedFor ? { 'x-forwarded-for': forwardedFor } : {}),
      ...(userAgent ? { 'user-agent': userAgent } : {}),
    },
    body: JSON.stringify(refreshToken ? { refresh_token: refreshToken } : {}),
    cache: 'no-store',
  }).catch(() => undefined);

  const isHttps = req.headers.get('x-forwarded-proto') === 'https' || req.url.startsWith('https://');
  const res = NextResponse.json({ ok: true });
  clearSessionCookies(res, isHttps);
  return res;
}
