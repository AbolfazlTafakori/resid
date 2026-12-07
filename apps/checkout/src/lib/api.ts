import { type PublicPaymentLink } from '@resid/shared';

function getApiBaseUrl(): string {
  return (process.env.API_BASE_URL ?? 'http://127.0.0.1:3001').replace(/\/+$/, '');
}

export type PublicLinkFetchResult =
  | { ok: true; data: PublicPaymentLink }
  | { ok: false; status: number; notFound: boolean };

export async function fetchPublicPaymentLink(id: string): Promise<PublicLinkFetchResult> {
  try {
    const res = await fetch(`${getApiBaseUrl()}/v1/public/payment-links/${encodeURIComponent(id)}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (res.status === 404) {
      return { ok: false, status: 404, notFound: true };
    }
    if (!res.ok) {
      return { ok: false, status: res.status, notFound: false };
    }
    const data = (await res.json()) as PublicPaymentLink;
    return { ok: true, data };
  } catch {
    return { ok: false, status: 503, notFound: false };
  }
}
