import { notFound, redirect } from 'next/navigation';
import { ExpiredTerminalCard } from '@/components/terminal-views';
import { fetchPublicPaymentLink } from '@/lib/api';
import { getCheckoutStrings, resolveLocale } from '@/lib/i18n';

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
    notFound();
  }
  if (res.data.status === 'paid') {
    redirect(`/p/${encodeURIComponent(id)}/success${locale === 'en' ? '?lang=en' : ''}`);
  }
  if (res.data.status === 'pending') {
    redirect(`/p/${encodeURIComponent(id)}${locale === 'en' ? '?lang=en' : ''}`);
  }

  return <ExpiredTerminalCard link={res.data} locale={locale} strings={getCheckoutStrings(locale)} />;
}
