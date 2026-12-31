import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CheckoutView } from '@/components/checkout-view';
import { fetchPublicPaymentLink } from '@/lib/api';
import { formatRial } from '@/lib/format';
import { getCheckoutStrings, resolveLocale } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lang?: string | string[] }>;
}): Promise<Metadata> {
  const { id } = await params;
  const sp = await searchParams;
  const locale = resolveLocale(sp.lang);
  const res = await fetchPublicPaymentLink(id);
  if (!res.ok) {
    return {
      title: locale === 'en' ? 'TazhadPAY Checkout' : 'پرداخت امن | TazhadPAY',
      description:
        locale === 'en'
          ? 'Instant card-to-card payment gateway'
          : 'تأیید خودکار واریز کارت‌به‌کارت بدون نیاز به ارسال فیش',
    };
  }
  const amount = formatRial(res.data.total_amount_rial, getCheckoutStrings(locale));
  const title =
    locale === 'en'
      ? `Pay ${amount} — ${res.data.merchant_name}`
      : `پرداخت ${amount} — ${res.data.merchant_name}`;
  const description =
    locale === 'en'
      ? `Order ${res.data.order_ref} • Instant card-to-card confirmation`
      : `سفارش ${res.data.order_ref} • تأیید خودکار واریز بدون فیش`;
  return {
    title,
    description,
    openGraph: { title, description, type: 'website' },
  };
}

export default async function CheckoutPage({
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

  const initialSecondsLeft = Math.max(
    0,
    Math.floor((Date.parse(res.data.expires_at) - Date.now()) / 1000),
  );

  return <CheckoutView initialLink={res.data} initialSecondsLeft={initialSecondsLeft} locale={locale} />;
}
