import type { Metadata } from 'next';
import { headers } from 'next/headers';
import LandingPage from '@/components/landing-page';
import './landing.css';

export const dynamic = 'force-dynamic';
const title = 'تژاد پی (TazhadPAY) | زیرساخت پرداخت برای کسب‌وکارهای آنلاین';
const description =
  'دریافت و مدیریت پرداخت‌های فروشگاه، سایت و ربات با لینک پرداخت، تطبیق واریزها، وب‌هوک و گزارش فروش.';

function origin(value?: string) {
  if (!value) return '';
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password
      ? url.origin
      : '';
  } catch {
    return '';
  }
}

export function generateMetadata(): Metadata {
  const base = origin(process.env.CHECKOUT_BASE_URL);
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'website',
      locale: 'fa_IR',
      ...(base
        ? { images: [{ url: base + '/brand/tazhadpay-og.png', width: 1200, height: 630 }] }
        : {}),
    },
  };
}

export default async function HomePage() {
  const host = (await headers()).get('host');
  const localPanel =
    host === 'localhost:3002'
      ? 'http://localhost:3000'
      : host === '127.0.0.1:3002'
        ? 'http://127.0.0.1:3000'
        : '';
  const panel =
    origin(process.env.ADMIN_PUBLIC_URL) || origin(process.env.NEXT_PUBLIC_ADMIN_URL) || localPanel;
  const email = process.env.MERCHANT_CONTACT_EMAIL?.trim() ?? '';
  return (
    <LandingPage panel={panel} email={/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(email) ? email : ''} />
  );
}
