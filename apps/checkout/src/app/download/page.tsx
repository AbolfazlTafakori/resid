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
  title: 'دانلود اپلیکیشن اندروید | TazhadPAY',
  description: 'دریافت آخرین نسخه اپلیکیشن رابط پیامک و اعلان بانکی TazhadPAY به همراه راهنمای نصب',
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
    title: '1. دانلود و نصب فایل APK',
    body: 'دکمه «دانلود مستقیم فایل APK» را لمس کنید یا کیوآر کد را با دوربین گوشی اسکن کنید و مجوز نصب از این مرورگر (Install unknown apps) را فعال نمایید.',
  },
  {
    title: '2. آزادسازی تنظیمات محدود (اندروید 13 و بالاتر)',
    body: 'اگر دسترسی اعلان یا پیامک غیرفعال بود: به Settings ← Apps ← TazhadPAY بروید، آیکون سه نقطه (⋮) بالا را بزنید و گزینه Allow restricted settings را تایید کنید.',
  },
  {
    title: '3. اتصال دستگاه با کد 8 رقمی',
    body: 'در پنل پذیرنده ← بخش «دستگاه‌ها»، کد اتصال 8 رقمی بسازید و همراه آدرس سرور در برنامه وارد کنید.',
  },
  {
    title: '4. حذف محدودیت باتری (شیائومی / سامسونگ / هواوی)',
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
    <div dir="rtl" className="checkout-shell-bg min-h-screen py-8 sm:py-10">
      <main className="mx-auto w-full max-w-2xl px-4">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/12 text-primary ring-1 ring-primary/20">
              <Smartphone className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
                دریافت اپلیکیشن اندروید TazhadPAY
              </h1>
              <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
                خوانش خودکار پیامک و اعلان بانکی بدون نیاز به ارسال فیش
              </p>
            </div>
          </div>
          <Link
            href="/docs"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border/80 bg-card px-3.5 text-xs font-semibold text-foreground shadow-sm transition hover:bg-muted"
          >
            <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>مستندات API</span>
          </Link>
        </header>

        <section className="relative overflow-hidden rounded-3xl border border-border/80 bg-card p-5 shadow-lg sm:p-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary/80 via-primary to-emerald-400/70"
          />
          <div className="grid gap-6 sm:grid-cols-[1fr_auto] sm:items-center">
            <div className="space-y-3.5">
              {meta ? (
                <>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/12 px-3 py-1 font-bold text-primary ring-1 ring-primary/20">
                      نسخه {meta.version_name} (کد {meta.version_code})
                    </span>
                    {sizeMb && (
                      <span className="rounded-full border border-border/70 bg-muted/60 px-3 py-1 font-medium text-muted-foreground">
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
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-primary-foreground shadow-sm transition hover:opacity-95 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-auto"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>دانلود مستقیم فایل APK</span>
                  </a>

                  <div className="rounded-2xl border border-border/70 bg-muted/40 p-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-muted-foreground">
                        اثر انگشت SHA-256
                      </span>
                      <CopyShaButton sha256={meta.sha256} />
                    </div>
                    <p
                      dir="ltr"
                      className="mt-1.5 break-all rounded-lg bg-background/70 px-2.5 py-1.5 font-mono text-[11px] text-foreground"
                    >
                      {meta.sha256}
                    </p>
                  </div>
                </>
              ) : (
                <div className="flex items-start gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-4 text-xs text-foreground">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-bold">هنوز نسخه‌ای منتشر نشده است</p>
                    <p className="mt-1 leading-relaxed text-muted-foreground">
                      مالک سامانه باید ابتدا فایل APK امضاشده را در بخش انتشار اپلیکیشن بارگذاری
                      کند.
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-col items-center justify-center rounded-2xl border border-border/80 bg-muted/30 p-4 text-center">
              <div className="rounded-xl border border-slate-200/90 bg-white p-2.5 shadow-inner">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="کد QR دانلود اپلیکیشن اندروید TazhadPAY"
                    width={156}
                    height={156}
                    className="h-[156px] w-[156px] rounded-md"
                  />
                ) : (
                  <div className="flex h-[156px] w-[156px] items-center justify-center rounded-md bg-slate-100">
                    <QrCode className="h-10 w-10 text-slate-400" aria-hidden="true" />
                  </div>
                )}
              </div>
              <p className="mt-2.5 text-[11px] font-medium text-muted-foreground">
                اسکن با دوربین گوشی برای نصب سریع
              </p>
            </div>
          </div>
        </section>

        <section className="mt-6 rounded-3xl border border-border/80 bg-card p-5 shadow-md sm:p-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            </div>
            <h2 className="text-base font-bold tracking-tight text-foreground">
              راهنمای نصب 4 مرحله‌ای و بهینه‌سازی گوشی‌های شیائومی، سامسونگ و هواوی
            </h2>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {STEPS.map((step, idx) => (
              <article
                key={step.title}
                className="flex items-start gap-3 rounded-2xl border border-border/70 bg-muted/30 p-4 text-xs transition hover:border-border"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/12 text-[11px] font-bold text-primary">
                  {idx + 1}
                </span>
                <div className="min-w-0">
                  <h3 className="font-bold text-foreground">{step.title}</h3>
                  <p className="mt-1.5 leading-relaxed text-muted-foreground">{step.body}</p>
                </div>
              </article>
            ))}
          </div>

          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-primary/20 bg-primary/5 p-3.5 text-xs text-muted-foreground">
            <BatteryCharging className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <p className="leading-relaxed">
              گوشی‌های <strong className="font-semibold text-foreground">هواوی/آنر (EMUI)</strong>:
              از بخش App Launch مدیریت خودکار را خاموش کنید و هر سه گزینه Auto-launch، Secondary
              launch و Run in background را روشن بگذارید.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
