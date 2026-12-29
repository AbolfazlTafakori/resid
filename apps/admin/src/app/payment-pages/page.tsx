'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, QrCode } from 'lucide-react';
import * as React from 'react';
import { AdminShell } from '@/components/admin-shell';
import { SourceSettings, useCryptoOwner } from '@/components/crypto-source-settings';
import { useMerchantScope } from '@/components/merchant-scope';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { CopyButton } from '@/components/ui/copy-button';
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
import { BffApiError, bffFetch } from '@/lib/api-client';
import { formatJalaliDateTime, formatTomanParts, toPersianDigits } from '@/lib/format';
import { parsePageToman } from '@/lib/payment-page-amount';

interface PaymentPageItem {
  /** The row's own id, which the enable and disable routes take. */
  id: string;
  /** What appears in the address a payer opens. Never the row id: that one would answer nothing. */
  public_id: string;
  url: string;
  title: string;
  note: string | null;
  min_amount_rial: number;
  max_amount_rial: number | null;
  ttl_seconds: number;
  active: boolean;
  crypto_enabled: boolean;
  created_at: string;
}

function failure(error: unknown) {
  if (!(error instanceof BffApiError)) return 'ارتباط با سرور برقرار نشد.';
  if (error.status === 403) return 'دسترسی لازم برای این فروشگاه را ندارید.';
  if (error.status === 401) return 'دوباره وارد حساب شوید.';
  return 'خطای درخواست (' + String(error.status) + (error.code ? '، ' + error.code : '') + ')';
}

function toman(rial: number): string {
  const { tomanNumber, remainderText } = formatTomanParts(rial);
  return remainderText ? `${tomanNumber} تومان ${remainderText}` : `${tomanNumber} تومان`;
}

