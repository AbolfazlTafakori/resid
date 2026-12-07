import { NextResponse, type NextRequest } from 'next/server';
import { forwardAdminRequest } from '@/lib/bff-server';

interface RouteContext {
  params: Promise<{ path: string[] }>;
}

async function handle(req: NextRequest, context: RouteContext) {
  const { path } = await context.params;
  if (path.some((seg) => !seg || seg === '.' || seg === '..' || seg.includes('\\'))) {
    return NextResponse.json(
      { type: 'about:blank', title: 'Bad Request', status: 400, detail: 'Invalid BFF path segment' },
      { status: 400 },
    );
  }
  const adminPath = path.join('/');
  const search = req.nextUrl.search;
  const contentType = req.headers.get('content-type') ?? undefined;
  const bodyBytes =
    req.method === 'GET' || req.method === 'HEAD' ? undefined : await req.arrayBuffer();

  const isHttps =
    req.headers.get('x-forwarded-proto') === 'https' || req.url.startsWith('https://');

  return forwardAdminRequest({
    method: req.method,
    adminPath,
    prefix: 'merchant',
    search,
    bodyBytes,
    contentType,
    isHttps,
    forwardedFor: req.headers.get('x-forwarded-for'),
    userAgent: req.headers.get('user-agent'),
  });
}

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const PUT = handle;
export const DELETE = handle;
