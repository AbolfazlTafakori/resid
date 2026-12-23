'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, Plus, Power, Trash2 } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import {
  type CardSharing,
  cardErrorFa,
  SharedInNote,
  SharedWithNote,
} from '@/components/card-sharing';
import { MerchantShell } from '@/components/merchant-shell';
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
import { CardGridSkeleton } from '@/components/ui/skeleton';
import { merchantBffFetch } from '@/lib/api-client';
import { BANK_LABELS_FA, normalizeInputDigits, toPersianDigits } from '@/lib/format';

interface CardItem extends CardSharing {
  id: string;
  bank_code: string;
  card_number_masked: string;
  sheba: string;
  account_number: string | null;
  owner_name: string;
  status: 'active' | 'inactive';
  created_at: string;
}

interface BankCatalogItem {
  bank_code: string;
  bank_name_fa: string;
}

export default function MerchantCardsPage() {
  const qc = useQueryClient();
  const [bankCode, setBankCode] = React.useState('melli');
  const [cardFull, setCardFull] = React.useState('');
  const [sheba, setSheba] = React.useState('');
  const [accountNumber, setAccountNumber] = React.useState('');
  const [ownerName, setOwnerName] = React.useState('');
  const [deleteTarget, setDeleteTarget] = React.useState<CardItem | null>(null);

  const banksQuery = useQuery({
    queryKey: ['merchant-portal', 'bank-catalog'],
    queryFn: () => merchantBffFetch<{ items: BankCatalogItem[] }>('bank-catalog'),
  });

  const cardsQuery = useQuery({
    queryKey: ['merchant-portal', 'cards'],
    queryFn: () => merchantBffFetch<{ items: CardItem[] }>('cards?page=1&limit=50'),
  });

  const createMutation = useMutation({
    mutationFn: () => {
      const normalizedCard = normalizeInputDigits(cardFull).replace(/\D/g, '');
      return merchantBffFetch('cards', {
        method: 'POST',
        body: JSON.stringify({
          bank_code: bankCode,
          card_number: normalizedCard,
          sheba: sheba.trim().toUpperCase(),
          account_number: cleanAccountNumber(accountNumber),
          owner_name: ownerName.trim(),
        }),
      });
    },
    onSuccess: () => {
      toast.success('کارت بانکی ثبت شد');
      setCardFull('');
      setSheba('');
      setAccountNumber('');
      setOwnerName('');
      void qc.invalidateQueries({ queryKey: ['merchant-portal', 'cards'] });
    },
    onError: (err) => toast.error(cardErrorFa(err)),
  });

  const accountMutation = useMutation({
    mutationFn: (params: { id: string; accountNumber: string | null }) =>
      merchantBffFetch(`cards/${params.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ account_number: params.accountNumber }),
      }),
    onSuccess: () => {
      toast.success('شماره حساب ذخیره شد');
      void qc.invalidateQueries({ queryKey: ['merchant-portal', 'cards'] });
    },
    onError: (err) => toast.error(cardErrorFa(err)),
  });

  const toggleMutation = useMutation({
    mutationFn: (c: CardItem) =>
      merchantBffFetch(`cards/${c.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: c.status === 'active' ? 'inactive' : 'active' }),
      }),
    onSuccess: () => {
      toast.success('وضعیت کارت تغییر کرد');
      void qc.invalidateQueries({ queryKey: ['merchant-portal', 'cards'] });
    },
    onError: (err) => toast.error(cardErrorFa(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => merchantBffFetch(`cards/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('کارت حذف شد');
      setDeleteTarget(null);
      void qc.invalidateQueries({ queryKey: ['merchant-portal', 'cards'] });
    },
    onError: (err) => toast.error(cardErrorFa(err)),
  });

  const cards = cardsQuery.data?.items ?? [];
  const banks = banksQuery.data?.items ?? [];
  const normalizedPreviewDigits = normalizeInputDigits(cardFull).replace(/\D/g, '').slice(0, 16);

  return (
    <MerchantShell
      title="کارت‌های بانکی"
      subtitle="تعریف کارت‌های مقصد فروشگاه (شماره 16 رقمی به‌صورت امن رمزنگاری می‌شود)"
    >
      <Card className="mb-6">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Plus className="h-4 w-4" aria-hidden="true" />
            </span>
            <span>افزودن کارت بانکی جدید</span>
          </CardTitle>
          <CardDescription>
            مشخصات کارت را وارد کنید؛ پیش‌نمایش کارت مقصد به‌صورت زنده نمایش داده می‌شود.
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
                <Label htmlFor="mc-bank">بانک صادرکننده</Label>
                <Select
                  id="mc-bank"
                  value={bankCode}
                  onChange={(e) => setBankCode(e.target.value)}
                >
                  {banks.length > 0
                    ? banks.map((b) => (
                        <option key={b.bank_code} value={b.bank_code}>
                          {b.bank_name_fa}
                        </option>
                      ))
                    : Object.entries(BANK_LABELS_FA).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mc-num">شماره کارت 16 رقمی</Label>
                <Input
                  id="mc-num"
                  dir="ltr"
                  required
                  inputMode="numeric"
                  placeholder="6037997512345678"
                  value={cardFull}
                  onChange={(e) => setCardFull(e.target.value)}
                  className="font-mono text-xs tracking-wider"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mc-sheba">شماره شبا (اختیاری)</Label>
                <Input
                  id="mc-sheba"
                  dir="ltr"
                  placeholder="IR060170000000100324200001"
                  value={sheba}
                  onChange={(e) => setSheba(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="mc-account">شماره حساب (طبق پیامک بانک)</Label>
                <Input
                  id="mc-account"
                  dir="ltr"
                  required
                  inputMode="numeric"
                  placeholder="1234567890"
                  aria-describedby="mc-account-hint"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  className="font-mono text-xs"
                />
                <p id="mc-account-hint" className="text-[11px] text-muted-foreground">
                  {ACCOUNT_NUMBER_HINT}
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mc-owner">نام دارنده حساب</Label>
                <Input
                  id="mc-owner"
                  required
                  placeholder="نام و نام خانوادگی"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" disabled={createMutation.isPending}>
                  <CreditCard className="h-4 w-4" aria-hidden="true" />
                  <span>{createMutation.isPending ? 'در حال ثبت...' : 'ثبت کارت بانکی'}</span>
                </Button>
              </div>
            </form>

            <div className="lg:col-span-5">
              <BankCardVisual
                isPreview
                bankCode={bankCode}
                cardNumberDisplay={normalizedPreviewDigits}
                ownerName={ownerName}
                sheba={sheba.trim().toUpperCase()}
                status="active"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-bold text-foreground">
          کارت‌های ثبت‌شده ({toPersianDigits(cards.length)})
        </h2>
      </div>

      {cardsQuery.isLoading ? (
        <CardGridSkeleton count={3} />
      ) : cards.length === 0 ? (
        <Card>
          <CardContent className="pt-6">
            <EmptyState
              icon={CreditCard}
              title="کارتی ثبت نشده است"
              description="ابتدا یک کارت بانکی فعال اضافه کنید و سپس یک دستگاه رله اندروید به آن متصل کنید."
            />
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {cards.map((c) => (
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
                      onSave={(value) =>
                        accountMutation.mutateAsync({ id: c.id, accountNumber: value })
                      }
                    />
                    <SharedWithNote sharing={c} />
                  </>
                )
              }
              actions={c.is_shared_in ? undefined : (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={toggleMutation.isPending}
                    onClick={() => toggleMutation.mutate(c)}
                    className="flex-1"
                  >
                    <Power className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{c.status === 'active' ? 'غیرفعال‌سازی' : 'فعال‌سازی'}</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    aria-label={`حذف کارت ${c.card_number_masked}`}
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

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="حذف کارت بانکی"
        description={`آیا کارت ${deleteTarget?.card_number_masked ?? ''} حذف شود؟`}
        confirmLabel="حذف کارت"
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) return void deleteMutation.mutateAsync(deleteTarget.id);
        }}
      />
    </MerchantShell>
  );
}
