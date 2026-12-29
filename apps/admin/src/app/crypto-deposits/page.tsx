'use client';
import { SourceSettings } from '@/components/crypto-source-settings';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AdminShell } from '@/components/admin-shell';
import { useMerchantScope } from '@/components/merchant-scope';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { bffFetch } from '@/lib/api-client';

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
const states = { review: 'نیازمند بررسی', approved: 'تأیید شده', held: 'متوقف' };
export default function Deposits() {
  const { merchantId } = useMerchantScope();
  const [filter, setFilter] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const cache = useQueryClient();
  const qs = merchantId ? '?merchant_id=' + encodeURIComponent(merchantId) : '';
  const key = ['crypto-deposits', merchantId];
  const query = useQuery({
    queryKey: key,
    queryFn: () => bffFetch<Deposit[]>('crypto-deposits' + qs),
    refetchInterval: 30000,
  });
  const action = useMutation({
    mutationFn: (body: { id: string; note: string; status: string }) =>
      bffFetch('crypto-deposits/review' + qs, { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => cache.invalidateQueries({ queryKey: ['crypto-deposits'] }),
  });
  const items = query.data?.filter((d) => !filter || d.source === filter);
  return (
    <AdminShell
      title="واریزهای رمزارزی"
      subtitle="فقط واریزهای تطبیق‌یافته روی شبکه نمایش داده می‌شوند. مبدأ را مشتری اعلام می‌کند. پیش از تأیید، مدارک صرافی و گزارش ریسک را بررسی کنید."
    >
      <SourceSettings merchant={merchantId} />
      <div className="flex gap-2 pb-4">
        {[
          ['', 'همه'],
          ['iran', 'صرافی ایرانی'],
          ['international', 'صرافی غیرایرانی'],
        ].map(([value, label]) => (
          <Button
            key={value}
            variant={filter === value ? 'default' : 'outline'}
            onClick={() => setFilter(value ?? '')}
          >
            {label}
          </Button>
        ))}
      </div>
      {query.isLoading
        ? 'در حال دریافت…'
        : query.isError
          ? 'دریافت واریزها ممکن نشد. دسترسی فروشگاه را بررسی کنید.'
          : !items?.length
            ? 'واریزی برای نمایش وجود ندارد.'
            : null}
      {action.isError && <p role="alert">ثبت تصمیم انجام نشد. فهرست را به‌روز کنید.</p>}
      {items?.map((d) => (
        <article key={d.id} className="mb-4 space-y-3 rounded-xl border bg-card p-5 text-sm">
          <div className="flex flex-wrap justify-between gap-2">
            <strong>
              {d.title} · صرافی {sources[d.source]} · کیف پول {d.wallet_slot}
            </strong>
            <span>{states[d.status]}</span>
          </div>
          {d.order_id && (
            <a href={'/orders/' + d.order_id} className="text-primary underline">
              مشاهدهٔ سفارش پرداخت‌شده
            </a>
          )}
          <p>
            {new Date(d.created_at).toLocaleString('fa-IR')} ·{' '}
            {Number(d.net_rial).toLocaleString('fa-IR')} ریال ·{' '}
            <bdi>
              {d.amount} {d.asset} ({d.network})
            </bdi>
          </p>
          <div dir="ltr" className="break-all font-mono text-xs leading-6">
            <p>ID {d.id}</p>
            <p>To {d.address}</p>
            <p>TXID {d.txid}</p>
          </div>
          {d.status === 'review' ? (
            <div className="flex flex-wrap gap-2">
              <Input
                placeholder="نتیجه بررسی و مرجع مستندات"
                value={notes[d.id] ?? ''}
                maxLength={500}
                onChange={(e) => setNotes({ ...notes, [d.id]: e.target.value })}
              />
              {(['held', 'approved'] as const).map((status) => (
                <Button
                  key={status}
                  variant={status === 'held' ? 'outline' : 'default'}
                  disabled={action.isPending || (notes[d.id]?.trim().length ?? 0) < 5}
                  onClick={() => {
                    if (
                      window.confirm(
                        status === 'approved'
                          ? 'با تأیید این واریز، سفارش پرداخت‌شده ثبت و وب‌هوک پرداخت در صف ارسال قرار می‌گیرد. ادامه می‌دهید؟'
                          : 'واریز متوقف شود؟',
                      )
                    )
                      action.mutate({ id: d.id, status, note: notes[d.id] ?? '' });
                  }}
                >
                  {status === 'held' ? 'توقف واریز' : 'تأیید پس از بررسی'}
                </Button>
              ))}
            </div>
          ) : (
            <p>{d.review_note}</p>
          )}
        </article>
      ))}
    </AdminShell>
  );
}
