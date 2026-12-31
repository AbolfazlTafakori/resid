'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, Plus, Power, Trash2 } from 'lucide-react';
import { useParams } from 'next/navigation';
import * as React from 'react';
import { toast } from 'sonner';
import { AdminShell } from '@/components/admin-shell';
import {
  type CardSharing,
  cardErrorFa,
  ShareCardButton,
  SharedInNote,
  SharedWithNote,
} from '@/components/card-sharing';
import { MerchantTabs } from '@/components/merchant-tabs';
import { PaginationControls } from '@/components/pagination-controls';
import {
  ACCOUNT_NUMBER_HINT,
  AccountNumberRow,
  cleanAccountNumber,
} from '@/components/ui/account-number-row';
import { BankCardVisual } from '@/components/ui/bank-card-visual';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Label, Select } from '@/components/ui/input';
import { QueryErrorBanner, ReadOnlyRoleBanner } from '@/components/ui/query-state';
import { CardGridSkeleton } from '@/components/ui/skeleton';
import { useAdminPermissions } from '@/lib/admin-auth';
import { bffFetch, buildBffCsvUrl } from '@/lib/api-client';
import { BANK_LABELS_FA, normalizeInputDigits, toPersianDigits } from '@/lib/format';

interface CardItem extends CardSharing {
  id: string;
  bank_code: string;
  card_number_masked: string;
  has_full_card?: boolean;
  sheba: string;
  account_number: string | null;
  owner_name: string;
  status: 'active' | 'inactive';
  created_at: string;
}

