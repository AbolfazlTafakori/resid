'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  CreditCard,
  KeyRound,
  LayoutDashboard,
  Settings,
  Smartphone,
  Users,
  Webhook,
} from 'lucide-react';
import { cn } from '@/lib/format';

export function MerchantTabs({ merchantId }: { merchantId: string }) {
  const pathname = usePathname();
  const tabs = [
    { href: `/merchants/${merchantId}`, label: 'نمای کلی', icon: LayoutDashboard, exact: true },
    { href: `/merchants/${merchantId}/sales`, label: 'فروش و حسابداری', icon: BarChart3, exact: false },
    { href: `/merchants/${merchantId}/users`, label: 'کاربران پذیرنده', icon: Users, exact: false },
    { href: `/merchants/${merchantId}/cards`, label: 'کارت‌های بانکی', icon: CreditCard, exact: false },
    { href: `/merchants/${merchantId}/devices`, label: 'دستگاه‌ها', icon: Smartphone, exact: false },
    { href: `/merchants/${merchantId}/api-keys`, label: 'کلیدهای API', icon: KeyRound, exact: false },
    { href: `/merchants/${merchantId}/webhooks`, label: 'وب‌هوک‌ها', icon: Webhook, exact: false },
    { href: `/merchants/${merchantId}/settings`, label: 'تنظیمات', icon: Settings, exact: false },
  ];

  return (
    <nav
      aria-label="زیربخش‌های فروشنده"
      className="no-scrollbar mb-6 flex gap-1.5 overflow-x-auto rounded-2xl border border-border/80 bg-card p-1.5 shadow-card sm:flex-wrap"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active = tab.exact ? pathname === tab.href : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              active
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
            )}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
