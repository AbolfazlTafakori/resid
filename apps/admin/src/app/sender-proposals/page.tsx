'use client';

import { isPersonalMobileSender } from '@resid/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, CheckCircle2, ListChecks } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { AdminShell } from '@/components/admin-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Select } from '@/components/ui/input';
import { TableSkeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { bffFetch } from '@/lib/api-client';
import { BANK_LABELS_FA, buildConfirmDescriptionFa, formatJalaliDateTime } from '@/lib/format';

interface ProposalItem {
  id: string;
  merchant_id: string;
  merchant_name?: string;
  inbound_id: string | null;
  bank_code: string;
  sender: string;
  note: string | null;
  status: 'pending' | 'approved' | 'rejected';
  reviewed_at: string | null;
  created_at: string;
}

const STATUS_BADGE: Record<string, { label: string; variant: 'warning' | 'success' | 'destructive' }> = {
  pending: { label: 'در انتظار بررسی', variant: 'warning' },
  approved: { label: 'تایید و به وایت‌لیست افزوده شد', variant: 'success' },
  rejected: { label: 'رد شده', variant: 'destructive' },
};

export default function SenderProposalsPage() {
  const qc = useQueryClient();
  const [status, setStatus] = React.useState('pending');
  const [notes, setNotes] = React.useState<Record<string, string>>({});
  const [riskyApproval, setRiskyApproval] = React.useState<ProposalItem | null>(null);

  const query = useQuery({
    queryKey: ['sender-proposals', status],
    queryFn: () => {
      const suffix = status ? `?status=${encodeURIComponent(status)}` : '';
      return bffFetch<{ items: ProposalItem[] }>(`sender-proposals${suffix}`);
    },
  });

  const reviewMutation = useMutation({
    mutationFn: ({ id, action, note }: { id: string; action: 'approve' | 'reject'; note?: string }) =>
      bffFetch(`sender-proposals/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ action, note: note?.trim() || undefined }),
      }),
    onSuccess: (_res, vars) => {
      toast.success(
        vars.action === 'approve'
          ? 'فرستنده به فهرست سفید الگوی بانک اضافه شد'
          : 'پیشنهاد رد شد',
      );
      void qc.invalidateQueries({ queryKey: ['sender-proposals'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const items = query.data?.items ?? [];
  const approve = (p: ProposalItem) =>
    reviewMutation.mutate({ id: p.id, action: 'approve', note: notes[p.id] });

  return (
    <AdminShell
      title="پیشنهادهای فرستنده پیامک"
      subtitle="بررسی درخواست‌های پذیرندگان برای افزودن سرشماره یا پکیج جدید به الگوی بانک‌ها"
    >
      <Card>
        <CardContent className="pt-5">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <div className="w-44">
              <Select
                aria-label="فیلتر وضعیت پیشنهادها"
                className="text-xs"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="pending">در انتظار بررسی</option>
                <option value="approved">تاییدشده</option>
                <option value="rejected">ردشده</option>
                <option value="">همه</option>
              </Select>
            </div>
          </div>

          {query.isLoading ? (
            <TableSkeleton rows={4} cols={6} />
          ) : items.length === 0 ? (
            <EmptyState
              icon={ListChecks}
              title="پیشنهادی یافت نشد"
              description="وقتی پذیرنده در صفحه پیامک‌ها دکمه «رفع مشکل / پیشنهاد فرستنده» را بزند، اینجا نمایش داده می‌شود."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>فروشنده</TableHead>
                  <TableHead>بانک</TableHead>
                  <TableHead>فرستنده پیشنهادی</TableHead>
                  <TableHead>توضیح</TableHead>
                  <TableHead>وضعیت / زمان</TableHead>
                  <TableHead>تصمیم</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((p) => {
                  const st = STATUS_BADGE[p.status] ?? { label: p.status, variant: 'warning' as const };
                  return (
                    <TableRow key={p.id}>
                      <TableCell className="text-xs font-medium">
                        {p.merchant_name ?? p.merchant_id}
                      </TableCell>
                      <TableCell className="text-xs">
                        {BANK_LABELS_FA[p.bank_code] ?? p.bank_code}
                      </TableCell>
                      <TableCell dir="ltr" className="font-mono text-xs font-semibold">
                        {p.sender}
                      </TableCell>
                      <TableCell className="max-w-xs text-xs text-muted-foreground">
                        {p.note ?? '—'}
                      </TableCell>
                      <TableCell className="space-y-1">
                        <Badge variant={st.variant}>{st.label}</Badge>
                        <div className="text-[11px] text-muted-foreground tabular-nums">
                          {formatJalaliDateTime(p.created_at)}
                        </div>
                      </TableCell>
                      <TableCell>
                        {p.status === 'pending' ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Input
                              placeholder="یادداشت (اختیاری)"
                              className="h-8 w-36 text-xs"
                              value={notes[p.id] ?? ''}
                              onChange={(e) =>
                                setNotes((prev) => ({ ...prev, [p.id]: e.target.value }))
                              }
                            />
                            <Button
                              type="button"
                              size="sm"
                              disabled={reviewMutation.isPending}
                              onClick={() =>
                                isPersonalMobileSender(p.sender) ? setRiskyApproval(p) : approve(p)
                              }
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>تایید</span>
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              disabled={reviewMutation.isPending}
                              onClick={() =>
                                reviewMutation.mutate({
                                  id: p.id,
                                  action: 'reject',
                                  note: notes[p.id],
                                })
                              }
                            >
                              <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>رد</span>
                            </Button>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {formatJalaliDateTime(p.reviewed_at)}
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(riskyApproval)}
        onOpenChange={(open) => {
          if (!open) setRiskyApproval(null);
        }}
        title="ثبت شماره شخصی به‌عنوان بانک"
        description={buildConfirmDescriptionFa(
          'پس از ثبت، واریزهای اعلام‌شده از این شماره خودکار تأیید می‌شوند. ادامه می‌دهید؟',
          'UNTRUSTED_SENDER',
        )}
        confirmLabel="بله، ثبت شود"
        onConfirm={() => {
          if (riskyApproval) approve(riskyApproval);
          setRiskyApproval(null);
        }}
      />
    </AdminShell>
  );
}
