'use client';

import { findBankEntry } from '@resid/shared';
import { CreditCard } from 'lucide-react';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { CopyButton } from '@/components/ui/copy-button';
import { BANK_LABELS_FA, cn, formatJalaliDateTime, toPersianDigits } from '@/lib/format';

function formatDisplayCardDigits(raw: string): string {
  const clean = raw.replace(/\s+/g, '');
  if (/^[0-9*]{16}$/.test(clean)) {
    return `${clean.slice(0, 4)}  ${clean.slice(4, 8)}  ${clean.slice(8, 12)}  ${clean.slice(12, 16)}`;
  }
  if (clean.includes('-')) {
    return clean.replace(/-/g, '  ');
  }
  const digitsOnly = clean.replace(/[^0-9*]/g, '');
  if (digitsOnly.length > 4) {
    return digitsOnly.match(/.{1,4}/g)?.join('  ') ?? raw;
  }
  return raw || '••••  ••••  ••••  ••••';
}

export function BankCardVisual({
  bankCode,
  cardNumberDisplay,
  ownerName,
  sheba,
  status,
  createdAt,
  isPreview = false,
  actions,
}: {
  bankCode: string;
  cardNumberDisplay: string;
  ownerName?: string;
  sheba?: string;
  status?: 'active' | 'inactive';
  createdAt?: string;
  isPreview?: boolean;
  actions?: React.ReactNode;
}) {
  const bankEntry = findBankEntry(bankCode);
  const bankNameFa = bankEntry?.nameFa ?? BANK_LABELS_FA[bankCode] ?? bankCode;
  const accentHex = bankEntry?.accentHex ?? '#047857';
  const inactive = status === 'inactive';

  return (
    <div
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-2xl border border-border/80 bg-card shadow-card transition-all duration-200 hover:shadow-elevated',
        inactive && 'opacity-75',
      )}
    >
      {/* Top Virtual Debit/Credit Card Face */}
      <div
        className="relative overflow-hidden px-5 py-4 text-white"
        style={{
          background: inactive
            ? 'linear-gradient(135deg, #334155 0%, #1e293b 100%)'
            : `linear-gradient(135deg, ${accentHex} 0%, color-mix(in srgb, ${accentHex} 68%, #090d16) 100%)`,
        }}
      >
        {/* Subtle decorative circles & sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-10 -top-12 h-36 w-36 rounded-full bg-white/10 blur-xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-12 right-8 h-32 w-32 rounded-full bg-black/15 blur-xl"
        />

        <div className="relative flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 backdrop-blur-sm ring-1 ring-white/25">
              <CreditCard className="h-4 w-4 text-white" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-bold tracking-tight text-white">{bankNameFa}</p>
              <p className="text-[10px] text-white/75">
                {isPreview ? 'پیش‌نمایش زنده کارت' : 'شتاب · کارت مقصد تسویه'}
              </p>
            </div>
          </div>

          {status && (
            <Badge
              dot
              variant={status === 'active' ? 'success' : 'secondary'}
              className={cn(
                'border-white/25 bg-black/25 text-white backdrop-blur-sm',
              )}
            >
              {status === 'active' ? 'فعال' : 'غیرفعال'}
            </Badge>
          )}
        </div>

        {/* EMV Chip + Card Number */}
        <div className="relative mt-5 flex items-center justify-between gap-3">
          {/* Metallic EMV Chip SVG */}
          <svg
            width="32"
            height="24"
            viewBox="0 0 36 26"
            fill="none"
            aria-hidden="true"
            className="shrink-0 opacity-90"
          >
            <rect
              x="0.75"
              y="0.75"
              width="34.5"
              height="24.5"
              rx="4.25"
              fill="#FBBF24"
              fillOpacity="0.28"
              stroke="#FDE68A"
              strokeOpacity="0.75"
              strokeWidth="1.2"
            />
            <path
              d="M12 1V25M24 1V25M1 9H12M1 17H12M24 9H35M24 17H35"
              stroke="#FDE68A"
              strokeOpacity="0.65"
              strokeWidth="1"
            />
          </svg>
          <span className="rounded-md bg-white/15 px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-white/90">
            SHETAB
          </span>
        </div>

        <p
          dir="ltr"
          className="relative mt-3 font-mono text-base font-bold tracking-[0.14em] text-white tabular-nums sm:text-lg"
        >
          {formatDisplayCardDigits(cardNumberDisplay)}
        </p>

        <div className="relative mt-3 flex items-center justify-between gap-2 text-xs">
          <span className="truncate font-medium text-white/95">
            {ownerName?.trim() || 'نام دارنده حساب'}
          </span>
          {createdAt && (
            <span className="shrink-0 text-[10px] text-white/70 tabular-nums">
              ثبت: {toPersianDigits(formatJalaliDateTime(createdAt).split('،')[0] ?? '')}
            </span>
          )}
        </div>
      </div>

      {/* Bottom Details & Actions Surface */}
      <div className="flex flex-1 flex-col justify-between gap-3 p-4">
        <div className="space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/35 px-2.5 py-2">
            <span className="shrink-0 text-[11px] font-medium text-muted-foreground">شماره شبا</span>
            {sheba ? (
              <div className="flex min-w-0 items-center gap-1">
                <span dir="ltr" className="truncate font-mono text-[11px] font-medium text-foreground">
                  {sheba}
                </span>
                {!isPreview && (
                  <CopyButton
                    value={sheba}
                    label="کپی شبا"
                    toastMessage="شماره شبا کپی شد"
                    size="icon"
                    className="h-6 w-6 shrink-0"
                  />
                )}
              </div>
            ) : (
              <span className="text-[11px] text-muted-foreground">ثبت نشده</span>
            )}
          </div>
        </div>

        {actions && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}
