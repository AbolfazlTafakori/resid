import { notFound, redirect } from 'next/navigation';
import { PaidSuccessCard } from '@/components/terminal-views';
import { fetchPublicPaymentLink } from '@/lib/api';
import { getCheckoutStrings, resolveLocale } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

export default async function CheckoutSuccessPage({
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
    notFound();
  }
  if (res.data.status === 'pending') {
    redirect(`/p/${encodeURIComponent(id)}${locale === 'en' ? '?lang=en' : ''}`);
  }
  if (res.data.status === 'expired' || res.data.status === 'cancelled') {
    redirect(`/p/${encodeURIComponent(id)}/expired${locale === 'en' ? '?lang=en' : ''}`);
  }

  return <PaidSuccessCard link={res.data} locale={locale} strings={getCheckoutStrings(locale)} />;
}
