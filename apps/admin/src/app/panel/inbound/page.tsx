'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { HelpCircle, MessageSquare, RefreshCw } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { MerchantShell } from '@/components/merchant-shell';
import { PaginationControls } from '@/components/pagination-controls';
import { FailureReasonText } from '@/components/transaction-failure';
import { TransactionKindBadge } from '@/components/transaction-kind-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Label, Select } from '@/components/ui/input';
import { TableSkeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { merchantBffFetch } from '@/lib/api-client';
import {
  formatJalaliDateTime,
  formatToman,
  INBOUND_STATUS_FA,
} from '@/lib/format';

interface InboundItem {
  id: string;
  source: 'sms' | 'notification';
  sender: string;
  body_preview?: string;
  body?: string;
  parsed?: {
    amountRial?: number;
    bankCode?: string;
    cardLast4?: string;
    reference?: string;
    transactionKind?: string;
  } | null;
  match_status: string;
  failure_reason?: string | null;
  received_at: string;
}

interface BankCatalogItem {
  bank_code: string;
  bank_name_fa: string;
}

interface ProposalItem {
  id: string;
  bank_code: string;
  sender: string;
  note: string | null;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
}

export default function MerchantInboundPage() {
  const qc = useQueryClient();
  const [page, setPage] = React.useState(1);
  const [matchStatus, setMatchStatus] = React.useState('');
  const [source, setSource] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [rawTargetId, setRawTargetId] = React.useState<string | null>(null);
  const [proposalDraft, setProposalDraft] = React.useState<{
    inboundId?: string;
    bankCode: string;
    sender: string;
    note: string;
  } | null>(null);

  const inboundQuery = useQuery({
    queryKey: ['merchant-portal', 'inbound', page, matchStatus, source, search],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), limit: '25' });
      if (matchStatus) qs.set('match_status', matchStatus);
      if (source) qs.set('source', source);
      if (search.trim()) qs.set('search', search.trim());
      return merchantBffFetch<{ items: InboundItem[]; total: number }>(`inbound?${qs.toString()}`);
    },
  });

  const rawQuery = useQuery({
    queryKey: ['merchant-portal', 'inbound-raw', rawTargetId],
    queryFn: () => merchantBffFetch<{ id: string; sender: string; body: string }>(`inbound/${rawTargetId ?? ''}/raw`),
    enabled: Boolean(rawTargetId),
  });

  const banksQuery = useQuery({
    queryKey: ['merchant-portal', 'bank-catalog'],
    queryFn: () => merchantBffFetch<{ items: BankCatalogItem[] }>('bank-catalog'),
  });

  const proposalsQuery = useQuery({
    queryKey: ['merchant-portal', 'sender-proposals'],
    queryFn: () => merchantBffFetch<{ items: ProposalItem[] }>('sender-proposals'),
  });

  const replayMutation = useMutation({
    mutationFn: (id: string) => merchantBffFetch(`inbound/${id}/replay`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('بازپخش پردازش پیام انجام شد');
      void qc.invalidateQueries({ queryKey: ['merchant-portal', 'inbound'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const proposeMutation = useMutation({
    mutationFn: () => {
      if (!proposalDraft) throw new Error('اطلاعات ناقص');
      return merchantBffFetch('inbound/propose-sender', {
        method: 'POST',
        body: JSON.stringify({
          ...(proposalDraft.inboundId ? { inbound_id: proposalDraft.inboundId } : {}),
          bank_code: proposalDraft.bankCode,
          sender: proposalDraft.sender.trim(),
          note: proposalDraft.note.trim() || undefined,
        }),
      });
    },
    onSuccess: () => {
      toast.success('پیشنهاد فرستنده برای بررسی اپراتور ثبت شد');
      setProposalDraft(null);
      void qc.invalidateQueries({ queryKey: ['merchant-portal', 'sender-proposals'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const items = inboundQuery.data?.items ?? [];
  const banks = banksQuery.data?.items ?? [];
  const proposals = proposalsQuery.data?.items ?? [];

  return (
    <MerchantShell
      title="پیامک‌ها و اعلان‌های بانکی"
      subtitle="بررسی متن دریافتی از دستگاه رله و پیشنهاد سرشماره‌های جدید بانک به اپراتور"
    >
      <Card className="mb-6">
        <CardContent className="flex flex-wrap items-center gap-3 pt-5">
          <div className="w-40">
            <Select
              aria-label="فیلتر وضعیت پیام"
              className="text-xs"
              value={matchStatus}
              onChange={(e) => {
                setMatchStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">همه وضعیت‌ها</option>
              <option value="matched">تطبیق‌یافته</option>
              <option value="unmatched">تطبیق‌نشده</option>
              <option value="ignored">نادیده‌گرفته‌شده</option>
              <option value="invalid">نامعتبر</option>
            </Select>
          </div>
          <div className="w-40">
            <Select
              aria-label="فیلتر منبع"
              className="text-xs"
              value={source}
              onChange={(e) => {
                setSource(e.target.value);
                setPage(1);
              }}
            >
              <option value="">SMS و اعلان اپ</option>
              <option value="sms">فقط SMS</option>
              <option value="notification">فقط اعلان اپ</option>
            </Select>
          </div>
          <Input
            placeholder="جستجو در فرستنده یا متن..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="max-w-xs text-xs"
          />
        </CardContent>
      </Card>

      {proposalDraft && (
        <Card className="mb-6 border-primary/40">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">رفع مشکل / پیشنهاد افزودن فرستنده به فهرست سفید</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-3 md:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="prop-bank">بانک</Label>
                <Select
                  id="prop-bank"
                  className="text-xs"
                  value={proposalDraft.bankCode}
                  onChange={(e) =>
                    setProposalDraft((prev) => (prev ? { ...prev, bankCode: e.target.value } : prev))
                  }
                >
                  {banks.map((b) => (
                    <option key={b.bank_code} value={b.bank_code}>
                      {b.bank_name_fa}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="prop-sender">سرشماره یا پکیج</Label>
                <Input
                  id="prop-sender"
                  dir="ltr"
                  value={proposalDraft.sender}
                  onChange={(e) =>
                    setProposalDraft((prev) => (prev ? { ...prev, sender: e.target.value } : prev))
                  }
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="prop-note">توضیح (اختیاری)</Label>
                <Input
                  id="prop-note"
                  placeholder="مثلاً سرشماره جدید بانک ملت"
                  value={proposalDraft.note}
                  onChange={(e) =>
                    setProposalDraft((prev) => (prev ? { ...prev, note: e.target.value } : prev))
                  }
                  className="text-xs"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                disabled={proposeMutation.isPending || !proposalDraft.sender.trim()}
                onClick={() => proposeMutation.mutate()}
              >
                ثبت پیشنهاد برای بررسی
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={() => setProposalDraft(null)}>
                انصراف
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {rawTargetId && (
        <Card className="mb-6">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm">متن کامل پیام خام</CardTitle>
            <Button type="button" size="sm" variant="ghost" onClick={() => setRawTargetId(null)}>
              بستن
            </Button>
          </CardHeader>
          <CardContent>
            {rawQuery.isLoading ? (
              <TableSkeleton rows={2} cols={1} />
            ) : (
              <pre className="whitespace-pre-wrap rounded-lg border bg-muted/50 p-3 font-sans text-xs">
                {rawQuery.data?.body ?? '—'}
              </pre>
            )}
          </CardContent>
        </Card>
      )}

      <Card className="mb-6">
        <CardContent className="pt-5">
          {inboundQuery.isLoading ? (
            <TableSkeleton rows={5} cols={6} />
          ) : items.length === 0 ? (
            <EmptyState
              icon={MessageSquare}
              title="پیامی یافت نشد"
              description="پیامکی از دستگاه‌های رله فروشگاه با این فیلتر دریافت نشده است."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>فرستنده</TableHead>
                  <TableHead>متن و مبلغ استخراجی</TableHead>
                  <TableHead>وضعیت</TableHead>
                  <TableHead>زمان</TableHead>
                  <TableHead>اقدامات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((msg) => (
                  <TableRow key={msg.id}>
                    <TableCell>
                      <div dir="ltr" className="font-mono text-xs font-semibold">
                        {msg.sender}
                      </div>
                      <Badge variant="outline" className="mt-1">
                        {msg.source === 'sms' ? 'SMS' : 'اعلان اپ'}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-md space-y-1 text-xs">
                      <p className="line-clamp-2">{msg.body_preview ?? msg.body ?? '—'}</p>
                      {msg.parsed?.amountRial && (
                        <span className="inline-block font-semibold text-primary tabular-nums">
                          {formatToman(msg.parsed.amountRial)}
                        </span>
                      )}
                      <TransactionKindBadge kind={msg.parsed?.transactionKind} className="ms-2" />
                    </TableCell>
                    <TableCell>
                      <Badge variant={msg.match_status === 'matched' ? 'success' : 'warning'}>
                        {INBOUND_STATUS_FA[msg.match_status] ?? msg.match_status}
                      </Badge>
                      <FailureReasonText reason={msg.failure_reason} />
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground tabular-nums">
                      {formatJalaliDateTime(msg.received_at)}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setRawTargetId(msg.id)}
                        >
                          متن کامل
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={replayMutation.isPending}
                          onClick={() => replayMutation.mutate(msg.id)}
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>بازپخش</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            setProposalDraft({
                              inboundId: msg.id,
                              bankCode: msg.parsed?.bankCode ?? banks[0]?.bank_code ?? 'melli',
                              sender: msg.sender,
                              note: msg.failure_reason ?? '',
                            })
                          }
                        >
                          <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>رفع مشکل</span>
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <PaginationControls
            page={page}
            limit={25}
            total={inboundQuery.data?.total ?? 0}
            onPageChange={setPage}
          />
        </CardContent>
      </Card>

      {proposals.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">پیشنهادهای فرستنده ثبت‌شده شما</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>فرستنده</TableHead>
                  <TableHead>بانک</TableHead>
                  <TableHead>وضعیت</TableHead>
                  <TableHead>تاریخ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {proposals.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell dir="ltr" className="font-mono text-xs">{p.sender}</TableCell>
                    <TableCell className="text-xs">{p.bank_code}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          p.status === 'approved'
                            ? 'success'
                            : p.status === 'rejected'
                              ? 'destructive'
                              : 'warning'
                        }
                      >
                        {p.status === 'approved'
                          ? 'تاییدشده'
                          : p.status === 'rejected'
                            ? 'ردشده'
                            : 'در انتظار'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground tabular-nums">
                      {formatJalaliDateTime(p.created_at)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </MerchantShell>
  );
}
