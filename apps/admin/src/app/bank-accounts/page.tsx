'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, Landmark, Plus, Power, Store, Trash2 } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { AdminShell } from '@/components/admin-shell';
import {
  type CardSharing,
  cardErrorFa,
  ShareCardButton,
  SharedWithNote,
} from '@/components/card-sharing';
import {
  ACCOUNT_NUMBER_HINT,
  AccountNumberRow,
  cleanAccountNumber,
} from '@/components/ui/account-number-row';
import { BankCardVisual } from '@/components/ui/bank-card-visual';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Label, Select } from '@/components/ui/input';
import { QueryErrorBanner } from '@/components/ui/query-state';
import { CardGridSkeleton } from '@/components/ui/skeleton';
import { useAdminPermissions } from '@/lib/admin-auth';
import { bffFetch } from '@/lib/api-client';
import { BANK_LABELS_FA, normalizeInputDigits, toPersianDigits } from '@/lib/format';

interface MerchantItem {
  id: string;
  name: string;
  slug: string;
  status: 'active' | 'suspended';
}

interface BankAccountItem extends CardSharing {
  id: string;
  merchant_id: string;
  bank_code: string;
  card_number_masked: string;
  sheba: string;
  account_number: string | null;
  owner_name: string;
  status: 'active' | 'inactive';
  created_at: string;
}

interface BankAccountsOverview {
  merchants: MerchantItem[];
  accounts: BankAccountItem[];
}

async function fetchAllPages<T>(resource: string): Promise<T[]> {
  const items: T[] = [];
  let page = 1;
  let hasMore = true;
  while (hasMore) {
    const result = await bffFetch<{ items: T[]; total: number }>(
      `${resource}?page=${page}&limit=100`,
    );
    items.push(...result.items);
    hasMore = items.length < result.total && result.items.length > 0;
    if (hasMore) page += 1;
  }
  return items;
}

