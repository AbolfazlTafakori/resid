import { type PublicBrand, type PublicPaymentLink } from '@resid/shared';
import { headers } from 'next/headers';

function getApiBaseUrl(): string {
  return (process.env.API_BASE_URL ?? 'http://127.0.0.1:3001').replace(/\/+$/, '');
}

export type PublicLinkFetchResult =
  { ok: true; data: PublicPaymentLink } | { ok: false; status: number; notFound: boolean };

/** Without it every customer would share this server's own rate-limit bucket in the API. */
async function forwardedForHeader(): Promise<Record<string, string>> {
  const forwardedFor = (await headers()).get('x-forwarded-for');
  return forwardedFor ? { 'X-Forwarded-For': forwardedFor } : {};
}

export async function fetchPublicPaymentLink(id: string): Promise<PublicLinkFetchResult> {
  const clientHeaders = await forwardedForHeader();
  try {
    const res = await fetch(
      `${getApiBaseUrl()}/v1/public/payment-links/${encodeURIComponent(id)}`,
      {
        cache: 'no-store',
        headers: { Accept: 'application/json', ...clientHeaders },
      },
    );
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

export interface PublicPaymentPage {
  brand: PublicBrand;
  crypto?: { asset: string; network: string; sources?: string[] }[];
  id: string;
  title: string;
  note: string | null;
  min_amount_rial: number;
  max_amount_rial: number | null;
  fee_percent: string;
}

export type PublicPageFetchResult =
  { ok: true; data: PublicPaymentPage } | { ok: false; status: number; notFound: boolean };

/** A shop's standing payment address, as a payer sees it before naming an amount. */
export async function fetchPublicPaymentPage(id: string): Promise<PublicPageFetchResult> {
  const clientHeaders = await forwardedForHeader();
  try {
    const res = await fetch(
      `${getApiBaseUrl()}/v1/public/payment-pages/${encodeURIComponent(id)}`,
      {
        cache: 'no-store',
        headers: { Accept: 'application/json', ...clientHeaders },
      },
    );
    if (res.status === 404) return { ok: false, status: 404, notFound: true };
    if (!res.ok) return { ok: false, status: res.status, notFound: false };
    return { ok: true, data: (await res.json()) as PublicPaymentPage };
  } catch {
    return { ok: false, status: 503, notFound: false };
  }
}
