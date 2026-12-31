'use client';

import { useQuery } from '@tanstack/react-query';
import { Eye, FileText, RotateCcw, ShieldCheck } from 'lucide-react';
import * as React from 'react';
import { AdminShell } from '@/components/admin-shell';
import { useMerchantScope } from '@/components/merchant-scope';
import { PaginationControls } from '@/components/pagination-controls';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { CopyButton } from '@/components/ui/copy-button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { QueryErrorBanner } from '@/components/ui/query-state';
import { TableSkeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { bffFetch, buildBffCsvUrl } from '@/lib/api-client';
import { formatJalaliDateTime } from '@/lib/format';

interface AuditItem {
  id: string;
  actorUserId: string | null;
  merchantId: string | null;
  action: string;
  entity: string;
  entityId: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  ip: string | null;
  createdAt: string;
}

interface DiffEntry {
  key: string;
  kind: 'added' | 'removed' | 'changed' | 'same';
  beforeVal: string;
  afterVal: string;
}

function buildJsonDiff(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
): DiffEntry[] {
  const keys = Array.from(
    new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]),
  ).sort();
  return keys.map((key) => {
    const hasBefore = before !== null && key in before;
    const hasAfter = after !== null && key in after;
    const bStr = hasBefore ? JSON.stringify(before[key]) : '—';
    const aStr = hasAfter ? JSON.stringify(after[key]) : '—';
    if (!hasBefore && hasAfter) {
      return { key, kind: 'added', beforeVal: bStr, afterVal: aStr };
    }
    if (hasBefore && !hasAfter) {
      return { key, kind: 'removed', beforeVal: bStr, afterVal: aStr };
    }
    return {
      key,
      kind: bStr === aStr ? 'same' : 'changed',
      beforeVal: bStr,
      afterVal: aStr,
    };
  });
}

