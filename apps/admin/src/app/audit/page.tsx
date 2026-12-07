'use client';

import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronUp, FileText, RotateCcw } from 'lucide-react';
import * as React from 'react';
import { AdminShell } from '@/components/admin-shell';
import { useMerchantScope } from '@/components/merchant-scope';
import { PaginationControls } from '@/components/pagination-controls';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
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
  const [expanded, setExpanded] = React.useState<Record<string, boolean>>({});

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
          ) : items.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="رکورد ممیزی یافت نشد"
              description="با فیلترهای انتخابی هیچ رویدادی ثبت نشده است."
            />
          ) : (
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
                {items.map((item) => {
                  const isOpen = Boolean(expanded[item.id]);
                  const diffs = buildJsonDiff(item.before, item.after);
                  return (
                    <React.Fragment key={item.id}>
                      <TableRow>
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
                            variant="ghost"
                            onClick={() =>
                              setExpanded((prev) => ({
                                ...prev,
                                [item.id]: !prev[item.id],
                              }))
                            }
                          >
                            {isOpen ? (
                              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>مشاهده تغییرات</span>
                          </Button>
                        </TableCell>
                      </TableRow>
                      {isOpen && (
                        <TableRow className="bg-muted/30 hover:bg-muted/30">
                          <TableCell colSpan={6} className="p-4">
                            {diffs.length === 0 ? (
                              <p className="text-xs text-muted-foreground">بدون داده تغییری</p>
                            ) : (
                              <div dir="ltr" className="overflow-x-auto rounded-md border bg-card">
                                <table className="w-full text-left font-mono text-xs">
                                  <thead>
                                    <tr className="border-b bg-muted/60 text-muted-foreground">
                                      <th className="px-3 py-1.5">Field</th>
                                      <th className="px-3 py-1.5">Before</th>
                                      <th className="px-3 py-1.5">After</th>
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
                                        <td className="border-b px-3 py-1 font-semibold">{d.key}</td>
                                        <td className="border-b px-3 py-1 text-muted-foreground">
                                          {d.beforeVal}
                                        </td>
                                        <td className="border-b px-3 py-1">{d.afterVal}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </TableCell>
                        </TableRow>
                      )}
                    </React.Fragment>
                  );
                })}
              </TableBody>
            </Table>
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
    </AdminShell>
  );
}
