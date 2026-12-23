'use client';

import { findBankEntry } from '@resid/shared';
import { ExternalLink, Smartphone, X } from 'lucide-react';
import * as React from 'react';
import { BankMark } from '@/components/bank-logo';
import type { CheckoutStrings } from '@/lib/i18n';

function detectPlatform(): 'android' | 'ios' | 'desktop' {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes('android')) return 'android';
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  return 'desktop';
}

export function BankLauncherSheet({
  open,
  onClose,
  bankCode,
  bankNameFa,
  strings,
}: {
  open: boolean;
  onClose: () => void;
  bankCode: string;
  bankNameFa: string;
  strings: CheckoutStrings;
}) {
  const [platform, setPlatform] = React.useState<'android' | 'ios' | 'desktop'>('desktop');

  React.useEffect(() => {
    if (open) {
      setPlatform(detectPlatform());
    }
  }, [open]);

  if (!open) return null;

  const entry = findBankEntry(bankCode);
  const schemeRaw = entry?.iosScheme ?? '';
  const schemeName = schemeRaw.replace('://', '');
  const androidIntentUrl = entry?.androidPackage
    ? `intent://open#Intent;scheme=${schemeName || 'https'};package=${entry.androidPackage};S.browser_fallback_url=${encodeURIComponent(entry.webUrl)};end`
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bank-sheet-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[436px] rounded-t-3xl border border-border/90 bg-card p-5 text-card-foreground shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-muted-foreground/30 sm:hidden" aria-hidden="true" />
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <BankMark bankCode={bankCode} className="h-8 w-8 text-foreground" />
            <div>
              <h2 id="bank-sheet-title" className="text-base font-bold">
                {strings.bankSheetTitle}
              </h2>
              <p className="text-xs text-muted-foreground">{bankNameFa}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={strings.close}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-2.5">
          {platform === 'android' && androidIntentUrl && (
            <a
              href={androidIntentUrl}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Smartphone className="h-4 w-4" aria-hidden="true" />
              {strings.bankSheetLaunchAndroid}
            </a>
          )}

          {platform === 'ios' && entry?.iosScheme && (
            <a
              href={entry.iosScheme}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Smartphone className="h-4 w-4" aria-hidden="true" />
              {strings.bankSheetLaunchIos}
            </a>
          )}

          {entry && (
            <a
              href={entry.webUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border bg-background px-4 py-2.5 text-sm font-medium transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              {strings.bankSheetLaunchWeb}
            </a>
          )}
        </div>

        <ol className="mt-4 list-inside list-decimal space-y-1.5 rounded-xl bg-muted/60 p-3.5 text-xs leading-relaxed text-muted-foreground">
          {strings.bankSheetFallbackSteps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </div>
    </div>
  );
}