export default function AuditPage() {
  const { merchantId } = useMerchantScope();
  const [page, setPage] = React.useState(1);
  const [entity, setEntity] = React.useState('');
  const [action, setAction] = React.useState('');
  const [selectedAudit, setSelectedAudit] = React.useState<AuditItem | null>(null);

  const query = useQuery({
    queryKey: ['audit', merchantId, page, entity, action],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), limit: '25' });
      if (merchantId) qs.set('merchant_id', merchantId);
      if (entity.trim()) qs.set('entity', entity.trim());
      if (action.trim()) qs.set('action', action.trim());
      return bffFetch<{ items: AuditItem[]; total: number }>(`audit?${qs.toString()}`);
    },
  });

  const items = query.data?.items ?? [];

  return (
    <AdminShell
      title="گزارش ممیزی عملیات (Audit Log)"
      subtitle="ثبت تمام تغییرات مدیریتی با جزئیات مقادیر قبل و بعد و نشانی IP عامل"
      actions={
        (entity || action) && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setEntity('');
              setAction('');
              setPage(1);
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>پاک کردن فیلترها</span>
          </Button>
        )
      }
    >
      <Card>
        <CardContent className="pt-5">
          <div className="mb-4 flex flex-wrap gap-3">
            <Input
              aria-label="فیلتر موجودیت"
              dir="ltr"
              className="max-w-xs font-mono text-xs"
              placeholder="موجودیت (merchant, card, order, device...)"
              value={entity}
              onChange={(e) => {
                setEntity(e.target.value);
                setPage(1);
              }}
            />
            <Input
              aria-label="فیلتر عملیات"
              dir="ltr"
              className="max-w-xs font-mono text-xs"
              placeholder="عملیات (order.cancel, device.re_pair...)"
              value={action}
              onChange={(e) => {
                setAction(e.target.value);
                setPage(1);
              }}
            />
          </div>

          {query.isLoading ? (
            <TableSkeleton rows={6} cols={6} />
          ) : query.isError ? (
            <QueryErrorBanner
              error={query.error}
              title="دریافت گزارش ممیزی انجام نشد."
              onRetry={() => void query.refetch()}
            />
          ) : items.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="رکورد ممیزی یافت نشد"
              description="با فیلترهای انتخابی هیچ رویدادی ثبت نشده است."
            />
          ) : (
            <>
              <div className="grid gap-3 md:hidden">
                {items.map((item) => (
                  <div key={item.id} className="space-y-2 rounded-2xl border border-border/80 bg-card p-4 shadow-card">
                    <div className="flex items-start justify-between gap-2">
                      <Badge variant="outline" dir="ltr" className="font-mono text-[11px]">
                        {item.action}
                      </Badge>
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        {formatJalaliDateTime(item.createdAt)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span dir="ltr" className="font-mono">{item.entity} · {item.entityId.slice(0, 12)}...</span>
                      <span dir="ltr" className="font-mono">{item.ip ?? '—'}</span>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="w-full"
                      onClick={() => setSelectedAudit(item)}
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>جزئیات و تغییرات</span>
                    </Button>
                  </div>
                ))}
              </div>
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>زمان (شمسی)</TableHead>
                      <TableHead>عملیات</TableHead>
                      <TableHead>موجودیت</TableHead>
                      <TableHead>شناسه</TableHead>
                      <TableHead>IP</TableHead>
                      <TableHead>تغییرات (Diff)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="text-xs tabular-nums">
                          {formatJalaliDateTime(item.createdAt)}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" dir="ltr" className="font-mono text-[11px]">
                            {item.action}
                          </Badge>
                        </TableCell>
                        <TableCell dir="ltr" className="text-end font-mono text-xs">
                          {item.entity}
                        </TableCell>
                        <TableCell dir="ltr" className="text-end font-mono text-xs text-muted-foreground">
                          {item.entityId.slice(0, 12)}...
                        </TableCell>
                        <TableCell dir="ltr" className="text-end font-mono text-xs">
                          {item.ip ?? '—'}
                        </TableCell>
                        <TableCell>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setSelectedAudit(item)}
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>مشاهده جزئیات و Diff</span>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}

          <PaginationControls
            page={page}
            limit={25}
            total={query.data?.total ?? 0}
            onPageChange={setPage}
            csvUrl={buildBffCsvUrl('audit', {
              merchant_id: merchantId || undefined,
              entity: entity.trim() || undefined,
              action: action.trim() || undefined,
            })}
          />
        </CardContent>
      </Card>

      <Dialog
        open={selectedAudit !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedAudit(null);
        }}
      >
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>جزئیات رویداد ممیزی</span>
            </DialogTitle>
            <DialogDescription>
              مقادیر حساس (نظیر رمز عبور، کلیدهای مخفی و امضاها) در گزارش ممیزی ذخیره یا بازنمایی نمی‌شوند.
            </DialogDescription>
          </DialogHeader>
          {selectedAudit && (() => {
            const diffs = buildJsonDiff(selectedAudit.before, selectedAudit.after);
            return (
              <div className="max-h-[75vh] space-y-4 overflow-y-auto text-xs pe-1">
                <div className="grid gap-2 rounded-xl border bg-muted/35 p-3 sm:grid-cols-2">
                  <div>عملیات: <Badge variant="outline" dir="ltr" className="font-mono">{selectedAudit.action}</Badge></div>
                  <div>زمان: <span className="tabular-nums font-medium">{formatJalaliDateTime(selectedAudit.createdAt)}</span></div>
                  <div>موجودیت: <code dir="ltr" className="font-mono">{selectedAudit.entity} ({selectedAudit.entityId})</code></div>
                  <div>شناسه عامل / IP: <code dir="ltr" className="font-mono">{selectedAudit.actorUserId ?? 'system'} · {selectedAudit.ip ?? '—'}</code></div>
                </div>

                {diffs.length === 0 ? (
                  <p className="rounded-xl border border-dashed py-6 text-center text-muted-foreground">
                    این رویداد فاقد ساختار تغییر قبل/بعد (Diff) است.
                  </p>
                ) : (
                  <div dir="ltr" className="overflow-x-auto rounded-xl border bg-card">
                    <table className="w-full text-left font-mono text-xs">
                      <thead>
                        <tr className="border-b bg-muted/60 text-muted-foreground">
                          <th className="px-3 py-2">Field</th>
                          <th className="px-3 py-2">Before</th>
                          <th className="px-3 py-2">After</th>
                        </tr>
                      </thead>
                      <tbody>
                        {diffs.map((d) => (
                          <tr
                            key={d.key}
                            className={
                              d.kind === 'added'
                                ? 'bg-emerald-500/10'
                                : d.kind === 'removed'
                                  ? 'bg-red-500/10'
                                  : d.kind === 'changed'
                                    ? 'bg-amber-500/10'
                                    : ''
                            }
                          >
                            <td className="border-b px-3 py-1.5 font-semibold">{d.key}</td>
                            <td className="border-b px-3 py-1.5 text-muted-foreground break-all">
                              {d.beforeVal}
                            </td>
                            <td className="border-b px-3 py-1.5 break-all">{d.afterVal}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-muted-foreground">داده ساختاریافته (JSON)</span>
                    <CopyButton
                      value={JSON.stringify(selectedAudit, null, 2)}
                      label="کپی JSON"
                      toastMessage="جزئیات ممیزی کپی شد"
                      variant="outline"
                      showText
                    />
                  </div>
                  <pre dir="ltr" className="max-h-52 overflow-auto rounded-xl border bg-muted/40 p-3 font-mono text-[11px]">
                    {JSON.stringify({ before: selectedAudit.before, after: selectedAudit.after }, null, 2)}
                  </pre>
                </div>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>
    </AdminShell>
  );
}
