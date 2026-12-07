import { AlertCircle } from 'lucide-react';
import { getCheckoutStrings } from '@/lib/i18n';

export default function CheckoutNotFound() {
  const fa = getCheckoutStrings('fa');
  const en = getCheckoutStrings('en');

  return (
    <main className="mx-auto flex min-h-screen max-w-[420px] items-center justify-center px-4 py-8">
      <div className="w-full rounded-2xl border bg-card p-6 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-destructive/15 text-destructive">
          <AlertCircle className="h-8 w-8" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-lg font-bold text-foreground">{fa.notFoundTitle}</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">{fa.notFoundSubtitle}</p>
        <hr className="my-4" />
        <p dir="ltr" className="text-xs font-medium text-muted-foreground">
          {en.notFoundTitle} — {en.notFoundSubtitle}
        </p>
      </div>
    </main>
  );
}
