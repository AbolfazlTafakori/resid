'use client';

import { useQuery } from '@tanstack/react-query';
import { Download, ShieldCheck, Smartphone } from 'lucide-react';
import * as React from 'react';
import { MerchantShell } from '@/components/merchant-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CopyButton } from '@/components/ui/copy-button';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { merchantBffFetch } from '@/lib/api-client';
import { formatJalaliDateTime, toPersianDigits } from '@/lib/format';

interface AppDownloadResponse {
  latest: {
    version_code: number;
    version_name: string;
    min_supported_version_code: number;
    sha256: string;
    file_size_bytes: number;
    notes: string;
    published_at: string;
    download_url: string;
    versioned_url: string;
  } | null;
  direct_url: string;
}

export default function MerchantDownloadPage() {
  const [qrDataUrl, setQrDataUrl] = React.useState('');

  const query = useQuery({
    queryKey: ['merchant-portal', 'app-download'],
    queryFn: () => merchantBffFetch<AppDownloadResponse>('app-download'),
  });

  const latest = query.data?.latest ?? null;
  const apkUrl = latest?.download_url ?? query.data?.direct_url ?? '/dl/latest.apk';

  React.useEffect(() => {
    if (typeof window === 'undefined' || !latest) return;
    const absUrl = new URL(apkUrl, window.location.origin).toString();
    let active = true;
    void import('qrcode').then((mod) =>
      mod.default
        .toDataURL(absUrl, {
          width: 220,
          margin: 2,
          color: { dark: '#0f172a', light: '#ffffff' },
        })
        .then((url) => {
          if (active) setQrDataUrl(url);
        }),
    );
    return () => {
      active = false;
    };
  }, [apkUrl, latest]);

  return (
    <MerchantShell
      title="دانلود و نصب اپلیکیشن رله اندروید"
      subtitle="نسخه رسمی امضاشده برای نصب روی گوشی فروشگاه + راهنمای دسترسی پیامک و باتری"
    >
      {query.isLoading ? (
        <Skeleton className="h-72 w-full" />
      ) : !latest ? (
        <Card>
          <CardContent className="pt-6">
            <EmptyState
              icon={Smartphone}
              title="هنوز نسخه APK منتشر نشده است"
              description="اپراتور کل باید ابتدا اولین نسخه امضاشده APK را در بخش نسخه‌های اپ منتشر کند."
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle className="flex items-center justify-between text-base">
                <span>نسخه آماده دریافت: v{latest.version_name}</span>
                <Badge variant="success">کد نسخه {toPersianDigits(latest.version_code)}</Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div className="grid gap-3 rounded-lg border bg-muted/30 p-3.5 sm:grid-cols-2">
                <div>
                  <span className="text-muted-foreground">حجم فایل: </span>
                  <strong className="tabular-nums">
                    {toPersianDigits((latest.file_size_bytes / (1024 * 1024)).toFixed(2))} مگابایت
                  </strong>
                </div>
                <div>
                  <span className="text-muted-foreground">تاریخ انتشار: </span>
                  <strong className="tabular-nums">{formatJalaliDateTime(latest.published_at)}</strong>
                </div>
                <div className="sm:col-span-2">
                  <div className="mb-1 text-muted-foreground">اثرانگشت امنیتی SHA-256:</div>
                  <div className="flex flex-wrap items-center gap-2">
                    <code dir="ltr" className="break-all font-mono text-[11px] font-semibold">
                      {latest.sha256}
                    </code>
                    <CopyButton
                      value={latest.sha256}
                      label="کپی SHA-256"
                      toastMessage="کد SHA-256 کپی شد"
                    />
                  </div>
                </div>
              </div>

              {latest.notes && (
                <div className="rounded-md border p-3 leading-relaxed">
                  <div className="mb-1 font-semibold">یادداشت نسخه:</div>
                  <p className="text-muted-foreground">{latest.notes}</p>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <Button asChild>
                  <a href={apkUrl} download>
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>دانلود مستقیم APK</span>
                  </a>
                </Button>
                <Button asChild variant="outline">
                  <a href={latest.versioned_url} download>
                    لینک نسخه‌دار ({latest.version_name})
                  </a>
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="text-base">اسکن QR برای دانلود مستقیم روی گوشی</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col items-center gap-3">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="QR دانلود اپ اندروید رسید"
                  className="h-48 w-48 rounded-lg border bg-white p-2"
                />
              ) : (
                <Skeleton className="h-48 w-48" />
              )}
              <p className="text-center text-xs text-muted-foreground">
                با دوربین گوشی اسکن کنید تا فایل APK مستقیماً دریافت شود.
              </p>
            </CardContent>
          </Card>

          <Card className="lg:col-span-12">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>راهنمای ۴ مرحله‌ای نصب و رفع محدودیت‌های اندروید ۱۳ تا ۱۵</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 text-xs md:grid-cols-2">
              <div className="space-y-2 rounded-lg border p-3.5 leading-relaxed">
                <div className="font-semibold">گام ۱ و ۲: نصب و فعال‌سازی «تنظیمات محدودشده»</div>
                <p className="text-muted-foreground">
                  پس از نصب فایل APK، به <strong>Settings → Apps → See all apps → Resid Relay</strong> بروید. از منوی سه‌نقطه بالای صفحه گزینه <strong>Allow restricted settings</strong> را تایید کنید تا اندروید اجازه خواندن پیامک‌های ورودی و اعلان‌ها را بدهد.
                </p>
              </div>
              <div className="space-y-2 rounded-lg border p-3.5 leading-relaxed">
                <div className="font-semibold">گام ۳ و ۴: بهینه‌سازی باتری گوشی‌های شیائومی / سامسونگ / هواوی</div>
                <p className="text-muted-foreground">
                  در شیائومی (MIUI/HyperOS) گزینه‌های <strong>Autostart</strong> و <strong>Battery: No restrictions</strong> را فعال کنید و دسترسی <strong>Service SMS</strong> را بدهید. در سامسونگ برنامه را به فهرست <strong>Never sleeping apps</strong> اضافه کرده و جفت‌سازی ۸ رقمی را در بخش «دستگاه‌ها» انجام دهید.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </MerchantShell>
  );
}
