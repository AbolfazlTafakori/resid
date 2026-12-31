'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  CheckCircle2,
  ExternalLink,
  MessageSquare,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { toast } from 'sonner';
import { AdminShell } from '@/components/admin-shell';
import { useMerchantScope } from '@/components/merchant-scope';
import { PaginationControls } from '@/components/pagination-controls';
import { FailureNotice, FailureReasonText } from '@/components/transaction-failure';
import { TransactionKindBadge } from '@/components/transaction-kind-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CopyButton } from '@/components/ui/copy-button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Select } from '@/components/ui/input';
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
import { formatAdminErrorFa, ROLE_LABELS_FA, useAdminPermissions } from '@/lib/admin-auth';
import { bffFetch, buildBffCsvUrl } from '@/lib/api-client';
import {
  BANK_LABELS_FA,
  buildConfirmDescriptionFa,
  formatFailureReasonFa,
  formatJalaliDateTime,
  formatRial,
  formatToman,
  INBOUND_STATUS_FA,
  confirmRiskReason,
  isSpoofRiskReason,
  toPersianDigits,
} from '@/lib/format';

interface ParsedMessage {
  amountRial?: number;
  bankCode?: string;
  cardLast4?: string;
  accountNumber?: string;
  reference?: string;
  transactionKind?: string;
}

interface InboundItem {
  id: string;
  source: 'sms' | 'notification';
  sender: string;
  package_name: string | null;
  body: string;
  bank_ts: string;
  received_at: string;
  parsed: ParsedMessage | null;
  match_status: string;
  matched_order_id: string | null;
  failure_reason: string | null;
}

interface FixContextResponse {
  inbound_id: string;
  source: 'sms' | 'notification';
  sender: string;
  package_name: string | null;
  body: string;
  match_status: string;
  failure_reason: string | null;
  parsed: ParsedMessage | null;
  detected_bank: { bank_code: string; bank_name_fa: string } | null;
  bank_catalog: Array<{ bank_code: string; bank_name_fa: string }>;
  candidate_patterns: Array<{
    id: string;
    bank_code: string;
    priority: number;
    version: number;
    active: boolean;
    verified_samples_count: number;
  }>;
  pending_orders: Array<{
    id: string;
    merchant_order_ref: string;
    total_amount_rial: number;
    base_amount_rial: number;
    code: number;
    card_masked: string;
    bank_code: string;
    reserved_at: string;
    expires_at: string;
    amount_diff_rial: number | null;
  }>;
}

interface RawInboundResponse {
  id: string;
  sender: string;
  dedupe_hash: string;
  body: string;
  bank_ts: string;
  received_at: string;
  match_status: string;
  failure_reason: string | null;
}

const STATUS_BADGE: Record<string, 'success' | 'warning' | 'destructive' | 'secondary' | 'info'> = {
  matched: 'success',
  unmatched: 'warning',
  invalid: 'destructive',
  ignored: 'secondary',
  reversed: 'destructive',
  new: 'info',
};

