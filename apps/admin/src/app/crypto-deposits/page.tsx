'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Coins, ExternalLink, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { toast } from 'sonner';
import { AdminShell } from '@/components/admin-shell';
import { SourceSettings } from '@/components/crypto-source-settings';
import { useMerchantScope } from '@/components/merchant-scope';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CopyButton } from '@/components/ui/copy-button';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { QueryErrorBanner, ReadOnlyRoleBanner } from '@/components/ui/query-state';
import { Skeleton } from '@/components/ui/skeleton';
import { formatAdminErrorFa, ROLE_LABELS_FA, useAdminPermissions } from '@/lib/admin-auth';
import { bffFetch } from '@/lib/api-client';
import { formatJalaliDateTime, formatRial, formatToman, toPersianDigits } from '@/lib/format';

type Deposit = {
  id: string;
  title: string;
  order_id?: string | null;
  source: 'iran' | 'international';
  wallet_slot: number;
  asset: string;
  network: string;
  address: string;
  amount: string;
  txid: string;
  net_rial: string;
  status: 'review' | 'held' | 'approved';
  review_note: string;
  created_at: string;
};

const sources = { iran: 'ایرانی', international: 'غیرایرانی' };
const states: Record<Deposit['status'], { label: string; variant: 'warning' | 'success' | 'destructive' }> = {
  review: { label: 'نیازمند بررسی دستی', variant: 'warning' },
  approved: { label: 'تأیید و ثبت سفارش', variant: 'success' },
  held: { label: 'متوقف‌شده', variant: 'destructive' },
};