export default function BankAccountsPage() {
  const qc = useQueryClient();
  const { canOperate, isSupportOnly } = useAdminPermissions();
  const [createOpen, setCreateOpen] = React.useState(false);
  const [ownerId, setOwnerId] = React.useState('');
  const [bankCode, setBankCode] = React.useState('melli');
  const [cardFull, setCardFull] = React.useState('');
  const [cardMasked, setCardMasked] = React.useState('');
  const [sheba, setSheba] = React.useState('');
  const [accountNumber, setAccountNumber] = React.useState('');
  const [ownerName, setOwnerName] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [merchantFilter, setMerchantFilter] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('');
  const [deleteTarget, setDeleteTarget] = React.useState<BankAccountItem | null>(null);

  const overviewQuery = useQuery({
    queryKey: ['bank-accounts-overview'],
    queryFn: async (): Promise<BankAccountsOverview> => {
      const merchants = await fetchAllPages<MerchantItem>('merchants');
      const cardResults = await Promise.all(
        merchants.map(async (merchant) => {
          return fetchAllPages<BankAccountItem>(`merchants/${merchant.id}/cards`);
        }),
      );
      const unique = new Map<string, BankAccountItem>();
      for (const card of cardResults.flat()) {
        if (!unique.has(card.id)) unique.set(card.id, card);
      }
      return { merchants, accounts: [...unique.values()] };
    },
  });

  React.useEffect(() => {
    if (!ownerId && overviewQuery.data?.merchants[0])
      setOwnerId(overviewQuery.data.merchants[0].id);
  }, [overviewQuery.data?.merchants, ownerId]);

  const createMutation = useMutation({
    mutationFn: () => {
      const normalizedFull = normalizeInputDigits(cardFull).replace(/\D/g, '');
      return bffFetch(`merchants/${ownerId}/cards`, {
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
      toast.success('حساب بانکی به مرکز حساب‌ها اضافه شد');
      setCardFull('');
      setCardMasked('');
      setSheba('');
      setAccountNumber('');
      setOwnerName('');
      setCreateOpen(false);
      void qc.invalidateQueries({ queryKey: ['bank-accounts-overview'] });
    },
    onError: (err) => toast.error(cardErrorFa(err)),
  });

  const toggleMutation = useMutation({
    mutationFn: (account: BankAccountItem) =>
      bffFetch(`merchants/${account.merchant_id}/cards/${account.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: account.status === 'active' ? 'inactive' : 'active' }),
      }),
    onSuccess: () => {
      toast.success('وضعیت حساب بانکی بروزرسانی شد');
      void qc.invalidateQueries({ queryKey: ['bank-accounts-overview'] });
    },
    onError: (err) => toast.error(cardErrorFa(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (account: BankAccountItem) =>
      bffFetch(`merchants/${account.merchant_id}/cards/${account.id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('حساب بانکی حذف شد');
      setDeleteTarget(null);
      void qc.invalidateQueries({ queryKey: ['bank-accounts-overview'] });
    },
    onError: (err) => toast.error(cardErrorFa(err)),
  });

  const merchants = overviewQuery.data?.merchants ?? [];
  const merchantNames = new Map(merchants.map((merchant) => [merchant.id, merchant.name]));
  const accounts = (overviewQuery.data?.accounts ?? []).filter((account) => {
    const haystack =
      `${account.card_number_masked} ${account.owner_name} ${BANK_LABELS_FA[account.bank_code] ?? account.bank_code} ${merchantNames.get(account.merchant_id) ?? ''}`.toLowerCase();
    return (
      (!search.trim() || haystack.includes(search.trim().toLowerCase())) &&
      (!merchantFilter || account.merchant_id === merchantFilter) &&
      (!statusFilter || account.status === statusFilter)
    );
  });
  const activeCount = (overviewQuery.data?.accounts ?? []).filter(
    (account) => account.status === 'active',
  ).length;

  return (
    <AdminShell
      title="مرکز حساب‌های بانکی"
      subtitle="مدیریت متمرکز کارت‌ها و حساب‌های مقصد، سپس تخصیص کنترل‌شده به هر فروشگاه"
      actions={
        canOperate ? (
          <Button size="sm" onClick={() => setCreateOpen((open) => !open)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{createOpen ? 'بستن فرم' : 'افزودن حساب بانکی'}</span>
          </Button>
        ) : undefined
      }
    >
      {isSupportOnly && (
        <div className="mb-5">
          <Badge variant="warning">حالت فقط مشاهده</Badge>
        </div>
      )}

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Card className="min-w-0">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">فروشگاه‌های فعال</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums">
              {toPersianDigits(merchants.filter((m) => m.status === 'active').length)}
            </p>
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">کل حساب‌ها</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums">
              {toPersianDigits(overviewQuery.data?.accounts.length ?? 0)}
            </p>
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">حساب‌های فعال</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums">
              {toPersianDigits(activeCount)}
            </p>
          </CardContent>
        </Card>
      </div>

      {createOpen && canOperate && (
        <Card className="mb-6 overflow-hidden">
          <CardHeader className="border-b border-border/70 bg-muted/20">
            <CardTitle className="flex items-center gap-2 text-base">
              <Landmark className="h-4 w-4 text-primary" aria-hidden="true" />
              افزودن حساب و کارت مقصد
            </CardTitle>
            <CardDescription>
              مالک حساب را انتخاب کنید. بعد از ثبت، از دکمهٔ تخصیص می‌توانید همین حساب را برای
              فروشگاه‌های دیگر فعال کنید.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 sm:p-5">
            <form
              className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
              onSubmit={(event) => {
                event.preventDefault();
                createMutation.mutate();
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="central-owner">فروشگاه مالک</Label>
                <Select
                  id="central-owner"
                  value={ownerId}
                  onChange={(event) => setOwnerId(event.target.value)}
                  required
                >
                  {merchants.map((merchant) => (
                    <option key={merchant.id} value={merchant.id}>
                      {merchant.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="central-bank">بانک</Label>
                <Select
                  id="central-bank"
                  value={bankCode}
                  onChange={(event) => setBankCode(event.target.value)}
                >
                  {Object.entries(BANK_LABELS_FA).map(([code, label]) => (
                    <option key={code} value={code}>
                      {label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="central-card">شماره کارت ۱۶ رقمی</Label>
                <Input
                  id="central-card"
                  dir="ltr"
                  inputMode="numeric"
                  placeholder="6037997512341234"
                  value={cardFull}
                  onChange={(event) => setCardFull(event.target.value)}
                  className="font-mono text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="central-mask">ماسک نمایشی</Label>
                <Input
                  id="central-mask"
                  dir="ltr"
                  placeholder="6037-99**-****-1234"
                  value={cardMasked}
                  onChange={(event) => setCardMasked(event.target.value)}
                  className="font-mono text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="central-account">شماره حساب</Label>
                <Input
                  id="central-account"
                  dir="ltr"
                  inputMode="numeric"
                  required
                  placeholder="1234567890"
                  value={accountNumber}
                  onChange={(event) => setAccountNumber(event.target.value)}
                  className="font-mono text-sm"
                  aria-describedby="central-account-hint"
                />
                <p
                  id="central-account-hint"
                  className="text-[11px] leading-relaxed text-muted-foreground"
                >
                  {ACCOUNT_NUMBER_HINT}
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="central-sheba">شماره شبا</Label>
                <Input
                  id="central-sheba"
                  dir="ltr"
                  placeholder="IR060170000000100324200001"
                  value={sheba}
                  onChange={(event) => setSheba(event.target.value)}
                  className="font-mono text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="central-owner-name">نام دارنده حساب</Label>
                <Input
                  id="central-owner-name"
                  required
                  value={ownerName}
                  onChange={(event) => setOwnerName(event.target.value)}
                />
              </div>
              <div className="flex items-end sm:col-span-2 xl:col-span-4">
                <Button
                  type="submit"
                  disabled={createMutation.isPending || !ownerId}
                  className="w-full sm:w-auto"
                >
                  <CreditCard className="h-4 w-4" aria-hidden="true" />
                  {createMutation.isPending ? 'در حال ثبت...' : 'ثبت حساب بانکی'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-4 sm:p-5">
          <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_220px_180px]">
            <Input
              aria-label="جستجوی حساب‌ها"
              placeholder="جستجو بر اساس کارت، بانک، دارنده یا فروشگاه"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <Select
              aria-label="فیلتر فروشگاه"
              value={merchantFilter}
              onChange={(event) => setMerchantFilter(event.target.value)}
            >
              <option value="">همه فروشگاه‌ها</option>
              {merchants.map((merchant) => (
                <option key={merchant.id} value={merchant.id}>
                  {merchant.name}
                </option>
              ))}
            </Select>
            <Select
              aria-label="فیلتر وضعیت حساب"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="">همه وضعیت‌ها</option>
              <option value="active">فعال</option>
              <option value="inactive">غیرفعال</option>
            </Select>
          </div>

          {overviewQuery.isLoading ? (
            <CardGridSkeleton count={3} />
          ) : overviewQuery.isError ? (
            <QueryErrorBanner
              error={overviewQuery.error}
              onRetry={() => void overviewQuery.refetch()}
            />
          ) : accounts.length === 0 ? (
            <EmptyState
              icon={CreditCard}
              title="حساب بانکی پیدا نشد"
              description="فیلترها را تغییر دهید یا یک حساب بانکی جدید بسازید."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {accounts.map((account) => (
                <BankCardVisual
                  key={account.id}
                  bankCode={account.bank_code}
                  cardNumberDisplay={account.card_number_masked}
                  ownerName={account.owner_name}
                  sheba={account.sheba}
                  status={account.status}
                  createdAt={account.created_at}
                  details={
                    <>
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/35 px-2.5 py-2 text-xs">
                        <span className="flex items-center gap-1.5 text-muted-foreground">
                          <Store className="h-3.5 w-3.5" aria-hidden="true" />
                          مالک حساب
                        </span>
                        <span className="truncate font-semibold text-foreground">
                          {merchantNames.get(account.merchant_id) ?? 'فروشگاه حذف‌شده'}
                        </span>
                      </div>
                      <AccountNumberRow
                        accountNumber={account.account_number}
                        onSave={async (value) => {
                          await bffFetch(`merchants/${account.merchant_id}/cards/${account.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ account_number: value }),
                          });
                          void qc.invalidateQueries({ queryKey: ['bank-accounts-overview'] });
                        }}
                        readOnly={!canOperate}
                      />
                      <SharedWithNote sharing={account} />
                    </>
                  }
                  actions={
                    canOperate ? (
                      <div className="flex flex-wrap gap-2">
                        {<ShareCardButton merchantId={account.merchant_id} card={account} />}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => toggleMutation.mutate(account)}
                        >
                          <Power className="h-3.5 w-3.5" aria-hidden="true" />
                          {account.status === 'active' ? 'غیرفعال‌کردن' : 'فعال‌کردن'}
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={() => setDeleteTarget(account)}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          حذف
                        </Button>
                      </div>
                    ) : undefined
                  }
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="حذف حساب بانکی"
        description={`آیا حساب «${deleteTarget?.card_number_masked ?? ''}» حذف شود؟ کارت از مسیرهای دریافت فعال خارج می‌شود و سابقهٔ تراکنش‌ها حفظ خواهد شد.`}
        confirmLabel="بله، حذف شود"
        destructive
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) void deleteMutation.mutateAsync(deleteTarget);
        }}
      />
    </AdminShell>
  );
}