export default function InboundPage() {
  const qc = useQueryClient();
  const { merchantId } = useMerchantScope();
  const { canOperate, role, meQuery } = useAdminPermissions(merchantId || undefined);
  const [page, setPage] = React.useState(1);
  const [matchStatus, setMatchStatus] = React.useState('');
  const [source, setSource] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [fixInboundId, setFixInboundId] = React.useState<string | null>(null);
  const [selectedBankCode, setSelectedBankCode] = React.useState('');
  const [selectedPatternId, setSelectedPatternId] = React.useState('');
  const [rawRecord, setRawRecord] = React.useState<RawInboundResponse | null>(null);
  const [spoofRiskAction, setSpoofRiskAction] = React.useState<{ run: () => void } | null>(null);

  const fixContextQuery = useQuery({
    queryKey: ['inbound-fix-context', fixInboundId],
    enabled: Boolean(fixInboundId),
    queryFn: () => bffFetch<FixContextResponse>(`inbound/${fixInboundId}/fix-context`),
  });

  React.useEffect(() => {
    const ctx = fixContextQuery.data;
    if (!ctx) return;
    setSelectedBankCode(
      ctx.detected_bank?.bank_code ?? ctx.parsed?.bankCode ?? ctx.bank_catalog[0]?.bank_code ?? 'melli',
    );
    setSelectedPatternId(ctx.candidate_patterns[0]?.id ?? '');
  }, [fixContextQuery.data]);

  const invalidateAll = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['inbound'] }),
      qc.invalidateQueries({ queryKey: ['unmatched'] }),
      qc.invalidateQueries({ queryKey: ['orders'] }),
      qc.invalidateQueries({ queryKey: ['inbound-fix-context'] }),
    ]);
  };

  const replayMutation = useMutation({
    mutationFn: (id: string) =>
      bffFetch<{
        replayed: boolean;
        match: boolean;
        match_status: string;
        order_id: string | null;
        failure_reason: string | null;
      }>(`inbound/${id}/replay`, { method: 'POST' }),
    onSuccess: async (res) => {
      await invalidateAll();
      if (res.match) {
        toast.success(`تطبیق موفق! سفارش ${res.order_id ?? ''} تایید و وب‌هوک ارسال شد`);
        setFixInboundId(null);
      } else {
        toast.warning(`وضعیت پس از بازپخش: ${INBOUND_STATUS_FA[res.match_status] ?? res.match_status} (${formatFailureReasonFa(res.failure_reason)})`);
      }
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const addSenderAndReplayMutation = useMutation({
    mutationFn: async (params: { inboundId: string; bankCode: string; sender: string }) => {
      await bffFetch('bank-senders', {
        method: 'POST',
        body: JSON.stringify({ bank_code: params.bankCode, sender: params.sender }),
      });
      return bffFetch<{ match: boolean; match_status: string; order_id: string | null }>(
        `inbound/${params.inboundId}/replay`,
        { method: 'POST' },
      );
    },
    onSuccess: async (res) => {
      await invalidateAll();
      if (res.match) {
        toast.success('فرستنده ثبت شد و پیام با بازپخش به سفارش تطبیق داده شد');
        setFixInboundId(null);
      } else {
        toast.info(`فرستنده به بانک اضافه شد. وضعیت بازپخش: ${INBOUND_STATUS_FA[res.match_status] ?? res.match_status}`);
      }
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const addSampleMutation = useMutation({
    mutationFn: (params: { patternId: string; sampleText: string }) =>
      bffFetch<{ verified_samples_count: number }>(`bank-patterns/${params.patternId}/samples`, {
        method: 'POST',
        body: JSON.stringify({ sample_text: params.sampleText }),
      }),
    onSuccess: async (res) => {
      await invalidateAll();
      toast.success(`نمونه به الگوی بانکی اضافه شد (کل نمونه‌ها: ${toPersianDigits(res.verified_samples_count)})`);
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const manualConfirmMutation = useMutation({
    mutationFn: (params: { inboundId: string; orderId: string }) =>
      bffFetch(`unmatched/${params.inboundId}/confirm`, {
        method: 'POST',
        body: JSON.stringify({ order_id: params.orderId }),
      }),
    onSuccess: async () => {
      await invalidateAll();
      toast.success('سفارش به‌صورت دستی تایید شد و وب‌هوک ارسال گردید');
      setFixInboundId(null);
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  /** Actions that can end in a paid order ask again when the sender looks spoofed. */
  const runGuarded = (run: () => void) => {
    if (isSpoofRiskReason(confirmRiskReason(fixContextQuery.data))) {
      setSpoofRiskAction({ run });
      return;
    }
    run();
  };

  const handleOpenRawAudit = async (id: string) => {
    try {
      const data = await bffFetch<RawInboundResponse>(`inbound/${id}/raw`);
      setRawRecord(data);
    } catch (err) {
      toast.error(formatAdminErrorFa(err));
    }
  };

  const query = useQuery({
    queryKey: ['inbound', merchantId, page, matchStatus, source, search],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), limit: '25' });
      if (merchantId) qs.set('merchant_id', merchantId);
      if (matchStatus) qs.set('match_status', matchStatus);
      if (source) qs.set('source', source);
      if (search.trim()) qs.set('search', search.trim());
      return bffFetch<{ items: InboundItem[]; total: number }>(`inbound?${qs.toString()}`);
    },
  });

  const items = query.data?.items ?? [];

  return (
    <AdminShell
      title="پیامک‌ها و اعلان‌های دریافتی"
      subtitle="بازبینی پیام‌های خام ارسالی از دستگاه‌های رله، وضعیت پارس سرور و سفارش تطبیق‌یافته"
      actions={
        (search || matchStatus || source) && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setSearch('');
              setMatchStatus('');
              setSource('');
              setPage(1);
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>پاک کردن فیلترها</span>
          </Button>
        )
      }
    >
      {!canOperate && !meQuery.isLoading ? (
        <ReadOnlyRoleBanner roleLabel={role ? ROLE_LABELS_FA[role] : undefined} />
      ) : null}
      <Card>
        <CardContent className="pt-5">
          <div className="mb-4 flex flex-wrap gap-3">
            <Input
              aria-label="جستجو در متن پیام یا فرستنده"
              className="max-w-xs"
              placeholder="جستجو در متن پیام یا فرستنده..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
            <div className="w-44">
              <Select
                aria-label="فیلتر وضعیت تطبیق"
                value={matchStatus}
                onChange={(e) => {
                  setMatchStatus(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">همه وضعیت‌ها</option>
                <option value="matched">تطبیق‌یافته</option>
                <option value="unmatched">تطبیق‌نشده</option>
                <option value="invalid">نامعتبر</option>
                <option value="ignored">نادیده‌گرفته</option>
                <option value="reversed">برگشت واریز</option>
              </Select>
            </div>
            <div className="w-44">
              <Select
                aria-label="فیلتر منبع پیام"
                value={source}
                onChange={(e) => {
                  setSource(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">همه منابع</option>
                <option value="sms">پیامک (SMS)</option>
                <option value="notification">اعلان اپ بانکی</option>
              </Select>
            </div>
          </div>

          {query.isLoading ? (
            <TableSkeleton rows={6} cols={6} />
          ) : query.isError ? (
            <QueryErrorBanner
              error={query.error}
              title="دریافت پیامک‌ها و اعلان‌های بانکی انجام نشد."
              onRetry={() => void query.refetch()}
            />
          ) : items.length === 0 ? (
            <EmptyState
              icon={MessageSquare}
              title="پیامی یافت نشد"
              description="هنوز پیامکی با این فیلترها از دستگاه رله دریافت نشده است."
            />
          ) : (
            <>
              <div className="grid gap-3 md:hidden">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="space-y-3 rounded-2xl border border-border/80 bg-card p-4 shadow-card"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 text-xs font-semibold">
                          {item.source === 'sms' ? (
                            <MessageSquare className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                          ) : (
                            <Bell className="h-3.5 w-3.5 text-sky-500" aria-hidden="true" />
                          )}
                          <span>{item.source === 'sms' ? 'پیامک' : 'اعلان اپ'}</span>
                          <span dir="ltr" className="font-mono text-muted-foreground">
                            {item.sender}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-muted-foreground tabular-nums">
                          {formatJalaliDateTime(item.received_at)}
                        </p>
                      </div>
                      <Badge dot variant={STATUS_BADGE[item.match_status] ?? 'secondary'}>
                        {INBOUND_STATUS_FA[item.match_status] ?? item.match_status}
                      </Badge>
                    </div>
                    <pre className="whitespace-pre-wrap rounded-xl border border-border/70 bg-muted/35 p-2.5 font-sans text-xs leading-relaxed">
                      {item.body}
                    </pre>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-primary tabular-nums">
                        {item.parsed?.amountRial ? formatToman(item.parsed.amountRial) : 'مبلغ نامشخص'}
                      </span>
                      <TransactionKindBadge kind={item.parsed?.transactionKind} />
                    </div>
                    <FailureReasonText reason={item.failure_reason} />
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2">
                      {item.matched_order_id ? (
                        <Link
                          href={`/orders/${item.matched_order_id}`}
                          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                        >
                          <span>مشاهده سفارش</span>
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">سفارش متصل ندارد</span>
                      )}
                      <div className="flex flex-wrap gap-1.5">
                        {canOperate &&
                          (item.match_status === 'ignored' ||
                            item.match_status === 'unmatched' ||
                            item.match_status === 'invalid') && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setFixInboundId(item.id)}
                            >
                              <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>رفع مشکل</span>
                            </Button>
                          )}
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          title="دسترسی به متن خام در گزارش ممیزی ثبت می‌شود"
                          onClick={() => void handleOpenRawAudit(item.id)}
                        >
                          <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                          <span>متن خام (ممیزی)</span>
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="hidden md:block">
                <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>منبع / فرستنده</TableHead>
                  <TableHead>متن خام پیام</TableHead>
                  <TableHead>اطلاعات استخراج‌شده</TableHead>
                  <TableHead>وضعیت و سفارش</TableHead>
                  <TableHead>زمان دریافت (شمسی)</TableHead>
                  <TableHead>اقدامات / رفع خطا</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="align-top">
                      <div className="flex items-center gap-1.5">
                        {item.source === 'sms' ? (
                          <MessageSquare className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                        ) : (
                          <Bell className="h-3.5 w-3.5 text-sky-500" aria-hidden="true" />
                        )}
                        <span className="text-xs font-medium">
                          {item.source === 'sms' ? 'پیامک' : 'اعلان اپ'}
                        </span>
                      </div>
                      <p dir="ltr" className="mt-1 font-mono text-xs text-muted-foreground">
                        {item.sender}
                      </p>
                      {item.package_name && (
                        <p dir="ltr" className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                          {item.package_name}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="max-w-md align-top">
                      <div className="overflow-hidden rounded-xl border border-border/75 bg-muted/35">
                        <div className="flex items-center justify-between border-b border-border/60 bg-muted/40 px-2.5 py-1">
                          <span className="text-[10px] font-medium text-muted-foreground">متن خام</span>
                          <CopyButton
                            value={item.body}
                            label="کپی متن پیام"
                            toastMessage="متن پیام کپی شد"
                            size="icon"
                            className="h-6 w-6"
                          />
                        </div>
                        <pre className="whitespace-pre-wrap p-2.5 font-sans text-xs leading-relaxed">
                          {item.body}
                        </pre>
                      </div>
                    </TableCell>
                    <TableCell className="align-top text-xs">
                      {item.parsed?.amountRial ? (
                        <div className="space-y-1">
                          <p className="font-semibold text-primary tabular-nums">
                            {formatToman(item.parsed.amountRial)}
                          </p>
                          <p className="text-muted-foreground">
                            بانک: <span dir="ltr" className="font-mono">{item.parsed.bankCode ?? '—'}</span>
                            {item.parsed.cardLast4 ? ` · کارت *${item.parsed.cardLast4}` : ''}
                            {item.parsed.accountNumber ? ` · حساب ${item.parsed.accountNumber}` : ''}
                          </p>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">استخراج ناموفق</span>
                      )}
                    </TableCell>
                    <TableCell className="align-top">
                      <Badge dot variant={STATUS_BADGE[item.match_status] ?? 'secondary'}>
                        {INBOUND_STATUS_FA[item.match_status] ?? item.match_status}
                      </Badge>
                      <TransactionKindBadge kind={item.parsed?.transactionKind} className="ms-1.5" />
                      {item.matched_order_id && (
                        <div className="mt-1.5">
                          <Link
                            href={`/orders/${item.matched_order_id}`}
                            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                          >
                            <span>مشاهده سفارش</span>
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </Link>
                        </div>
                      )}
                      <FailureReasonText reason={item.failure_reason} />
                    </TableCell>
                    <TableCell className="align-top text-xs text-muted-foreground tabular-nums">
                      {formatJalaliDateTime(item.received_at)}
                    </TableCell>
                    <TableCell className="align-top">
                      <div className="flex flex-col items-start gap-1.5">
                        {canOperate &&
                          (item.match_status === 'ignored' ||
                            item.match_status === 'unmatched' ||
                            item.match_status === 'invalid') && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setFixInboundId(item.id)}
                            >
                              <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>رفع مشکل</span>
                            </Button>
                          )}
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          title="مشاهده متن خام پیام در دفتر ممیزی ثبت می‌شود"
                          onClick={() => void handleOpenRawAudit(item.id)}
                        >
                          <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                          <span>متن خام (ممیزی)</span>
                        </Button>
                      </div>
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
            csvUrl={buildBffCsvUrl('inbound', {
              merchant_id: merchantId || undefined,
              match_status: matchStatus || undefined,
              source: source || undefined,
              search: search.trim() || undefined,
            })}
          />
        </CardContent>
      </Card>

      {/* Inline Fix-It Modal (Workstream D1 + Replay) */}
      <Dialog
        open={Boolean(fixInboundId)}
        onOpenChange={(open) => {
          if (!open) setFixInboundId(null);
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>رفع مشکل پیام ورودی و بازپخش (Fix & Replay)</DialogTitle>
            <DialogDescription>
              افزودن فرستنده ناشناس، ثبت نمونه پیام در پوشش بانکی، مقایسه اختلاف مبلغ با سفارش‌های در انتظار و بازپخش آنی
            </DialogDescription>
          </DialogHeader>

          {fixContextQuery.isLoading ? (
            <p className="py-6 text-center text-xs text-muted-foreground">در حال تحلیل پیام...</p>
          ) : fixContextQuery.isError ? (
            <QueryErrorBanner
              error={fixContextQuery.error}
              title="دریافت اطلاعات رفع مشکل انجام نشد."
              onRetry={() => void fixContextQuery.refetch()}
            />
          ) : fixContextQuery.data ? (
            <div className="max-h-[75vh] space-y-4 overflow-y-auto text-xs pe-1">
              <div className="rounded-lg border bg-muted/40 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    فرستنده: <code dir="ltr" className="font-mono font-semibold">{fixContextQuery.data.sender}</code>
                  </span>
                  <div className="flex items-center gap-1.5">
                    {fixContextQuery.data.detected_bank && (
                      <Badge variant="info">
                        بانک تشخیص‌داده‌شده: {fixContextQuery.data.detected_bank.bank_name_fa}
                      </Badge>
                    )}
                    <TransactionKindBadge kind={fixContextQuery.data.parsed?.transactionKind} />
                    <Badge variant={STATUS_BADGE[fixContextQuery.data.match_status] ?? 'secondary'}>
                      {INBOUND_STATUS_FA[fixContextQuery.data.match_status] ?? fixContextQuery.data.match_status}
                    </Badge>
                  </div>
                </div>
                <pre className="whitespace-pre-wrap rounded border bg-background p-2.5 font-sans leading-relaxed">
                  {fixContextQuery.data.body}
                </pre>
                <FailureNotice reason={fixContextQuery.data.failure_reason} />
              </div>

              {/* Section 1: Add unknown sender -> bank & replay */}
              <div className="space-y-2 rounded-lg border p-3">
                <p className="font-semibold">1. اتصال فرستنده به بانک (برای پیام‌های نادیده یا نامعتبر)</p>
                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    aria-label="انتخاب بانک هدف"
                    className="min-w-[180px] flex-1 text-xs"
                    value={selectedBankCode}
                    onChange={(e) => setSelectedBankCode(e.target.value)}
                  >
                    {fixContextQuery.data.bank_catalog.map((b) => (
                      <option key={b.bank_code} value={b.bank_code}>
                        {b.bank_name_fa} ({b.bank_code})
                      </option>
                    ))}
                  </Select>
                  <Button
                    type="button"
                    size="sm"
                    disabled={addSenderAndReplayMutation.isPending || !selectedBankCode}
                    onClick={() => {
                      const params = {
                        inboundId: fixContextQuery.data.inbound_id,
                        bankCode: selectedBankCode,
                        sender: fixContextQuery.data.sender,
                      };
                      runGuarded(() => addSenderAndReplayMutation.mutate(params));
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>افزودن فرستنده «{fixContextQuery.data.sender}» به بانک و بازپخش</span>
                  </Button>
                </div>
                <div className="pt-1">
                  <Link
                    href="/bank-patterns"
                    className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
                  >
                    <span>نیاز به اصلاح عبارت باقاعده (Regex)؟ باز کردن ویرایشگر الگوهای بانکی</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </Link>
                </div>
              </div>

              {/* Section 2: Parsed vs Active Pending Orders (diff highlighted) */}
              <div className="space-y-2 rounded-lg border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">2. مقایسه مبلغ پیام با سفارش‌های در انتظار فعلی</p>
                  {fixContextQuery.data.parsed?.amountRial && (
                    <Badge variant="success" className="tabular-nums">
                      مبلغ استخراج‌شده: {formatToman(fixContextQuery.data.parsed.amountRial)} (
                      {formatRial(fixContextQuery.data.parsed.amountRial)})
                    </Badge>
                  )}
                </div>

                {fixContextQuery.data.pending_orders.length === 0 ? (
                  <p className="text-muted-foreground">سفارش در انتظاری برای این پذیرنده وجود ندارد.</p>
                ) : (
                  <div className="space-y-1.5">
                    {fixContextQuery.data.pending_orders.map((ord) => {
                      const diff = ord.amount_diff_rial;
                      const exactDiff = diff === 0;
                      return (
                        <div
                          key={ord.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded border bg-muted/20 px-2.5 py-2"
                        >
                          <div className="space-y-0.5">
                            <p className="font-medium">
                              سفارش <code dir="ltr" className="font-mono">{ord.merchant_order_ref}</code> · کارت{' '}
                              <span dir="ltr" className="font-mono">{ord.card_masked}</span> ({BANK_LABELS_FA[ord.bank_code] ?? ord.bank_code})
                            </p>
                            <p className="text-muted-foreground tabular-nums">
                              مبلغ رزروشده: {formatToman(ord.total_amount_rial)} ({formatRial(ord.total_amount_rial)})
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            {diff !== null && (
                              <Badge variant={exactDiff ? 'success' : 'warning'} className="tabular-nums">
                                {exactDiff
                                  ? 'تطبیق دقیق مبلغ'
                                  : `اختلاف: ${diff > 0 ? '+' : ''}${toPersianDigits(diff)} ریال`}
                              </Badge>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant={exactDiff ? 'default' : 'outline'}
                              disabled={manualConfirmMutation.isPending}
                              onClick={() => {
                                const params = {
                                  inboundId: fixContextQuery.data.inbound_id,
                                  orderId: ord.id,
                                };
                                runGuarded(() => manualConfirmMutation.mutate(params));
                              }}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>تایید دستی با این سفارش</span>
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Section 3: Add sample to bank coverage + Replay button */}
              <div className="space-y-2 rounded-lg border p-3">
                <p className="font-semibold">3. ذخیره در پوشش نمونه‌های بانکی و بازپخش</p>
                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    aria-label="انتخاب الگو برای ذخیره نمونه"
                    className="min-w-[200px] flex-1 text-xs"
                    value={selectedPatternId}
                    onChange={(e) => setSelectedPatternId(e.target.value)}
                  >
                    {fixContextQuery.data.candidate_patterns.map((p) => (
                      <option key={p.id} value={p.id}>
                        {BANK_LABELS_FA[p.bank_code] ?? p.bank_code} · اولویت {p.priority} · نسخه {p.version} ({p.verified_samples_count} نمونه)
                      </option>
                    ))}
                  </Select>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={addSampleMutation.isPending || !selectedPatternId}
                    onClick={() =>
                      void addSampleMutation.mutateAsync({
                        patternId: selectedPatternId,
                        sampleText: fixContextQuery.data.body,
                      })
                    }
                  >
                    <span>افزودن به نمونه‌های تاییدشده</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={replayMutation.isPending}
                    onClick={() => void replayMutation.mutateAsync(fixContextQuery.data.inbound_id)}
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{replayMutation.isPending ? 'در حال بازپخش...' : 'بازپخش پیام (Replay)'}</span>
                  </Button>
                </div>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(spoofRiskAction)}
        onOpenChange={(open) => {
          if (!open) setSpoofRiskAction(null);
        }}
        title="تأیید پیام با فرستنده مشکوک"
        description={buildConfirmDescriptionFa(
          'آیا مطمئن هستید که ادامه می‌دهید؟',
          confirmRiskReason(fixContextQuery.data),
        )}
        confirmLabel="بله، ادامه بده"
        onConfirm={() => {
          spoofRiskAction?.run();
          setSpoofRiskAction(null);
        }}
      />

      {/* Raw Dispute Export Modal (Workstream E2 - Audited, Read-Only) */}
      <Dialog
        open={Boolean(rawRecord)}
        onOpenChange={(open) => {
          if (!open) setRawRecord(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>گزارش متن خام پیام جهت رسیدگی اختلاف (ثبت ممیزی انجام شد)</DialogTitle>
            <DialogDescription>
              پیام‌های دریافتی هرگز حذف نمی‌شوند و دسترسی به متن خام با شناسه کاربری شما در دفتر ممیزی ثبت شده است.
            </DialogDescription>
          </DialogHeader>
          {rawRecord && (
            <div className="space-y-3 text-xs">
              <div className="rounded border bg-muted/40 p-2.5 space-y-1">
                <div>شناسه: <code dir="ltr" className="font-mono">{rawRecord.id}</code></div>
                <div>فرستنده: <code dir="ltr" className="font-mono">{rawRecord.sender}</code></div>
                <div>درپ‌هش (Dedupe): <code dir="ltr" className="font-mono text-[10px]">{rawRecord.dedupe_hash}</code></div>
                <div>زمان دریافت: {formatJalaliDateTime(rawRecord.received_at)}</div>
              </div>
              <pre className="whitespace-pre-wrap rounded border bg-background p-3 font-sans leading-relaxed select-all">
                {rawRecord.body}
              </pre>
              <div className="flex justify-end gap-2">
                <CopyButton
                  value={JSON.stringify(rawRecord, null, 2)}
                  label="کپی گزارش خام JSON"
                  toastMessage="گزارش خام پیام کپی شد"
                  variant="outline"
                  showText
                />
                <Button type="button" onClick={() => setRawRecord(null)}>
                  بستن
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </AdminShell>
  );
}
