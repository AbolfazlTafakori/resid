'use client';

import { Command } from 'cmdk';
import {
  AlertTriangle,
  BarChart3,
  Download,
  FileText,
  Layers,
  LayoutDashboard,
  Link2,
  ListChecks,
  MessageSquare,
  Moon,
  QrCode,
  Receipt,
  Regex,
  Search,
  ShoppingBag,
  Smartphone,
  Store,
  Sun,
  Webhook,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import { useTheme } from '@/components/theme-provider';
import { normalizeInputDigits } from '@/lib/format';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function CommandPalette({
  open,
  onOpenChange,
  merchants,
  onSelectMerchant,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  merchants: Array<{ merchantId: string; merchantName: string }>;
  onSelectMerchant: (id: string) => void;
}) {
  const router = useRouter();
  const { resolvedTheme, toggleTheme } = useTheme();
  const [query, setQuery] = React.useState('');

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange]);

  const navigate = (href: string) => {
    onOpenChange(false);
    setQuery('');
    router.push(href);
  };

  const normalizedQuery = normalizeInputDigits(query).trim();

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 pt-[14vh] backdrop-blur-[3px]">
      <div
        role="presentation"
        className="fixed inset-0"
        onClick={() => onOpenChange(false)}
      />
      <Command
        dir="rtl"
        label="پالت دستورات سریع"
        className="relative z-10 w-[calc(100%-2rem)] max-w-xl overflow-hidden rounded-2xl border border-border/90 bg-popover text-popover-foreground shadow-elevated"
      >
        <div className="flex items-center gap-2 border-b px-3.5">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <Command.Input
            autoFocus
            value={query}
            onValueChange={setQuery}
            placeholder="جستجوی صفحات، شناسه سفارش، شماره مرجع یا عملیات..."
            className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
          <kbd className="rounded border bg-muted px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
            ESC
          </kbd>
        </div>

        <Command.List className="max-h-80 overflow-y-auto p-2 text-sm">
          <Command.Empty className="py-6 text-center text-xs text-muted-foreground">
            نتیجه‌ای یافت نشد.
          </Command.Empty>

          {normalizedQuery.length >= 2 && (
            <Command.Group heading="جستجوی مستقیم" className="px-2 py-1.5 text-xs text-muted-foreground">
              {UUID_REGEX.test(normalizedQuery) && (
                <Command.Item
                  value={`order-id-${normalizedQuery}`}
                  onSelect={() => navigate(`/orders/${normalizedQuery}`)}
                  className="mt-1 flex cursor-pointer items-center gap-2.5 rounded-md px-3 py-2 text-foreground aria-selected:bg-accent aria-selected:text-accent-foreground"
                >
                  <ShoppingBag className="h-4 w-4 text-primary" />
                  <span>باز کردن جزئیات سفارش</span>
                  <span dir="ltr" className="ms-auto font-mono text-xs text-muted-foreground">
                    {normalizedQuery.slice(0, 12)}...
                  </span>
                </Command.Item>
              )}
              <Command.Item
                value={`search-orders-${normalizedQuery}`}
                onSelect={() => navigate(`/orders?search=${encodeURIComponent(normalizedQuery)}`)}
                className="mt-1 flex cursor-pointer items-center gap-2.5 rounded-md px-3 py-2 text-foreground aria-selected:bg-accent aria-selected:text-accent-foreground"
              >
                <Search className="h-4 w-4 text-primary" />
                <span>جستجو در سفارش‌ها برای «{query.trim()}»</span>
              </Command.Item>
            </Command.Group>
          )}

          <Command.Group heading="مسیرهای اصلی" className="px-2 py-1.5 text-xs text-muted-foreground">
            {[
              { href: '/dashboard', label: 'داشبورد وضعیت پلتفرم', icon: LayoutDashboard },
              { href: '/orders', label: 'سفارش‌های پرداخت', icon: ShoppingBag },
              { href: '/payment-links', label: 'لینک‌های پرداخت', icon: Link2 },
              { href: '/crypto-deposits', label: 'واریزهای رمزارزی', icon: QrCode },
              { href: '/payment-pages', label: 'صفحه‌های پرداخت', icon: QrCode },
              { href: '/unmatched', label: 'صف پیام‌های مغایر', icon: AlertTriangle },
              { href: '/inbound', label: 'پیامک‌ها و اعلان‌های دریافتی', icon: MessageSquare },
              { href: '/sender-proposals', label: 'پیشنهاد سرشماره', icon: ListChecks },
              { href: '/webhooks', label: 'وب‌هوک‌ها و رویدادها', icon: Webhook },
              { href: '/bank-patterns', label: 'الگوها و بانک‌ها', icon: Regex },
              { href: '/devices', label: 'شبکه سلامت دستگاه‌ها', icon: Smartphone },
              { href: '/releases', label: 'انتشار اپلیکیشن', icon: Download },
              { href: '/sales', label: 'فروش فروشگاه‌ها', icon: BarChart3 },
              { href: '/merchants', label: 'مدیریت فروشندگان', icon: Store },
              { href: '/plans', label: 'پلن‌ها و تعرفه', icon: Layers },
              { href: '/settlement', label: 'گزارش تسویه', icon: Receipt },
              { href: '/audit', label: 'گزارش ممیزی عملیات', icon: FileText },
            ].map((route) => {
              const Icon = route.icon;
              return (
                <Command.Item
                  key={route.href}
                  value={`${route.label} ${route.href}`}
                  onSelect={() => navigate(route.href)}
                  className="mt-0.5 flex cursor-pointer items-center gap-2.5 rounded-md px-3 py-2 text-foreground aria-selected:bg-accent aria-selected:text-accent-foreground"
                >
                  <Icon className="h-4 w-4 text-muted-foreground" />
                  <span>{route.label}</span>
                  <span dir="ltr" className="ms-auto font-mono text-[11px] text-muted-foreground">
                    {route.href}
                  </span>
                </Command.Item>
              );
            })}
          </Command.Group>

          {merchants.length > 1 && (
            <Command.Group heading="تغییر فروشنده فعال" className="px-2 py-1.5 text-xs text-muted-foreground">
              <Command.Item
                value="همه فروشندگان all merchants"
                onSelect={() => {
                  onSelectMerchant('');
                  onOpenChange(false);
                }}
                className="mt-0.5 flex cursor-pointer items-center gap-2.5 rounded-md px-3 py-2 text-foreground aria-selected:bg-accent aria-selected:text-accent-foreground"
              >
                <Store className="h-4 w-4 text-muted-foreground" />
                <span>نمایش همه فروشندگان</span>
              </Command.Item>
              {merchants.map((m) => (
                <Command.Item
                  key={m.merchantId}
                  value={`فروشنده ${m.merchantName}`}
                  onSelect={() => {
                    onSelectMerchant(m.merchantId);
                    onOpenChange(false);
                  }}
                  className="mt-0.5 flex cursor-pointer items-center gap-2.5 rounded-md px-3 py-2 text-foreground aria-selected:bg-accent aria-selected:text-accent-foreground"
                >
                  <Store className="h-4 w-4 text-primary" />
                  <span>فیلتر روی فروشگاه: {m.merchantName}</span>
                </Command.Item>
              ))}
            </Command.Group>
          )}

          <Command.Group heading="تنظیمات ظاهری" className="px-2 py-1.5 text-xs text-muted-foreground">
            <Command.Item
              value="تغییر تم روشن تاریک theme dark light"
              onSelect={() => {
                toggleTheme();
                onOpenChange(false);
              }}
              className="mt-0.5 flex cursor-pointer items-center gap-2.5 rounded-md px-3 py-2 text-foreground aria-selected:bg-accent aria-selected:text-accent-foreground"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4 text-muted-foreground" />
              )}
              <span>{resolvedTheme === 'dark' ? 'تغییر به تم روشن' : 'تغییر به تم تیره'}</span>
            </Command.Item>
          </Command.Group>
        </Command.List>
      </Command>
    </div>
  );
}