export default function MerchantCardsPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const { canOperate, isSupportOnly } = useAdminPermissions(id);
  const [page, setPage] = React.useState(1);
  const [statusFilter, setStatusFilter] = React.useState('');
  const [bankCode, setBankCode] = React.useState('melli');
  const [cardFull, setCardFull] = React.useState('');
  const [cardMasked, setCardMasked] = React.useState('');
  const [sheba, setSheba] = React.useState('');
  const [accountNumber, setAccountNumber] = React.useState('');
  const [ownerName, setOwnerName] = React.useState('');
  const [deleteTarget, setDeleteTarget] = React.useState<CardItem | null>(null);

  const cardsQuery = useQuery({
    queryKey: ['merchant-cards', id, page, statusFilter],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), limit: '25' });
      if (statusFilter) qs.set('status', statusFilter);
      return bffFetch<{ items: CardItem[]; total: number }>(
        `merchants/${id}/cards?${qs.toString()}`,
      );
    },
  });

  const createMutation = useMutation({
    mutationFn: () => {
      const normalizedFull = normalizeInputDigits(cardFull).replace(/\D/g, '');
      return bffFetch(`merchants/${id}/cards`, {
        method: 'POST',
        body: JSON.stringify({
          bank_code: bankCode,
          ...(normalizedFull ? { card_number: normalizedFull } : {}),
          ...(cardMasked.trim() ? { card_number_masked: cardMasked.trim() } : {}),
          sheba: sheba.trim().toUpperCase(),
          account_number: cleanAccountNumber(accountNumber),
          owner_name: ownerName.trim(),
        }),
      });
    },
    onSuccess: () => {
      toast.success('کارت بانکی با موفقیت ثبت شد');
      setCardFull('');
      setCardMasked('');
      setSheba('');
      setAccountNumber('');
      setOwnerName('');
      void qc.invalidateQueries({ queryKey: ['merchant-cards', id] });
    },
    onError: (err) => toast.error(cardErrorFa(err)),
  });

  const accountMutation = useMutation({
    mutationFn: (params: { id: string; accountNumber: string | null }) =>
      bffFetch(`merchants/${id}/cards/${params.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ account_number: params.accountNumber }),
      }),
    onSuccess: () => {
      toast.success('شماره حساب ذخیره شد');
      void qc.invalidateQueries({ queryKey: ['merchant-cards', id] });
    },
    onError: (err) => toast.error(cardErrorFa(err)),
  });

  const toggleMutation = useMutation({
    mutationFn: (c: CardItem) =>
      bffFetch(`merchants/${id}/cards/${c.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: c.status === 'active' ? 'inactive' : 'active' }),
      }),
    onSuccess: () => {
      toast.success('وضعیت کارت بروزرسانی شد');
      void qc.invalidateQueries({ queryKey: ['merchant-cards', id] });
    },
    onError: (err) => toast.error(cardErrorFa(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (cardId: string) =>
      bffFetch(`merchants/${id}/cards/${cardId}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('کارت بانکی حذف شد');
      setDeleteTarget(null);
      void qc.invalidateQueries({ queryKey: ['merchant-cards', id] });
    },
    onError: (err) => toast.error(cardErrorFa(err)),
  });

  const items = cardsQuery.data?.items ?? [];
  const previewCardNumber =
    cardMasked.trim() || normalizeInputDigits(cardFull).replace(/\D/g, '').slice(0, 16);

  return (
    <AdminShell title="کارت‌های بانکی فروشنده" subtitle="مدیریت کارت‌های مقصد تسویه و اشتراک‌گذاری کنترل‌شده بین فروشگاه‌ها">
      <MerchantTabs merchantId={id} />
      {isSupportOnly && <ReadOnlyRoleBanner />}

      {canOperate && (
      <Card className="mb-6">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Plus className="h-4 w-4" aria-hidden="true" />
            </span>
            <span>افزودن کارت جدید</span>
          </CardTitle>
          <CardDescription>
            شماره کامل 16 رقمی با رمزنگاری ذخیره‌سازی می‌شود و برای دکمه کپی در صفحه پرداخت کاربرد دارد.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
            <form
              className="grid gap-4 sm:grid-cols-2 lg:col-span-7"
              onSubmit={(e) => {
                e.preventDefault();
                createMutation.mutate();
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="c-bank">بانک</Label>
                <Select
                  id="c-bank"
                  value={bankCode}
                  onChange={(e) => setBankCode(e.target.value)}
                >
                  {Object.entries(BANK_LABELS_FA).map(([code, label]) => (
                    <option key={code} value={code}>
                      {label} ({code})
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="c-full">شماره کارت 16 رقمی (برای کپی در چک‌اوت)</Label>
                <Input
                  id="c-full"
                  dir="ltr"
                  placeholder="6037997512341234"
                  value={cardFull}
                  onChange={(e) => setCardFull(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="c-mask">ماسک نمایشی (اختیاری)</Label>
                <Input
                  id="c-mask"
                  dir="ltr"
                  placeholder="6037-99**-****-1234"
                  value={cardMasked}
                  onChange={(e) => setCardMasked(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="c-sheba">شماره شبا (اختیاری)</Label>
                <Input
                  id="c-sheba"
                  dir="ltr"
                  placeholder="IR060170000000100324200001"
                  value={sheba}
                  onChange={(e) => setSheba(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="c-account">شماره حساب (طبق پیامک بانک)</Label>
                <Input
                  id="c-account"
                  dir="ltr"
                  required
                  inputMode="numeric"
                  placeholder="1234567890"
                  aria-describedby="c-account-hint"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  className="font-mono text-xs"
                />
                <p id="c-account-hint" className="text-[11px] text-muted-foreground">
                  {ACCOUNT_NUMBER_HINT}
                </p>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="c-owner">نام دارنده</Label>
                <Input
                  id="c-owner"
                  required
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" disabled={createMutation.isPending}>
                  <CreditCard className="h-4 w-4" aria-hidden="true" />
                  <span>{createMutation.isPending ? 'در حال ثبت...' : 'ثبت کارت'}</span>
                </Button>
              </div>
            </form>

            <div className="lg:col-span-5">
              <BankCardVisual
                isPreview
                bankCode={bankCode}
                cardNumberDisplay={previewCardNumber}
                ownerName={ownerName}
                sheba={sheba.trim().toUpperCase()}
                status="active"
              />
            </div>
          </div>
        </CardContent>
      </Card>
      )}

      <Card>
        <CardContent className="pt-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-semibold text-foreground">
              فهرست کارت‌ها ({toPersianDigits(cardsQuery.data?.total ?? items.length)})
            </span>
            <div className="w-44">
              <Select
                aria-label="فیلتر وضعیت کارت"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">همه کارت‌ها</option>
                <option value="active">فعال</option>
                <option value="inactive">غیرفعال</option>
              </Select>
            </div>
          </div>

          {cardsQuery.isLoading ? (
            <CardGridSkeleton count={3} />
          ) : cardsQuery.isError ? (
            <QueryErrorBanner error={cardsQuery.error} onRetry={() => void cardsQuery.refetch()} />
          ) : items.length === 0 ? (
            <EmptyState icon={CreditCard} title="کارتی ثبت نشده است" />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {items.map((c) => (
                <BankCardVisual
                  key={c.id}
                  bankCode={c.bank_code}
                  cardNumberDisplay={c.card_number_masked}
                  ownerName={c.owner_name}
                  sheba={c.sheba}
                  status={c.status}
                  createdAt={c.created_at}
                  details={
                    c.is_shared_in ? (
                      <SharedInNote />
                    ) : (
                      <>
                        <AccountNumberRow
                          accountNumber={c.account_number}
                          readOnly={!canOperate}
                          onSave={async (value) => {
                            if (!canOperate) return;
                            await accountMutation.mutateAsync({ id: c.id, accountNumber: value });
                          }}
                        />
                        <SharedWithNote sharing={c} />
                      </>
                    )
                  }
                  actions={!canOperate || c.is_shared_in ? undefined : (
                    <>
                      <ShareCardButton merchantId={id} card={c} />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        onClick={() => toggleMutation.mutate(c)}
                      >
                        <Power className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{c.status === 'active' ? 'غیرفعال' : 'فعال'}</span>
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => setDeleteTarget(c)}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>حذف</span>
                      </Button>
                    </>
                  )}
                />
              ))}
            </div>
          )}

          <PaginationControls
            page={page}
            limit={25}
            total={cardsQuery.data?.total ?? 0}
            onPageChange={setPage}
            csvUrl={buildBffCsvUrl(`merchants/${id}/cards`, { status: statusFilter })}
          />
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="حذف کارت بانکی"
        description={`آیا از حذف کارت «${deleteTarget?.card_number_masked ?? ''}» مطمئن هستید؟`}
        confirmLabel="بله، حذف شود"
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) void deleteMutation.mutateAsync(deleteTarget.id);
        }}
      />
    </AdminShell>
  );
}
