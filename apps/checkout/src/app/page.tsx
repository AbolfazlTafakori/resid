import { ShieldCheck } from 'lucide-react';
import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="checkout-shell-bg flex min-h-screen flex-col items-center justify-center px-4 py-10 text-center">
      <div className="relative w-full max-w-[420px] overflow-hidden rounded-3xl border border-border/80 bg-card p-6 shadow-xl">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary/80 via-primary to-emerald-400/70"
        />
        <div className="mx-auto mt-1 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/12 text-primary ring-1 ring-primary/20">
          <ShieldCheck className="h-7 w-7" aria-hidden="true" />
        </div>
        <span className="mt-4 inline-flex items-center rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
          Resid Checkout Gateway
        </span>
        <h1 className="mt-2.5 text-xl font-extrabold tracking-tight text-foreground">
          درگاه پرداخت کارت‌به‌کارت رسید
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          برای شروع پرداخت از لینک اختصاصی ارسال‌شده توسط ربات یا فروشگاه استفاده کنید.
        </p>
        <Link
          href="/docs"
          className="mt-6 inline-flex min-h-[46px] w-full items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm transition hover:opacity-95 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          مستندات و مرجع API توسعه‌دهندگان
        </Link>
        <p className="mt-4 text-[11px] text-muted-foreground">
          پایش خودکار و تایید آنی تراکنش کارت‌به‌کارت
        </p>
      </div>
    </main>
  );
}
