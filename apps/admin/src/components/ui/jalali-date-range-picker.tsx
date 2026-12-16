'use client';

import { Calendar, X } from 'lucide-react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import {
  cn,
  getOffsetJalaliStr,
  getTodayJalaliStr,
  jalaliStringToUtcRange,
  normalizeInputDigits,
  toPersianDigits,
} from '@/lib/format';

export function JalaliDateRangePicker({
  fromJalali,
  toJalali,
  onChange,
  className,
}: {
  fromJalali: string;
  toJalali: string;
  onChange: (next: { from: string; to: string }) => void;
  className?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [draftFrom, setDraftFrom] = React.useState(fromJalali);
  const [draftTo, setDraftTo] = React.useState(toJalali);
  const [error, setError] = React.useState<string | null>(null);
  const containerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    setDraftFrom(fromJalali);
    setDraftTo(toJalali);
  }, [fromJalali, toJalali]);

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [open]);

  const applyDraft = () => {
    const cleanFrom = normalizeInputDigits(draftFrom).trim();
    const cleanTo = normalizeInputDigits(draftTo).trim();
    if (cleanFrom && !jalaliStringToUtcRange(cleanFrom, 'start')) {
      setError('فرمت تاریخ شروع نامعتبر است (مثال: ۱۴۰۴/۰۱/۱۵)');
      return;
    }
    if (cleanTo && !jalaliStringToUtcRange(cleanTo, 'end')) {
      setError('فرمت تاریخ پایان نامعتبر است (مثال: ۱۴۰۴/۰۱/۲۰)');
      return;
    }
    setError(null);
    onChange({ from: cleanFrom, to: cleanTo });
    setOpen(false);
  };

  const applyPreset = (daysAgo: number | null) => {
    setError(null);
    if (daysAgo === null) {
      onChange({ from: '', to: '' });
    } else {
      const today = getTodayJalaliStr();
      const start = getOffsetJalaliStr(daysAgo);
      onChange({ from: start, to: today });
    }
    setOpen(false);
  };

  const label =
    fromJalali || toJalali
      ? `${fromJalali ? toPersianDigits(fromJalali) : 'ابتدا'} تا ${toJalali ? toPersianDigits(toJalali) : 'اکنون'}`
      : 'بازه تاریخ شمسی';

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((prev) => !prev)}
        className={cn('h-9 w-full justify-between gap-2 font-normal', (fromJalali || toJalali) && 'border-primary/50 text-foreground')}
      >
        <span className="flex items-center gap-2 truncate">
          <Calendar className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="truncate tabular-nums">{label}</span>
        </span>
        {(fromJalali || toJalali) && (
          <span
            role="button"
            tabIndex={0}
            aria-label="پاک کردن بازه تاریخ"
            onClick={(e) => {
              e.stopPropagation();
              onChange({ from: '', to: '' });
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.stopPropagation();
                onChange({ from: '', to: '' });
              }
            }}
            className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-3 w-3" />
          </span>
        )}
      </Button>

      {open && (
        <div
          role="dialog"
          aria-label="انتخاب بازه تاریخ شمسی"
          className="absolute end-0 top-11 z-40 w-80 rounded-xl border border-border/90 bg-popover p-4 text-popover-foreground shadow-elevated"
        >
          <div className="mb-3 flex flex-wrap gap-1.5">
            <Button type="button" size="sm" variant="secondary" onClick={() => applyPreset(0)}>
              امروز
            </Button>
            <Button type="button" size="sm" variant="secondary" onClick={() => applyPreset(6)}>
              ۷ روز اخیر
            </Button>
            <Button type="button" size="sm" variant="secondary" onClick={() => applyPreset(29)}>
              ۳۰ روز اخیر
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => applyPreset(null)}>
              همه
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <Label htmlFor="jalali-from" className="text-xs">
                از تاریخ (شمسی)
              </Label>
              <Input
                id="jalali-from"
                dir="ltr"
                placeholder="1405/09/01"
                value={draftFrom}
                onChange={(e) => setDraftFrom(e.target.value)}
                className="h-8 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="jalali-to" className="text-xs">
                تا تاریخ (شمسی)
              </Label>
              <Input
                id="jalali-to"
                dir="ltr"
                placeholder="1405/09/15"
                value={draftTo}
                onChange={(e) => setDraftTo(e.target.value)}
                className="h-8 text-xs font-mono"
              />
            </div>
          </div>

          {error && <p className="mt-2 text-xs text-destructive">{error}</p>}

          <div className="mt-3 flex justify-end gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => setOpen(false)}>
              بستن
            </Button>
            <Button type="button" size="sm" onClick={applyDraft}>
              اعمال بازه
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