export default function PaymentPagesPage() {
  const { merchantId } = useMerchantScope();
  const queryClient = useQueryClient();
  const canApprove = useCryptoOwner(merchantId);
  const authorization = useMutation({
    mutationFn: ({ item, shop }: { item: PaymentPageItem; shop: string }) =>
      bffFetch('payment-pages/' + item.id + '/crypto?merchant_id=' + encodeURIComponent(shop), {
        method: 'POST',
        body: JSON.stringify({ enabled: !item.crypto_enabled }),
      }),
    onSuccess: (_, vars) =>
      queryClient.invalidateQueries({ queryKey: ['admin-payment-pages', vars.shop] }),
  });

  const [title, setTitle] = React.useState('');
  const [note, setNote] = React.useState('');
  const [minToman, setMinToman] = React.useState('1000');
  const [maxToman, setMaxToman] = React.useState('');
  const [formError, setFormError] = React.useState<string | null>(null);

  const listKey = ['admin-payment-pages', merchantId];
  const query = useQuery({
    queryKey: listKey,
    queryFn: () => {
      const qs = new URLSearchParams();
      if (merchantId) qs.set('merchant_id', merchantId);
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return bffFetch<{ items: PaymentPageItem[] }>(`payment-pages${suffix}`);
    },
  });

  const create = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      bffFetch('payment-pages', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => {
      setTitle('');
      setNote('');
      setMaxToman('');
      setFormError(null);
      void queryClient.invalidateQueries({ queryKey: listKey });
    },
    onError: (error) => setFormError('ساخت صفحه انجام نشد. ' + failure(error)),
  });

  const toggle = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => {
      const qs = merchantId ? `?merchant_id=${encodeURIComponent(merchantId)}` : '';
      return bffFetch(`payment-pages/${id}/${active ? 'enable' : 'disable'}${qs}`, {
        method: 'POST',
      });
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: listKey }),
  });

  function submit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('عنوان صفحه را بنویسید؛ پرداخت‌کننده همین را می‌بیند.');
      return;
    }
    const min = parsePageToman(minToman);
    const max = maxToman.trim() ? parsePageToman(maxToman) : undefined;
    if (max === null) {
      setFormError('سقف مبلغ باید عدد صحیح مثبت باشد.');
      return;
    }
    if (min === null) {
      setFormError('کمترین مبلغ باید عدد صحیح مثبت باشد.');
      return;
    }
    if (max !== undefined && max < min) {
      setFormError('سقف نمی‌تواند از کف کمتر باشد.');
      return;
    }
    setFormError(null);
    // Entered in Toman because that is what a shopkeeper thinks in; stored in Rial like every
    // other amount in the gateway.
    create.mutate({
      title: title.trim(),
      ...(note.trim() ? { note: note.trim() } : {}),
      min_amount_rial: min * 10,
      ...(max !== undefined ? { max_amount_rial: max * 10 } : {}),
      ...(merchantId ? { merchant_id: merchantId } : {}),
    });
  }

  const items = query.data?.items ?? [];

  return (
    <AdminShell
      title="صفحه‌های پرداخت"
      subtitle="یک آدرس ثابت که پرداخت‌کننده خودش مبلغ را در آن می‌نویسد. یک صفحه، هر تعداد پرداخت‌کننده، هر کدام با مبلغ و رسید خودش."
    >
      <SourceSettings merchant={merchantId} />
      <Card>
        <CardContent className="p-5">
          <h2 className="mb-4 text-sm font-bold">صفحه‌ی تازه</h2>
          <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5">
              <span className="text-xs text-muted-foreground">عنوان (پرداخت‌کننده می‌بیند)</span>
              <Input
                value={title}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setTitle(e.target.value)}
                placeholder="پرداخت به فروشگاه ..."
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs text-muted-foreground">توضیح کوتاه (اختیاری)</span>
              <Input
                value={note}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNote(e.target.value)}
                placeholder="مبلغ فاکتور خود را وارد کنید"
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs text-muted-foreground">کمترین مبلغ (تومان)</span>
              <Input
                dir="ltr"
                inputMode="numeric"
                value={minToman}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setMinToman(e.target.value)}
              />
            </label>
            <label className="space-y-1.5">
              <span className="text-xs text-muted-foreground">
                سقف مبلغ (تومان، خالی یعنی بی‌سقف)
              </span>
              <Input
                dir="ltr"
                inputMode="numeric"
                value={maxToman}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setMaxToman(e.target.value)}
                placeholder="—"
              />
            </label>
            {formError && (
              <p className="sm:col-span-2 text-xs font-semibold text-destructive">{formError}</p>
            )}
            <div className="sm:col-span-2">
              <Button type="submit" disabled={create.isPending}>
                {create.isPending ? 'در حال ساخت...' : 'ساخت صفحه'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="mt-5">
        <CardContent className="p-0">
          {authorization.isError && (
            <p role="alert" className="p-3 text-destructive">
              {failure(authorization.error)}
            </p>
          )}
          {query.isLoading ? (
            <TableSkeleton rows={3} />
          ) : query.isError ? (
            <div role="alert" className="p-5 text-sm">
              دریافت فهرست انجام نشد. {failure(query.error)}
              <Button type="button" onClick={() => void query.refetch()}>
                تلاش دوباره
              </Button>
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              icon={QrCode}
              title="هنوز صفحه‌ای ندارید"
              description="یک صفحه بسازید و آدرسش را به مشتری بدهید یا چاپ کنید. مبلغ را خود او می‌نویسد."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>عنوان</TableHead>
                  <TableHead>محدوده‌ی مبلغ</TableHead>
                  <TableHead>آدرس</TableHead>
                  <TableHead>وضعیت</TableHead>
                  <TableHead>ساخته شده</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => {
                  const url = item.url;
                  return (
                    <TableRow key={item.id}>
                      <TableCell>
                        <div className="font-semibold">{item.title}</div>
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                          <Badge variant={item.crypto_enabled ? 'success' : 'secondary'}>
                            {item.crypto_enabled ? 'رمزارز مجاز' : 'رمزارز خاموش'}
                          </Badge>
                          {canApprove && (
                            <Button
                              size="sm"
                              variant="outline"
                              aria-label={
                                (item.crypto_enabled ? 'لغو مجوز رمزارز ' : 'تأیید رمزارز ') +
                                item.title
                              }
                              disabled={!item.active || authorization.isPending || toggle.isPending}
                              onClick={() => {
                                const action = item.crypto_enabled
                                  ? 'مجوز دریافت رمزارز لغو شود؟'
                                  : 'دریافت رمزارز روی شبکه‌های مجاز فروشگاه تأیید شود؟';
                                if (window.confirm(item.title + '\n' + item.url + '\n' + action))
                                  authorization.mutate({ item, shop: merchantId });
                              }}
                            >
                              {item.crypto_enabled ? 'لغو مجوز' : 'تأیید رمزارز'}
                            </Button>
                          )}
                        </div>
                        {item.note && (
                          <div className="text-xs text-muted-foreground">{item.note}</div>
                        )}
                      </TableCell>
                      <TableCell className="text-xs">
                        {toman(item.min_amount_rial)}
                        {item.max_amount_rial === null
                          ? ' به بالا'
                          : ` تا ${toman(item.max_amount_rial)}`}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5">
                          <CopyButton value={url} />
                          <a
                            href={url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-muted-foreground hover:text-foreground"
                            aria-label="باز کردن صفحه"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </a>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={item.active ? 'success' : 'secondary'}>
                          {item.active ? 'باز' : 'بسته'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {toPersianDigits(formatJalaliDateTime(item.created_at))}
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={toggle.isPending || authorization.isPending}
                          onClick={() => toggle.mutate({ id: item.id, active: !item.active })}
                        >
                          {item.active ? 'بستن' : 'باز کردن'}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </AdminShell>
  );
}
