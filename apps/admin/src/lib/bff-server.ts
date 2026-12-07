import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

export function getApiBaseUrl(): string {
  return process.env.API_BASE_URL ?? 'http://localhost:3001';
}

export const ACCESS_COOKIE = 'resid_access_token';
export const REFRESH_COOKIE = 'resid_refresh_token';

export function applySessionCookies(
  response: NextResponse,
  accessToken: string,
  refreshToken: string,
  isHttps = false,
  rememberMe = false,
): void {
  const secure = process.env.COOKIE_SECURE === 'true' || isHttps;
  response.cookies.set(ACCESS_COOKIE, accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: 15 * 60,
  });
  response.cookies.set(REFRESH_COOKIE, refreshToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: (rememberMe ? 30 : 7) * 24 * 60 * 60,
  });
}

export function clearSessionCookies(response: NextResponse, isHttps = false): void {
  const secure = process.env.COOKIE_SECURE === 'true' || isHttps;
  response.cookies.set(ACCESS_COOKIE, '', { httpOnly: true, sameSite: 'lax', secure, path: '/', maxAge: 0 });
  response.cookies.set(REFRESH_COOKIE, '', { httpOnly: true, sameSite: 'lax', secure, path: '/', maxAge: 0 });
}

export async function forwardAdminRequest(params: {
  method: string;
  adminPath: string;
  prefix?: 'admin' | 'merchant';
  search: string;
  bodyText?: string;
  bodyBytes?: ArrayBuffer;
  contentType?: string;
  isHttps?: boolean;
  forwardedFor?: string | null;
  userAgent?: string | null;
}): Promise<NextResponse> {
  const cookieStore = await cookies();
  let accessToken = cookieStore.get(ACCESS_COOKIE)?.value;
  const refreshToken = cookieStore.get(REFRESH_COOKIE)?.value;

  const targetPrefix = params.prefix === 'merchant' ? 'merchant' : 'admin';
  const targetUrl = `${getApiBaseUrl()}/v1/${targetPrefix}/${params.adminPath}${params.search}`;

  const rawBody = params.bodyBytes ?? params.bodyText;
  const hasBody =
    params.method !== 'GET' &&
    params.method !== 'HEAD' &&
    rawBody !== undefined &&
    (typeof rawBody === 'string' ? rawBody.length > 0 : rawBody.byteLength > 0);

  const clientHeaders: Record<string, string> = {
    ...(params.forwardedFor ? { 'x-forwarded-for': params.forwardedFor } : {}),
    ...(params.userAgent ? { 'user-agent': params.userAgent } : {}),
  };

  const doFetch = async (token?: string) =>
    fetch(targetUrl, {
      method: params.method,
      headers: {
        ...clientHeaders,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(hasBody ? { 'Content-Type': params.contentType ?? 'application/json' } : {}),
      },
      body: hasBody ? rawBody : undefined,
      cache: 'no-store',
    });

  let upstream = await doFetch(accessToken);
  let rotatedTokens: { access_token: string; refresh_token: string; remember_me?: boolean } | null =
    null;

  if (upstream.status === 401 && refreshToken) {
    const refreshRes = await fetch(`${getApiBaseUrl()}/v1/admin/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...clientHeaders },
      body: JSON.stringify({ refresh_token: refreshToken }),
      cache: 'no-store',
    });
    if (refreshRes.ok) {
      const data = (await refreshRes.json()) as {
        access_token: string;
        refresh_token: string;
        remember_me?: boolean;
      };
      rotatedTokens = data;
      accessToken = data.access_token;
      upstream = await doFetch(accessToken);
    }
  }

  const contentType = upstream.headers.get('content-type') ?? 'application/json';
  const rawBytes = await upstream.arrayBuffer();
  const headers = new Headers();
  headers.set('Content-Type', contentType);
  const disposition = upstream.headers.get('content-disposition');
  if (disposition) {
    headers.set('Content-Disposition', disposition);
  }

  const response = new NextResponse(rawBytes, {
    status: upstream.status,
    headers,
  });

  if (rotatedTokens) {
    applySessionCookies(
      response,
      rotatedTokens.access_token,
      rotatedTokens.refresh_token,
      Boolean(params.isHttps),
      Boolean(rotatedTokens.remember_me),
    );
  }

  return response;
}

export async function fetchAdminServerJson<T>(adminPathWithSearch: string): Promise<T | null> {
  try {
    const cookieStore = await cookies();
    const accessToken = cookieStore.get(ACCESS_COOKIE)?.value;
    if (!accessToken) return null;

    const targetUrl = `${getApiBaseUrl()}/v1/admin/${adminPathWithSearch.replace(/^\/+/, '')}`;
    const res = await fetch(targetUrl, {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}
