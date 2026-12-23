import { notFound, redirect } from 'next/navigation';
import { CheckoutView } from '@/components/checkout-view';
import { fetchPublicPaymentLink } from '@/lib/api';
import { resolveLocale } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

export default async function CheckoutExpiredPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lang?: string | string[] }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const locale = resolveLocale(sp.lang);
  const res = await fetchPublicPaymentLink(id);

  if (!res.ok) {
    if (res.notFound) notFound();
    throw new Error(`Payment link API answered ${res.status}`);
  }
  if (res.data.status === 'paid') {
    redirect(`/p/${encodeURIComponent(id)}/success${locale === 'en' ? '?lang=en' : ''}`);
  }
  if (res.data.status === 'pending') {
    redirect(`/p/${encodeURIComponent(id)}${locale === 'en' ? '?lang=en' : ''}`);
  }

  // The live view keeps polling, so a late bank message still turns this into the success page.
  return <CheckoutView initialLink={res.data} initialSecondsLeft={0} locale={locale} />;
}
