import {
  AlertTriangle,
  BatteryCharging,
  Download,
  FileText,
  QrCode,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import QRCode from 'qrcode';
import { CopyShaButton } from '@/components/download-client';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'دانلود اپلیکیشن اندروید | رسید',
  description: 'دریافت آخرین نسخه اپلیکیشن رابط پیامک و اعلان بانکی رسید به همراه راهنمای نصب',
};

interface PublicReleaseMeta {
  version_code: number;
  version_name: string;
  min_supported_version_code: number;
  sha256: string;
  file_size_bytes: number;
  notes: string;
  published_at: string;
  download_url: string;
  versioned_url: string;
}

const STEPS = [
  {
    title: '۱. دانلود و نصب فایل APK',
    body: 'دکمه «دانلود مستقیم فایل APK» را لمس کنید یا کیوآر کد را با دوربین گوشی اسکن کنید و مجوز نصب از این مرورگر (Install unknown apps) را فعال نمایید.',
  },
  {
    title: '۲. آزادسازی تنظیمات محدود (اندروید ۱۳ و بالاتر)',
    body: 'اگر دسترسی اعلان یا پیامک غیرفعال بود: به Settings ← Apps ← Resid بروید، آیکون سه نقطه (⋮) بالا را بزنید و گزینه Allow restricted settings را تایید کنید.',
  },
  {
    title: '۳. اتصال دستگاه با کد ۸ رقمی',
    body: 'در پنل پذیرنده ← بخش «دستگاه‌ها»، کد اتصال ۸ رقمی بسازید و همراه آدرس سرور در برنامه وارد کنید.',
  },
  {
    title: '۴. حذف محدودیت باتری (شیائومی / سامسونگ / هواوی)',
    body: 'برای فعالیت شبانه‌روزی بدون قطع شدن، در بخش باتری گزینه «بدون محدودیت (Unrestricted)» را انتخاب کرده و در گوشی‌های شیائومی/پوکو تیک Autostart را فعال کنید.',
  },
];

async function fetchLatestReleaseMeta(): Promise<PublicReleaseMeta | null> {
  const baseUrl = (process.env.API_BASE_URL ?? 'http://127.0.0.1:3001').replace(/\/+$/, '');
  try {
    const res = await fetch(`${baseUrl}/dl/latest.json`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    return (await res.json()) as PublicReleaseMeta;
  } catch {
    return null;
  }
}

function syncOriginPort(rawOrigin: string): string {
  const trimmed = rawOrigin.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed);
    const httpPort = Number.parseInt(process.env.CADDY_HTTP_PORT ?? '80', 10) || 80;
    const httpsPort = Number.parseInt(process.env.CADDY_HTTPS_PORT ?? '443', 10) || 443;
    if (u.port === '') {
      if (u.protocol === 'http:' && httpPort !== 80) u.port = String(httpPort);
      if (u.protocol === 'https:' && httpsPort !== 443) u.port = String(httpsPort);
    }
    return `${u.origin}${u.pathname === '/' ? '' : u.pathname}`;
  } catch {
    return trimmed;
  }
}

async function resolvePublicDownloadQr(): Promise<string> {
  const hdrs = await headers();
  const host = hdrs.get('x-forwarded-host') ?? hdrs.get('host');
  const proto = hdrs.get('x-forwarded-proto') ?? 'https';
  const configuredOrigin = process.env.CHECKOUT_BASE_URL?.trim()
    ? syncOriginPort(process.env.CHECKOUT_BASE_URL)
    : '';
  const origin = configuredOrigin || (host ? `${proto}://${host}` : '');
  const url = origin ? `${origin.replace(/\/+$/, '')}/dl/latest.apk` : '/dl/latest.apk';
  return QRCode.toDataURL(url, {
    width: 220,
    margin: 2,
    color: { dark: '#0f172a', light: '#ffffff' },
  });
}

