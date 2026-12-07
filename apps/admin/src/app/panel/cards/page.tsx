'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, Plus, Trash2 } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { MerchantShell } from '@/components/merchant-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Label } from '@/components/ui/input';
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
import { BANK_LABELS_FA, formatJalaliDateTime, normalizeInputDigits } from '@/lib/format';

interface CardItem {
  id: string;
  bank_code: string;
  card_number_masked: string;
  sheba: string;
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
          owner_name: ownerName.trim(),
        }),
      });
    },
    onSuccess: () => {
      toast.success('کارت بانکی ثبت شد');
      setCardFull('');
      setSheba('');
      setOwnerName('');
      void qc.invalidateQueries({ queryKey: ['merchant-portal', 'cards'] });
    },
    onError: (err) => toast.error(err.message),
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
    onError: (err) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => merchantBffFetch(`cards/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('کارت حذف شد');
      setDeleteTarget(null);
      void qc.invalidateQueries({ queryKey: ['merchant-portal', 'cards'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const cards = cardsQuery.data?.items ?? [];
  const banks = banksQuery.data?.items ?? [];

  return (
    <MerchantShell title="کارت‌های بانکی" subtitle="تعریف کارت‌های مقصد فروشگاه (شماره ۱۶ رقمی به‌صورت امن رمزنگاری می‌شود)">
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>افزودن کارت بانکی جدید</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-3 md:grid-cols-2 lg:grid-cols-4"
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate();
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="mc-bank">بانک</Label>
              <select
                id="mc-bank"
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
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
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="mc-num">شماره کارت ۱۶ رقمی</Label>
              <Input
                id="mc-num"
                dir="ltr"
                required
                placeholder="6037997512345678"
                value={cardFull}
                onChange={(e) => setCardFull(e.target.value)}
                className="font-mono text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="mc-sheba">شماره شبا (اختیاری)</Label>
              <Input
                id="mc-sheba"
                dir="ltr"
                placeholder="IR..."
                value={sheba}
                onChange={(e) => setSheba(e.target.value)}
                className="font-mono text-xs"
              />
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
            <div className="md:col-span-2 lg:col-span-4">
              <Button type="submit" disabled={createMutation.isPending}>
                <CreditCard className="h-4 w-4" aria-hidden="true" />
                <span>ثبت کارت</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-5">
          {cardsQuery.isLoading ? (
            <TableSkeleton rows={4} cols={5} />
          ) : cards.length === 0 ? (
            <EmptyState
              icon={CreditCard}
              title="کارتی ثبت نشده است"
              description="ابتدا یک کارت بانکی فعال اضافه کنید و سپس یک دستگاه رله اندروید به آن متصل کنید."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>بانک</TableHead>
                  <TableHead>شماره کارت (ماسک‌شده)</TableHead>
                  <TableHead>دارنده / شبا</TableHead>
                  <TableHead>وضعیت</TableHead>
                  <TableHead>عملیات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cards.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="text-xs font-medium">
                      {BANK_LABELS_FA[c.bank_code] ?? c.bank_code}
                    </TableCell>
                    <TableCell dir="ltr" className="font-mono text-xs font-semibold">
                      {c.card_number_masked}
                    </TableCell>
                    <TableCell className="text-xs">
                      <div>{c.owner_name}</div>
                      {c.sheba && (
                        <div dir="ltr" className="font-mono text-[11px] text-muted-foreground">
                          {c.sheba}
                        </div>
                      )}
                      <div className="text-[11px] text-muted-foreground tabular-nums">
                        {formatJalaliDateTime(c.created_at)}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={c.status === 'active' ? 'success' : 'secondary'}>
                        {c.status === 'active' ? 'فعال' : 'غیرفعال'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={toggleMutation.isPending}
                          onClick={() => toggleMutation.mutate(c)}
                        >
                          {c.status === 'active' ? 'غیرفعال‌سازی' : 'فعال‌سازی'}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          onClick={() => setDeleteTarget(c)}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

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
