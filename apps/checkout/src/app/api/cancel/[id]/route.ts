import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { proxyPublicLinkCall } from '@/lib/api-proxy';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  // Only the payment page itself may cancel; another site must not do it in the customer's name.
  const site = request.headers.get('sec-fetch-site');
  if (site !== null && site !== 'same-origin') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const { id } = await context.params;
  return proxyPublicLinkCall(request, { method: 'POST', id, action: 'cancel' });
}
