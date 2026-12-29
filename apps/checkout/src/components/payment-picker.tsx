'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, Coins, Globe2, Landmark } from 'lucide-react';
import { coinIcons } from '@resid/shared/coin-icons';

const names: Record<string, string> = {
  USDT: 'تتر',
  ETH: 'اتریوم',
  BTC: 'بیت‌کوین',
  BNB: 'بی‌ان‌بی',
  DOGE: 'دوج‌کوین',
  GRAM: 'گرام',
  TON: 'تون‌کوین',
  TRX: 'ترون',
};
type Item = { key: string; network?: string };
function ItemLabel({ item }: { item: Item }) {
  const local = item.key === 'iran';
  if (!item.network)
    return (
      <>
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
          {local ? <Landmark size={17} /> : <Globe2 size={18} />}
        </span>
        <span>{local ? 'صرافی ایرانی' : 'صرافی غیرایرانی'}</span>
      </>
    );
  return (
    <>
      <span
        aria-hidden="true"
        className="size-8 shrink-0 rounded-full bg-cover"
        style={{ backgroundImage: 'url(' + (coinIcons[item.key] ?? '') + ')' }}
      />
      <span className="flex flex-wrap items-baseline gap-x-1.5">
        <b>{names[item.key]}</b>
        <bdi className="text-xs font-medium text-muted-foreground">{item.key}</bdi>
      </span>
      <bdi
        dir="ltr"
        className="mr-auto rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium leading-5 text-muted-foreground"
      >
        {item.network}
      </bdi>
    </>
  );
}
export function PaymentPicker({
  label,
  items,
  value,
  disabled,
  onChange,
  coin = false,
}: {
  label: string;
  items: Item[];
  value: string;
  disabled: boolean;
  onChange: (key: string) => void;
  coin?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const chosen = items.find((i) => i.key === value);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('focusin', close);
    const current =
      panel.current?.querySelector<HTMLButtonElement>('[aria-selected=true]') ??
      panel.current?.querySelector('button');
    current?.focus({ preventScroll: true });
    current?.scrollIntoView({ block: 'nearest' });
    panel.current?.scrollIntoView({ block: 'nearest' });
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('focusin', close);
    };
  }, [open]);
  return (
    <div
      ref={root}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setOpen(false);
          trigger.current?.focus();
          return;
        }
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
        e.preventDefault();
        if (!open) {
          setOpen(true);
          return;
        }
        const buttons = Array.from(panel.current?.querySelectorAll('button') ?? []);
        const idx = buttons.findIndex((b) => b === document.activeElement);
        const next =
          e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? buttons.length - 1
              : idx + (e.key === 'ArrowDown' ? 1 : -1);
        buttons[(next + buttons.length) % buttons.length]?.focus();
      }}
      className={
        'overflow-hidden rounded-2xl border transition-colors ' +
        (open ? 'border-primary ring-2 ring-primary/10' : 'border-input hover:border-primary/60')
      }
    >
      <button
        type="button"
        ref={trigger}
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
        className="flex min-h-14 w-full items-center gap-2.5 bg-muted/40 px-3 py-2 text-start font-semibold focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
      >
        {chosen ? (
          <ItemLabel item={chosen} />
        ) : (
          <>
            <span className="grid size-8 place-items-center rounded-full bg-muted text-muted-foreground">
              {coin ? <Coins size={18} /> : <Landmark size={18} />}
            </span>
            <span className="text-muted-foreground">{label}</span>
          </>
        )}
        <ChevronDown
          size={17}
          className={
            (chosen && coin ? '' : 'ms-auto ') +
            'shrink-0 text-muted-foreground transition-transform ' +
            (open ? 'rotate-180' : '')
          }
        />
      </button>
      {open && (
        <div
          id={id}
          role="listbox"
          aria-label={label}
          ref={panel}
          className="max-h-[min(17rem,40dvh)] [scrollbar-width:thin] overflow-y-auto overscroll-contain border-t bg-card p-1.5"
        >
          {items.map((item) => (
            <button
              type="button"
              key={item.key}
              role="option"
              aria-selected={value === item.key}
              tabIndex={-1}
              className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2.5 text-start font-medium outline-none hover:bg-muted focus-visible:bg-muted aria-selected:bg-primary/10 aria-selected:text-primary"
              onClick={() => {
                onChange(item.key);
                setOpen(false);
                trigger.current?.focus();
              }}
            >
              <ItemLabel item={item} />
              <span
                className={
                  (!coin ? 'ms-auto ' : '') +
                  'grid size-4 shrink-0 place-items-center rounded-full ' +
                  (value === item.key
                    ? 'bg-primary text-primary-foreground'
                    : 'border border-input')
                }
              >
                {value === item.key && <Check size={12} />}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
