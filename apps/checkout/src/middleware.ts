import { type NextRequest, NextResponse } from 'next/server';

const PREVIEW_PATH = '/p/preview';

function previewFrameOrigins(): string {
  const configured =
    process.env.RESID_PREVIEW_FRAME_ANCESTORS?.trim() ?? process.env.PREVIEW_ALLOWED_ORIGINS?.trim();
  // A wildcard would let any site show the preview as if it were a real payment page.
  return configured && configured !== '*' ? configured : 'http://localhost:3000';
}

function buildCsp(nonce: string, isPreview: boolean): string {
  const isDev = process.env.NODE_ENV === 'development';
  const apiOrigin = process.env.NEXT_PUBLIC_API_ORIGIN?.trim();
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    "font-src 'self' data:",
    `connect-src 'self'${apiOrigin ? ` ${apiOrigin}` : ''}`,
    "base-uri 'none'",
    "form-action 'none'",
    "object-src 'none'",
    `frame-ancestors ${isPreview ? `'self' ${previewFrameOrigins()}` : "'none'"}`,
  ].join('; ');
}

/**
 * The preview renders whatever text its URL carries, so opened as a page of its own it could pass
 * for a real payment or a real receipt. Only the brand editor's frame may load it.
 */
function isStandalonePreview(request: NextRequest): boolean {
  const destination = request.headers.get('sec-fetch-dest');
  return destination !== null && destination !== 'iframe';
}

export function middleware(request: NextRequest): NextResponse {
  const isPreview = request.nextUrl.pathname === PREVIEW_PATH;
  if (isPreview && isStandalonePreview(request)) {
    return new NextResponse('Not found', { status: 404 });
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const csp = buildCsp(nonce, isPreview);
  // Next.js reads the nonce from this request header and puts it on its own scripts.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('Content-Security-Policy', csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);
  response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  if (!isPreview) response.headers.set('X-Frame-Options', 'DENY');
  return response;
}

export const config = { matcher: '/p/:path*', runtime: 'nodejs' };
