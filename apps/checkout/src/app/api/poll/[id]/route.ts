import type { NextRequest, NextResponse } from 'next/server';
import { proxyPublicLinkCall } from '@/lib/api-proxy';

export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await context.params;
  const { searchParams } = request.nextUrl;
  return proxyPublicLinkCall(request, {
    method: 'GET',
    id,
    action: 'poll',
    query: { after: searchParams.get('after'), wait_ms: searchParams.get('wait_ms') },
  });
}
