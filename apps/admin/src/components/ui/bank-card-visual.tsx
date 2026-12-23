'use client';

import { findBankEntry } from '@resid/shared';
import { CreditCard } from 'lucide-react';
import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { CopyButton } from '@/components/ui/copy-button';
import { BANK_LABELS_FA, cn, formatJalaliDateTime, toLatinDigits } from '@/lib/format';

const CARD_PALETTES: Record<string, [string, string, string]> = {
  melli: ['#0D5E46', '#083E2F', '#041E17'],
  mellat: ['#9F1239', '#6B0D28', '#2D0612'],
  tejarat: ['#1D4ED8', '#17368F', '#0B1A4A'],
  saman: ['#0284C7', '#065787', '#082A44'],
  pasargad: ['#334155', '#1E293B', '#0B111E'],
  shahr: ['#DC2626', '#8A171B', '#35090D'],
  sepah: ['#1E3A8A', '#17285E', '#0B1330'],
  ayandeh: ['#5B21B6', '#3C167A', '#1A093B'],
  sina: ['#0369A1', '#074970', '#06243A'],
  resalat: ['#047857', '#06523C', '#04291E'],
  enbank: ['#6D28D9', '#481A94', '#210A47'],
  karafarin: ['#0F766E', '#0B4F4A', '#052725'],
  maskan: ['#EA580C', '#9A3412', '#431407'],
  kosar: ['#059669', '#066145', '#043023'],
  iranzamin: ['#1E40AF', '#162D7A', '#0A163D'],
  gardeshgari: ['#C2410C', '#802B0B', '#3B1305'],
  melal: ['#2563EB', '#1B439E', '#0C1F4F'],
  khavarmianeh: ['#0D9488', '#0A5E57', '#042E2B'],
  blubank: ['#2563EB', '#1D3FA3', '#0F1B4C'],
  digipay: ['#1D4ED8', '#1E3A8A', '#0F172A'],
  saderat: ['#1E40AF', '#152B73', '#081338'],
  parsian: ['#B45309', '#78350F', '#361605'],
};

function formatDisplayCardDigits(raw: string): string {
  const clean = toLatinDigits(raw).replace(/\s+/g, '');
  if (/^[0-9*]{16}$/.test(clean)) {
    return `${clean.slice(0, 4)}  ${clean.slice(4, 8)}  ${clean.slice(8, 12)}  ${clean.slice(12, 16)}`;
  }
  if (clean.includes('-')) {
    return clean.replace(/-/g, '  ');
  }
  const digitsOnly = clean.replace(/[^0-9*]/g, '');
  if (digitsOnly.length > 4) {
    return digitsOnly.match(/.{1,4}/g)?.join('  ') ?? clean;
  }
  return clean || '••••  ••••  ••••  ••••';
}

export function BankCardVisual({
  bankCode,
  cardNumberDisplay,
  ownerName,
  sheba,
  status,
  createdAt,
  isPreview = false,
  details,
  actions,
}: {
  bankCode: string;
  cardNumberDisplay: string;
  ownerName?: string;
  sheba?: string;
  status?: 'active' | 'inactive';
  createdAt?: string;
  isPreview?: boolean;
  details?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  const bankEntry = findBankEntry(bankCode);
  const bankNameFa = bankEntry?.nameFa ?? BANK_LABELS_FA[bankCode] ?? bankCode;
  const accentHex = bankEntry?.accentHex ?? '#047857';
  const palette = CARD_PALETTES[bankCode] ?? [
    accentHex,
    `color-mix(in srgb, ${accentHex} 58%, #0f172a)`,
    '#090e1a',
  ];
  const inactive = status === 'inactive';

  return (
    <div
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-2xl border border-border/80 bg-card shadow-card transition-all duration-200 hover:shadow-elevated',
        inactive && 'opacity-75',
      )}
    >
      {/* Photorealistic Debit/Credit Card Face */}
      <div
        className="relative overflow-hidden px-5 py-4 text-white ring-1 ring-inset ring-white/15"
        style={{
          background: inactive
            ? 'linear-gradient(135deg, #334155 0%, #1e293b 55%, #0f172a 100%)'
            : `linear-gradient(135deg, ${palette[0]} 0%, ${palette[1]} 55%, ${palette[2]} 100%)`,
        }}
      >
        {/* Ambient radial sheen & security weave */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-10 -top-12 h-36 w-36 rounded-full bg-white/15 blur-xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-12 right-8 h-32 w-32 rounded-full bg-black/20 blur-xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent"
        />

        <div className="relative flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 backdrop-blur-sm ring-1 ring-white/25">
              <CreditCard className="h-4 w-4 text-white" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-bold tracking-tight text-white">{bankNameFa}</p>
              <p className="text-[10px] text-white/75">
                {isPreview ? 'پیش‌نمایش زنده کارت' : 'شبکه شتاب · کارت مقصد'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="text-white/70"
            >
              <path
                d="M8.5 16.5C10.2 14.3 10.2 9.7 8.5 7.5M12 18.5C14.7 15.1 14.7 8.9 12 5.5M15.5 20.5C19.2 15.9 19.2 8.1 15.5 3.5"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
            {status && (
              <Badge
                dot
                variant={status === 'active' ? 'success' : 'secondary'}
                className="border-white/25 bg-black/25 text-white backdrop-blur-sm"
              >
                {status === 'active' ? 'فعال' : 'غیرفعال'}
              </Badge>
            )}
          </div>
        </div>

        {/* Metallic EMV Chip */}
        <div className="relative mt-4 flex items-center justify-between gap-3">
          <svg
            width="38"
            height="27"
            viewBox="0 0 44 32"
            fill="none"
            aria-hidden="true"
            className="shrink-0 drop-shadow-sm"
          >
            <defs>
              <linearGradient id={`chip-${bankCode}`} x1="0" y1="0" x2="44" y2="32" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FEF08A" />
                <stop offset="50%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#B45309" />
              </linearGradient>
            </defs>
            <rect
              x="0.75"
              y="0.75"
              width="42.5"
              height="30.5"
              rx="5.5"
              fill={`url(#chip-${bankCode})`}
              fillOpacity="0.88"
              stroke="#FEF3C7"
              strokeOpacity="0.75"
              strokeWidth="1.2"
            />
            <path
              d="M15 1V31M29 1V31M1 11H15M1 21H15M29 11H43M29 21H43M15 16H29"
              stroke="#78350F"
              strokeOpacity="0.55"
              strokeWidth="1.15"
            />
          </svg>
          <span className="rounded-md border border-white/20 bg-white/10 px-2 py-0.5 font-mono text-[10px] font-bold tracking-widest text-white/90">
            SHETAB
          </span>
        </div>

        <p
          dir="ltr"
          className="relative mt-3 whitespace-nowrap font-mono text-[15px] font-bold tracking-[0.11em] text-white tabular-nums sm:text-[17px] sm:tracking-[0.13em]"
        >
          {formatDisplayCardDigits(cardNumberDisplay)}
        </p>

        <div className="relative mt-3 flex items-end justify-between gap-2 border-t border-white/15 pt-2.5 text-xs">
          <div className="min-w-0">
            <p className="text-[10px] text-white/70">صاحب حساب</p>
            <p className="truncate font-bold text-white">
              {ownerName?.trim() || 'نام دارنده حساب'}
            </p>
          </div>
          {createdAt && (
            <span className="shrink-0 text-[10px] text-white/75 tabular-nums">
              ثبت: {toLatinDigits(formatJalaliDateTime(createdAt).split('،')[0] ?? '')}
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
          {details}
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
