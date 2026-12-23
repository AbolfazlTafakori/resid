'use client';

import { useSearchParams } from 'next/navigation';
import { getCheckoutStrings, resolveLocale } from '@/lib/i18n';

export default function PaymentLinkError() {
  const locale = resolveLocale(useSearchParams().get('lang') ?? undefined);
  const strings = getCheckoutStrings(locale);
  return (
    <main
      dir={locale === 'fa' ? 'rtl' : 'ltr'}
      className="mx-auto flex min-h-screen w-full max-w-[444px] flex-col items-center justify-center gap-4 px-4 text-center"
    >
      <h1 className="text-lg font-bold text-foreground">{strings.loadFailedTitle}</h1>
      <p className="text-sm leading-relaxed text-muted-foreground">{strings.loadFailedHint}</p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="min-h-[44px] rounded-xl bg-primary px-6 text-sm font-bold text-primary-foreground"
      >
        {strings.retry}
      </button>
    </main>
  );
}
