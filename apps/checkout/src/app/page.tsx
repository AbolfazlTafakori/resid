import { ShieldCheck } from 'lucide-react';
import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-[420px] flex-col items-center justify-center px-4 text-center">
      <div className="w-full rounded-2xl border bg-card p-6 shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <ShieldCheck className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-lg font-bold">درگاه پرداخت کارت‌به‌کارت رسید</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          برای شروع پرداخت از لینک اختصاصی ارسال‌شده توسط ربات یا فروشگاه استفاده کنید.
        </p>
        <Link
          href="/docs"
          className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:opacity-95"
        >
          مستندات و مرجع API توسعه‌دهندگان
        </Link>
      </div>
    </main>
  );
}
