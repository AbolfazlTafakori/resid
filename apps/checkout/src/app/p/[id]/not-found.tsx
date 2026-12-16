import { AlertCircle } from 'lucide-react';
import { getCheckoutStrings } from '@/lib/i18n';

export default function CheckoutNotFound() {
  const fa = getCheckoutStrings('fa');
  const en = getCheckoutStrings('en');

  return (
    <main className="checkout-shell-bg flex min-h-screen items-center justify-center px-4 py-10">
      <div className="relative w-full max-w-[420px] overflow-hidden rounded-3xl border border-border/80 bg-card p-6 text-center shadow-xl">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-destructive/70 via-destructive to-destructive/70"
        />
        <div className="mx-auto mt-1 flex h-16 w-16 items-center justify-center rounded-2xl bg-destructive/10 ring-1 ring-destructive/20">
          <AlertCircle className="h-8 w-8 text-destructive" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-lg font-extrabold tracking-tight text-foreground">
          {fa.notFoundTitle}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
          {fa.notFoundSubtitle}
        </p>
        <div className="mt-5 rounded-2xl border border-border/70 bg-muted/40 px-4 py-3">
          <p dir="ltr" className="text-xs font-medium leading-relaxed text-muted-foreground">
            <span className="block font-semibold text-foreground/85">{en.notFoundTitle}</span>
            <span>{en.notFoundSubtitle}</span>
          </p>
        </div>
      </div>
    </main>
  );
}
