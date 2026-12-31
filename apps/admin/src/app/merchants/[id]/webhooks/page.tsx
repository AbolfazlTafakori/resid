'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw, Webhook } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import * as React from 'react';
import { toast } from 'sonner';
import { AdminShell } from '@/components/admin-shell';
import { MerchantTabs } from '@/components/merchant-tabs';
import { PaginationControls } from '@/components/pagination-controls';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Select } from '@/components/ui/input';
import { QueryErrorBanner, ReadOnlyRoleBanner } from '@/components/ui/query-state';
import { TableSkeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatAdminErrorFa, useAdminPermissions } from '@/lib/admin-auth';
import { bffFetch, buildBffCsvUrl } from '@/lib/api-client';
import { formatJalaliDateTime, toPersianDigits, WEBHOOK_STATUS_FA } from '@/lib/format';

interface WebhookItem {
  id: string;
  order_id: string;
  event: string;
  status: 'pending' | 'sent' | 'failed';
  attempts: number;
  response_code: number | null;
  last_error: string | null;
  sent_at: string | null;
  created_at: string;
}

export default function MerchantWebhooksPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const { canOperate, isSupportOnly } = useAdminPermissions(id);
  const [page, setPage] = React.useState(1);
  const [status, setStatus] = React.useState('');

  const webhooksQuery = useQuery({
    queryKey: ['merchant-webhooks', id, page, status],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), limit: '25' });
      if (status) qs.set('status', status);
      return bffFetch<{ items: WebhookItem[]; total: number }>(
        `merchants/${id}/webhooks?${qs.toString()}`,
      );
    },
  });

  const replayMutation = useMutation({
    mutationFn: (deliveryId: string) =>
      bffFetch(`webhooks/${deliveryId}/replay`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('ارسال مجدد وب‌هوک در صف قرار گرفت');
      void qc.invalidateQueries({ queryKey: ['merchant-webhooks', id] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const items = webhooksQuery.data?.items ?? [];

  return (
    <AdminShell title="گزارش ارسال وب‌هوک‌ها">
      <MerchantTabs merchantId={id} />
      {isSupportOnly && <ReadOnlyRoleBanner />}

      <Card>
        <CardContent className="pt-5">
          <div className="mb-4 flex gap-3">
            <div className="w-44">
              <Select
                aria-label="فیلتر وضعیت وب‌هوک"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">همه وضعیت‌ها</option>
                <option value="pending">در صف</option>
                <option value="sent">ارسال موفق</option>
                <option value="failed">ناموفق</option>
              </Select>
            </div>
          </div>

          {webhooksQuery.isLoading ? (
            <TableSkeleton rows={5} cols={8} />
          ) : webhooksQuery.isError ? (
            <QueryErrorBanner error={webhooksQuery.error} onRetry={() => void webhooksQuery.refetch()} />
          ) : items.length === 0 ? (
            <EmptyState icon={Webhook} title="رکوردی ثبت نشده است" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>رویداد</TableHead>
                  <TableHead>سفارش</TableHead>
                  <TableHead>وضعیت</TableHead>
                  <TableHead>تلاش‌ها</TableHead>
                  <TableHead>کد پاسخ</TableHead>
                  <TableHead>خطا</TableHead>
                  <TableHead>زمان ارسال</TableHead>
                  <TableHead>عملیات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((w) => (
                  <TableRow key={w.id}>
                    <TableCell dir="ltr" className="text-end font-mono text-xs">
                      {w.event}
                    </TableCell>
                    <TableCell className="text-xs">
                      <Link
                        href={`/orders/${w.order_id}`}
                        dir="ltr"
                        className="font-mono text-primary hover:underline"
                      >
                        {w.order_id.slice(0, 8)}...
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          w.status === 'sent'
                            ? 'success'
                            : w.status === 'failed'
                              ? 'destructive'
                              : 'warning'
                        }
                      >
                        {WEBHOOK_STATUS_FA[w.status] ?? w.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="tabular-nums">{toPersianDigits(w.attempts)}</TableCell>
                    <TableCell dir="ltr" className="text-end font-mono text-xs tabular-nums">
                      {w.response_code ? toPersianDigits(w.response_code) : '—'}
                    </TableCell>
                    <TableCell dir="ltr" className="max-w-xs truncate text-end text-xs">
                      {w.last_error ?? '—'}
                    </TableCell>
                    <TableCell className="text-xs tabular-nums">
                      {formatJalaliDateTime(w.sent_at ?? w.created_at)}
                    </TableCell>
                    <TableCell>
                      {canOperate && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => replayMutation.mutate(w.id)}
                          disabled={replayMutation.isPending}
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>ارسال مجدد</span>
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          <PaginationControls
            page={page}
            limit={25}
            total={webhooksQuery.data?.total ?? 0}
            onPageChange={setPage}
            csvUrl={buildBffCsvUrl(`merchants/${id}/webhooks`, { status })}
          />
        </CardContent>
      </Card>
    </AdminShell>
  );
}
