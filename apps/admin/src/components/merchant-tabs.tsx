'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/format';

export function MerchantTabs({ merchantId }: { merchantId: string }) {
  const pathname = usePathname();
  const tabs = [
    { href: `/merchants/${merchantId}`, label: 'نمای کلی', exact: true },
    { href: `/merchants/${merchantId}/users`, label: 'کاربران پذیرنده', exact: false },
    { href: `/merchants/${merchantId}/cards`, label: 'کارت‌های بانکی', exact: false },
    { href: `/merchants/${merchantId}/devices`, label: 'دستگاه‌ها', exact: false },
    { href: `/merchants/${merchantId}/api-keys`, label: 'کلیدهای API', exact: false },
    { href: `/merchants/${merchantId}/webhooks`, label: 'وب‌هوک‌ها', exact: false },
    { href: `/merchants/${merchantId}/settings`, label: 'تنظیمات', exact: false },
  ];

  return (
    <nav
      aria-label="زیربخش‌های فروشنده"
      className="mb-6 flex flex-wrap gap-1.5 border-b pb-3"
    >
      {tabs.map((tab) => {
        const active = tab.exact ? pathname === tab.href : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              active
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
