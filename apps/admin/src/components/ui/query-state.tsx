'use client';

import { AlertTriangle, RefreshCw, ShieldAlert } from 'lucide-react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { formatAdminErrorFa } from '@/lib/admin-auth';
import { BffApiError } from '@/lib/api-client';
import { cn } from '@/lib/format';

export function QueryErrorBanner({
  error,
  title,
  onRetry,
  className,
}: {
  error: unknown;
  title?: string;
  onRetry?: () => void;
  className?: string;
}) {
  const isForbidden = error instanceof BffApiError && error.status === 403;
  const Icon = isForbidden ? ShieldAlert : AlertTriangle;

  return (
    <div
      role="alert"
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-xs',
        isForbidden
          ? 'border-amber-300/80 bg-amber-50/90 text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/45 dark:text-amber-100'
          : 'border-destructive/40 bg-destructive/8 text-destructive dark:border-destructive/50 dark:bg-destructive/15',
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div className="space-y-0.5">
          {title && <p className="font-bold">{title}</p>}
          <p className="leading-relaxed">
            {formatAdminErrorFa(error)}
            {error instanceof BffApiError && error.status > 0 && (
              <span className="ms-2 inline-block rounded bg-black/5 px-1.5 py-0.5 font-mono text-[10px] dark:bg-white/10">
                <bdi dir="ltr">HTTP {error.status}</bdi>
              </span>
            )}
          </p>
        </div>
      </div>
      {onRetry && !isForbidden && (
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>تلاش دوباره</span>
        </Button>
      )}
    </div>
  );
}

export function ReadOnlyRoleBanner({
  roleLabel = 'پشتیبان',
  className,
}: {
  roleLabel?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      className={cn(
        'mb-4 flex items-center gap-2.5 rounded-xl border border-info/30 bg-info/8 px-3.5 py-2.5 text-xs text-foreground dark:bg-info/15',
        className,
      )}
    >
      <ShieldAlert className="h-4 w-4 shrink-0 text-info" aria-hidden="true" />
      <span>
        سطح دسترسی شما در این نما <strong>«{roleLabel}»</strong> (فقط‌خواندنی برای عملیات مالی و حساس) است.
      </span>
    </div>
  );
}
