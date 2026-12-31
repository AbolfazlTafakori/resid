import type { LucideIcon } from 'lucide-react';
import { ArrowUpLeft } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/format';

export type StatTone = 'blue' | 'emerald' | 'sky' | 'amber' | 'rose' | 'slate';

const TONE_CLASSES: Record<
  StatTone,
  { iconBg: string; value: string; accentBar: string }
> = {
  blue: {
    iconBg: 'bg-primary/10 text-primary ring-1 ring-primary/20',
    value: 'text-primary',
    accentBar: 'from-primary/80 via-brand-sky/35 to-transparent',
  },
  emerald: {
    iconBg: 'bg-emerald-500/12 text-emerald-700 ring-1 ring-emerald-500/20 dark:bg-emerald-500/15 dark:text-emerald-400',
    value: 'text-emerald-700 dark:text-emerald-400',
    accentBar: 'from-emerald-500/70 via-emerald-500/20 to-transparent',
  },
  sky: {
    iconBg: 'bg-sky-500/12 text-sky-700 ring-1 ring-sky-500/20 dark:bg-sky-500/15 dark:text-sky-400',
    value: 'text-sky-700 dark:text-sky-400',
    accentBar: 'from-brand-sky/75 via-brand-cyan/25 to-transparent',
  },
  amber: {
    iconBg: 'bg-amber-500/12 text-amber-700 ring-1 ring-amber-500/25 dark:bg-amber-500/15 dark:text-amber-400',
    value: 'text-amber-700 dark:text-amber-400',
    accentBar: 'from-amber-500/70 via-amber-500/20 to-transparent',
  },
  rose: {
    iconBg: 'bg-red-500/12 text-red-700 ring-1 ring-red-500/20 dark:bg-red-500/15 dark:text-red-400',
    value: 'text-red-700 dark:text-red-400',
    accentBar: 'from-red-500/70 via-red-500/20 to-transparent',
  },
  slate: {
    iconBg: 'bg-muted text-muted-foreground ring-1 ring-border/70',
    value: 'text-foreground',
    accentBar: 'from-border via-border/30 to-transparent',
  },
};

export function StatCard({
  href,
  title,
  value,
  unit,
  remainderBadge,
  sub,
  icon: Icon,
  tone = 'blue',
  loading = false,
}: {
  href?: string;
  title: string;
  value: string | null;
  unit?: string;
  remainderBadge?: string | null;
  sub?: React.ReactNode;
  icon: LucideIcon;
  tone?: StatTone;
  loading?: boolean;
}) {
  const styles = TONE_CLASSES[tone];

  const cardInner = (
    <Card
      variant={href ? 'interactive' : 'default'}
      className="relative h-full overflow-hidden rounded-2xl"
    >
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-l',
          styles.accentBar,
        )}
      />
      <CardContent className="flex h-full flex-col justify-between gap-3 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="text-xs font-medium text-muted-foreground">{title}</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {href && (
              <ArrowUpLeft
                className="h-3.5 w-3.5 text-muted-foreground opacity-0 transition-all duration-150 group-hover:-translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary group-hover:opacity-100"
                aria-hidden="true"
              />
            )}
            <div
              className={cn(
                'flex h-9 w-9 items-center justify-center rounded-xl transition-transform duration-150 group-hover:scale-105',
                styles.iconBg,
              )}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
        </div>

        <div>
          {loading || value === null ? (
            <Skeleton className="h-8 w-36" />
          ) : (
            <div className="flex flex-wrap items-baseline gap-1.5 tabular-nums">
              <span className={cn('text-2xl font-extrabold tracking-tight leading-none', styles.value)}>
                {value}
              </span>
              {unit && (
                <span className="text-xs font-semibold text-muted-foreground">{unit}</span>
              )}
              {remainderBadge && (
                <span className="inline-flex items-center rounded-md bg-muted/80 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                  {remainderBadge}
                </span>
              )}
            </div>
          )}
          <div className="mt-2 text-[11px] leading-relaxed text-muted-foreground tabular-nums">
            {loading || value === null ? <Skeleton className="h-3.5 w-40" /> : sub}
          </div>
        </div>
      </CardContent>
    </Card>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="group block h-full rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {cardInner}
      </Link>
    );
  }

  return cardInner;
}
