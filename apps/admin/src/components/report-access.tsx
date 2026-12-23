'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Smartphone, Trash2 } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CopyButton } from '@/components/ui/copy-button';
import { Input, Label } from '@/components/ui/input';
import { formatRelativeTimeFa } from '@/lib/format';

interface ReportViewer {
  id: string;
  label: string;
  connected: boolean;
  code_expires_at: string | null;
  last_seen_at: string | null;
}

interface IssuedAccess extends ReportViewer {
  access_code: string;
  server_url: string | null;
}

type Fetcher = <T>(path: string, init?: RequestInit) => Promise<T>;

function CopyRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0 text-xs">
        <span className="text-muted-foreground">{label}: </span>
        <bdi dir="ltr" className="break-all font-mono text-base font-bold">
          {value}
        </bdi>
      </div>
      <CopyButton value={value} label={`کپی ${label}`} toastMessage={`${label} کپی شد`} variant="outline" showText />
    </div>
  );
}

function viewerState(viewer: ReportViewer): { text: string; variant: 'success' | 'warning' | 'secondary' } {
  if (viewer.connected) {
    return { text: `آخرین بازدید ${formatRelativeTimeFa(viewer.last_seen_at)}`, variant: 'success' };
  }
  const waiting = viewer.code_expires_at && new Date(viewer.code_expires_at) > new Date();
  return waiting
    ? { text: 'منتظر وارد کردن کد', variant: 'warning' }
    : { text: 'کد منقضی شده', variant: 'secondary' };
}

/** Phones that can read this shop's sales in the app. `path` is the shop's report-viewers endpoint. */
export function ReportAccess({ fetcher, path }: { fetcher: Fetcher; path: string }) {
  const qc = useQueryClient();
  const queryKey = ['report-viewers', path];
  const [label, setLabel] = React.useState('');
  const [issued, setIssued] = React.useState<IssuedAccess | null>(null);
  const [target, setTarget] = React.useState<ReportViewer | null>(null);

  const viewers = useQuery({
    queryKey,
    queryFn: () => fetcher<{ items: ReportViewer[] }>(path),
    refetchInterval: issued ? 5_000 : false,
  });
  const items = viewers.data?.items ?? [];
  const justConnected = Boolean(items.find((viewer) => viewer.id === issued?.id)?.connected);

  const create = useMutation({
    mutationFn: () =>
      fetcher<IssuedAccess>(path, { method: 'POST', body: JSON.stringify({ label: label.trim() }) }),
    onSuccess: (access) => {
      setIssued(access);
      setLabel('');
      void qc.invalidateQueries({ queryKey });
    },
    onError: (err) => toast.error(err.message),
  });

  const revoke = useMutation({
    mutationFn: (id: string) => fetcher(`${path}/${id}`, { method: 'DELETE' }),
    onSuccess: (_result, id) => {
      toast.success('دسترسی قطع شد');
      setTarget(null);
      if (issued?.id === id) setIssued(null);
      void qc.invalidateQueries({ queryKey });
    },
    onError: (err) => toast.error(err.message),
  });

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle>دیدن فروش این فروشگاه در اپ موبایل</CardTitle>
        <CardDescription>
          برای هر گوشی یک کد بسازید و در بخش «فروش» اپ وارد کنید. آن گوشی فقط فروش همین فروشگاه را
          می‌بیند و نمی‌تواند چیزی را تغییر دهد.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
        >
          <div className="min-w-52 flex-1 space-y-1.5 sm:max-w-xs">
            <Label htmlFor="ra-label">این گوشی مال کیست؟</Label>
            <Input
              id="ra-label"
              required
              maxLength={120}
              placeholder="مثلاً حسابدار"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={create.isPending}>
            {create.isPending ? 'در حال ساخت...' : 'ساخت کد دسترسی'}
          </Button>
        </form>

        {issued && !justConnected && (
          <div className="space-y-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-4" role="status">
            {issued.server_url && <CopyRow label="آدرس سرور" value={issued.server_url} />}
            <CopyRow label="کد دسترسی" value={issued.access_code} />
            <p className="text-xs text-muted-foreground">
              این کد 10 دقیقه اعتبار دارد، فقط یک بار کار می‌کند و دوباره نمایش داده نمی‌شود.
            </p>
          </div>
        )}
        {justConnected && (
          <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400" role="status">
            گوشی «{issued?.label}» وصل شد.
          </p>
        )}

        {items.length > 0 && (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {items.map((viewer) => {
              const state = viewerState(viewer);
              return (
                <li key={viewer.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                  <Smartphone className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span className="min-w-24 flex-1 break-words font-medium">{viewer.label}</span>
                  <Badge variant={state.variant}>{state.text}</Badge>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    aria-label={`قطع دسترسی ${viewer.label}`}
                    onClick={() => setTarget(viewer)}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>قطع دسترسی</span>
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>

      <ConfirmDialog
        open={target !== null}
        onOpenChange={(open) => {
          if (!open) setTarget(null);
        }}
        title="قطع دسترسی"
        description={`«${target?.label ?? ''}» دیگر فروش این فروشگاه را نمی‌بیند. برای وصل شدن دوباره باید کد تازه بسازید.`}
        confirmLabel="قطع دسترسی"
        loading={revoke.isPending}
        onConfirm={() => {
          if (target) revoke.mutate(target.id);
        }}
      />
    </Card>
  );
}