export default async function DownloadPage() {
  const [meta, qrDataUrl] = await Promise.all([
    fetchLatestReleaseMeta(),
    resolvePublicDownloadQr(),
  ]);
  const sizeMb = meta ? (meta.file_size_bytes / (1024 * 1024)).toFixed(2) : null;

  return (
    <main dir="rtl" className="mx-auto w-full max-w-2xl px-4 py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/15 text-primary">
            <Smartphone className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-foreground sm:text-2xl">
              دریافت اپلیکیشن اندروید رسید
            </h1>
            <p className="text-xs text-muted-foreground sm:text-sm">
              خوانش خودکار پیامک و اعلان بانکی بدون نیاز به ارسال فیش
            </p>
          </div>
        </div>
        <Link
          href="/docs"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border bg-card px-3.5 text-xs font-medium text-foreground transition hover:bg-muted"
        >
          <FileText className="h-4 w-4" aria-hidden="true" />
          <span>مستندات API</span>
        </Link>
      </header>

      <section className="rounded-2xl border bg-card p-5 shadow-sm">
        <div className="grid gap-6 sm:grid-cols-[1fr_auto] sm:items-center">
          <div className="space-y-3">
            {meta ? (
              <>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-full bg-primary/15 px-3 py-1 font-semibold text-primary">
                    نسخه {meta.version_name} (کد {meta.version_code})
                  </span>
                  {sizeMb && (
                    <span className="rounded-full bg-muted px-3 py-1 text-muted-foreground">
                      حجم: {sizeMb} مگابایت
                    </span>
                  )}
                </div>

                {meta.notes && (
                  <p className="text-xs leading-relaxed text-muted-foreground">{meta.notes}</p>
                )}

                <a
                  href="/dl/latest.apk"
                  download
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-primary-foreground shadow-sm transition hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-auto"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>دانلود مستقیم فایل APK</span>
                </a>

                <div className="rounded-xl border bg-muted/40 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-muted-foreground">اثر انگشت SHA-256:</span>
                    <CopyShaButton sha256={meta.sha256} />
                  </div>
                  <p dir="ltr" className="mt-1 break-all font-mono text-[11px] text-foreground">
                    {meta.sha256}
                  </p>
                </div>
              </>
            ) : (
              <div className="flex items-start gap-2.5 rounded-xl border border-warning/40 bg-warning/10 p-4 text-xs text-foreground">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                <div>
                  <p className="font-bold">هنوز نسخه‌ای منتشر نشده است</p>
                  <p className="mt-1 text-muted-foreground">
                    مالک سامانه باید ابتدا فایل APK امضاشده را در بخش انتشار اپلیکیشن بارگذاری کند.
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col items-center justify-center rounded-2xl border bg-background p-4 text-center">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="کد QR دانلود اپلیکیشن اندروید رسید"
                width={156}
                height={156}
                className="h-[156px] w-[156px] rounded-lg"
              />
            ) : (
              <div className="flex h-[156px] w-[156px] items-center justify-center rounded-lg bg-muted">
                <QrCode className="h-10 w-10 text-muted-foreground" aria-hidden="true" />
              </div>
            )}
            <p className="mt-2 text-[11px] font-medium text-muted-foreground">
              اسکن با دوربین گوشی برای نصب سریع
            </p>
          </div>
        </div>
      </section>

      <section className="mt-6 rounded-2xl border bg-card p-5 shadow-sm">
        <h2 className="flex items-center gap-2 text-base font-bold text-foreground">
          <ShieldAlert className="h-5 w-5 text-primary" aria-hidden="true" />
          <span>راهنمای نصب ۴ مرحله‌ای و بهینه‌سازی گوشی‌های شیائومی، سامسونگ و هواوی</span>
        </h2>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {STEPS.map((step) => (
            <article key={step.title} className="rounded-xl border bg-muted/30 p-3.5 text-xs">
              <h3 className="font-bold text-foreground">{step.title}</h3>
              <p className="mt-1.5 leading-relaxed text-muted-foreground">{step.body}</p>
            </article>
          ))}
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-xl border bg-muted/40 p-3 text-xs text-muted-foreground">
          <BatteryCharging className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <p>
            گوشی‌های <strong className="text-foreground">هواوی/آنر (EMUI)</strong>: از بخش App Launch
            مدیریت خودکار را خاموش کنید و هر سه گزینه Auto-launch، Secondary launch و Run in
            background را روشن بگذارید.
          </p>
        </div>
      </section>
    </main>
  );
}
