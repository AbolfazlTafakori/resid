import { NextResponse } from 'next/server';
import { applySessionCookies, getApiBaseUrl } from '@/lib/bff-server';

interface LoginResponseBody {
  access_token?: string;
  refresh_token?: string;
  remember_me?: boolean;
  user?: unknown;
  memberships?: unknown;
  requires_security_setup?: boolean;
}

export async function POST(req: Request): Promise<NextResponse> {
  const bodyText = await req.text();
  const forwardedFor = req.headers.get('x-forwarded-for');
  const userAgent = req.headers.get('user-agent');
  const upstream = await fetch(`${getApiBaseUrl()}/v1/admin/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(forwardedFor ? { 'x-forwarded-for': forwardedFor } : {}),
      ...(userAgent ? { 'user-agent': userAgent } : {}),
    },
    body: bodyText,
    cache: 'no-store',
  });

  const contentType = upstream.headers.get('content-type') ?? 'application/json';
  const rawText = await upstream.text();

  if (!upstream.ok) {
    return new NextResponse(rawText, {
      status: upstream.status,
      headers: { 'Content-Type': contentType },
    });
  }

  const parsed = JSON.parse(rawText) as LoginResponseBody;
  const res = NextResponse.json({
    user: parsed.user,
    memberships: parsed.memberships,
    requires_security_setup: Boolean(parsed.requires_security_setup),
  });

  if (parsed.access_token && parsed.refresh_token) {
    const isHttps =
      req.headers.get('x-forwarded-proto') === 'https' || req.url.startsWith('https://');
    applySessionCookies(
      res,
      parsed.access_token,
      parsed.refresh_token,
      isHttps,
      Boolean(parsed.remember_me),
    );
  }
  return res;
}