export default function Deposits() {
  const { merchantId } = useMerchantScope();
  const { canOperate, role, meQuery } = useAdminPermissions(merchantId || undefined);
  const [filter, setFilter] = React.useState('');
  const [notes, setNotes] = React.useState<Record<string, string>>({});
  const [pendingReview, setPendingReview] = React.useState<{
    deposit: Deposit;
    status: 'held' | 'approved';
    note: string;
  } | null>(null);
  const cache = useQueryClient();
  const qs = merchantId ? '?merchant_id=' + encodeURIComponent(merchantId) : '';
  const key = ['crypto-deposits', merchantId];
  const query = useQuery({
    queryKey: key,
    enabled: !!merchantId,
    queryFn: () => bffFetch<Deposit[]>('crypto-deposits' + qs),
    refetchInterval: 30000,
  });
  const action = useMutation({
    mutationFn: (body: { id: string; note: string; status: string }) =>
      bffFetch('crypto-deposits/review' + qs, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: (_, vars) => {
      toast.success(
        vars.status === 'approved'
          ? 'واریز تأیید شد و سفارش در مسیر تسویه/وب‌هوک قرار گرفت.'
          : 'واریز رمزارزی متوقف شد.',
      );
      setPendingReview(null);
      return cache.invalidateQueries({ queryKey: ['crypto-deposits'] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });
  const items = query.data?.filter((d) => !filter || d.source === filter);

  return (
    <AdminShell
      title="واریزهای رمزارزی"
      subtitle="صف بررسی عملیاتی واریزهای تطبیق‌یافته روی شبکه. مبدأ اعلامی مشتری مدرک احراز هویت نیست؛ پیش از تأیید، مستندات و ریسک انتقال را بررسی کنید."
    >
      {!canOperate && !meQuery.isLoading ? (
        <ReadOnlyRoleBanner roleLabel={role ? ROLE_LABELS_FA[role] : undefined} />
      ) : null}
      <SourceSettings merchant={merchantId} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {[
          ['', 'همه واریزها'],
          ['iran', 'اعلام‌شده: صرافی ایرانی'],
          ['international', 'اعلام‌شده: صرافی غیرایرانی'],
        ].map(([value, label]) => (
          <Button
            key={value}
            size="sm"
            variant={filter === value ? 'default' : 'outline'}
            onClick={() => setFilter(value ?? '')}
          >
            {label}
          </Button>
        ))}
      </div>

      {!merchantId ? (
        <Card>
          <CardContent className="pt-6">
            <EmptyState
              icon={Coins}
              title="فروشگاه را انتخاب کنید"
              description="برای مشاهده صف بررسی واریزهای رمزارزی، یک فروشگاه را از نوار بالا انتخاب کنید."
            />
          </CardContent>
        </Card>
      ) : query.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-44 w-full rounded-2xl" />
          <Skeleton className="h-44 w-full rounded-2xl" />
        </div>
      ) : query.isError ? (
        <QueryErrorBanner
          error={query.error}
          title="دریافت صف واریزهای رمزارزی ممکن نشد."
          onRetry={() => void query.refetch()}
        />
      ) : !items?.length ? (
        <Card>
          <CardContent className="pt-6">
            <EmptyState
              icon={Coins}
              title="واریزی برای بررسی وجود ندارد"
              description="در این فروشگاه و فیلتر انتخاب‌شده، واریز تطبیق‌یافته‌ای روی شبکه ثبت نشده است."
            />
          </CardContent>
        </Card>
      ) : null}

      {action.isError && (
        <div className="mb-4">
          <QueryErrorBanner
            error={action.error}
            title="ثبت تصمیم بررسی واریز انجام نشد."
            onRetry={() => void query.refetch()}
          />
        </div>
      )}

      <div className="space-y-4">
        {items?.map((d) => {
          const st = states[d.status];
          const noteValue = notes[d.id] ?? '';
          const netNumber = Number(d.net_rial);
          return (
            <article
              key={d.id}
              className="space-y-4 rounded-2xl border border-border/80 bg-card p-5 text-sm shadow-card"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold">{d.title}</h3>
                    <Badge dot variant={st.variant}>
                      {st.label}
                    </Badge>
                    <Badge variant="blue">
                      تطبیق شبکه: <bdi>{d.asset} ({d.network})</bdi>
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-300/60 bg-amber-50 px-2 py-0.5 font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      مبدأ اعلامی مشتری: صرافی {sources[d.source]} (تأییدنشده)
                    </span>
                    <span className="tabular-nums">
                      ردیف کیف‌پول هنگام صدور: {toPersianDigits(d.wallet_slot)}
                    </span>
                    <span className="tabular-nums">{formatJalaliDateTime(d.created_at)}</span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="text-end tabular-nums">
                    <div className="text-base font-extrabold text-foreground">
                      <bdi dir="ltr">{d.amount} {d.asset}</bdi>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {Number.isFinite(netNumber) ? `${formatToman(netNumber)} (${formatRial(netNumber)})` : `${d.net_rial} ریال`}
                    </div>
                  </div>
                  {d.order_id && (
                    <Button variant="outline" size="sm" asChild>
                      <Link href={`/orders/${d.order_id}`}>
                        <span>سفارش متصل</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  )}
                </div>
              </div>

              <div className="grid gap-2 rounded-xl border border-border/70 bg-muted/35 p-3 font-mono text-xs sm:grid-cols-3" dir="ltr">
                <div className="flex items-center justify-between gap-2 overflow-hidden">
                  <span className="shrink-0 text-muted-foreground">Deposit ID:</span>
                  <span className="truncate font-semibold">{d.id}</span>
                  <CopyButton value={d.id} label="کپی شناسه واریز" />
                </div>
                <div className="flex items-center justify-between gap-2 overflow-hidden">
                  <span className="shrink-0 text-muted-foreground">To:</span>
                  <span className="truncate font-semibold">{d.address}</span>
                  <CopyButton value={d.address} label="کپی آدرس مقصد" />
                </div>
                <div className="flex items-center justify-between gap-2 overflow-hidden">
                  <span className="shrink-0 text-muted-foreground">TXID:</span>
                  <span className="truncate font-semibold">{d.txid}</span>
                  <CopyButton value={d.txid} label="کپی TXID" />
                </div>
              </div>

              {d.status === 'review' ? (
                canOperate ? (
                  <div className="space-y-2 border-t border-border/60 pt-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        className="min-w-[240px] flex-1"
                        placeholder="یادداشت بررسی اپراتور و شماره مرجع مستندات (حداقل ۵ نویسه)..."
                        value={noteValue}
                        maxLength={500}
                        onChange={(e) => setNotes({ ...notes, [d.id]: e.target.value })}
                      />
                      {(['held', 'approved'] as const).map((status) => (
                        <Button
                          key={status}
                          variant={status === 'held' ? 'destructive' : 'default'}
                          disabled={action.isPending || noteValue.trim().length < 5}
                          onClick={() =>
                            setPendingReview({
                              deposit: d,
                              status,
                              note: noteValue.trim(),
                            })
                          }
                        >
                          {status === 'held' ? 'توقف واریز' : 'تأیید و ثبت نهایی'}
                        </Button>
                      ))}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      برای فعال شدن دکمه‌های تصمیم، ثبت علت یا شماره مستندات بررسی (حداقل ۵ حرف) الزامی است.
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    این واریز در صف بررسی دستی قرار دارد و نیازمند تصمیم مدیر یا مالک است.
                  </p>
                )
              ) : (
                <div className="rounded-xl border border-border/60 bg-muted/25 px-3 py-2 text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">یادداشت ثبت‌شده: </span>
                  {d.review_note || '—'}
                </div>
              )}
            </article>
          );
        })}
      </div>

      <ConfirmDialog
        open={pendingReview !== null}
        onOpenChange={(next) => {
          if (!next) setPendingReview(null);
        }}
        title={
          pendingReview?.status === 'approved'
            ? 'تأیید واریز رمزارزی و تسویه سفارش'
            : 'توقف واریز رمزارزی'
        }
        description={
          pendingReview
            ? pendingReview.status === 'approved'
              ? `واریز ${pendingReview.deposit.amount} ${pendingReview.deposit.asset} (${pendingReview.deposit.network}) تأیید می‌شود، سفارش در وضعیت پرداخت‌شده قرار می‌گیرد و وب‌هوک برای فروشگاه در صف ارسال ثبت خواهد شد.`
              : `واریز ${pendingReview.deposit.amount} ${pendingReview.deposit.asset} متوقف می‌شود و سفارش به عنوان پرداخت‌شده ثبت نمی‌شود. یادداشت: «${pendingReview.note}»`
            : ''
        }
        confirmLabel={
          pendingReview?.status === 'approved' ? 'تأیید نهایی و ارسال وب‌هوک' : 'توقف واریز'
        }
        destructive={pendingReview?.status === 'held'}
        loading={action.isPending}
        onConfirm={() => {
          if (!pendingReview) return;
          action.mutate({
            id: pendingReview.deposit.id,
            status: pendingReview.status,
            note: pendingReview.note,
          });
        }}
      />
    </AdminShell>
  );
}
