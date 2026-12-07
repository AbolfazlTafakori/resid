'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, Trash2 } from 'lucide-react';
import { useParams } from 'next/navigation';
import * as React from 'react';
import { toast } from 'sonner';
import { AdminShell } from '@/components/admin-shell';
import { MerchantTabs } from '@/components/merchant-tabs';
import { PaginationControls } from '@/components/pagination-controls';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CopyButton } from '@/components/ui/copy-button';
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
import { bffFetch, buildBffCsvUrl } from '@/lib/api-client';
import { BANK_LABELS_FA, formatJalaliDateTime } from '@/lib/format';

interface CardItem {
  id: string;
  bank_code: string;
  card_number_masked: string;
  has_full_card?: boolean;
  sheba: string;
  owner_name: string;
  status: 'active' | 'inactive';
  created_at: string;
}

export default function MerchantCardsPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [page, setPage] = React.useState(1);
  const [statusFilter, setStatusFilter] = React.useState('');
  const [bankCode, setBankCode] = React.useState('melli');
  const [cardFull, setCardFull] = React.useState('');
  const [cardMasked, setCardMasked] = React.useState('');
  const [sheba, setSheba] = React.useState('');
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
      const normalizedFull = cardFull.replace(/\D/g, '');
      return bffFetch(`merchants/${id}/cards`, {
        method: 'POST',
        body: JSON.stringify({
          bank_code: bankCode,
          ...(normalizedFull ? { card_number: normalizedFull } : {}),
          ...(cardMasked.trim() ? { card_number_masked: cardMasked.trim() } : {}),
          sheba: sheba.trim().toUpperCase(),
          owner_name: ownerName.trim(),
        }),
      });
    },
    onSuccess: () => {
      toast.success('کارت بانکی با موفقیت ثبت شد');
      setCardFull('');
      setCardMasked('');
      setSheba('');
      setOwnerName('');
      void qc.invalidateQueries({ queryKey: ['merchant-cards', id] });
    },
    onError: (err) => toast.error(err.message),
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
    onError: (err) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (cardId: string) =>
      bffFetch(`merchants/${id}/cards/${cardId}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('کارت بانکی حذف شد');
      setDeleteTarget(null);
      void qc.invalidateQueries({ queryKey: ['merchant-cards', id] });
    },
    onError: (err) => toast.error(err.message),
  });

  const items = cardsQuery.data?.items ?? [];

  return (
    <AdminShell title="کارت‌های بانکی فروشنده">
      <MerchantTabs merchantId={id} />

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>افزودن کارت جدید</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-3 md:grid-cols-5"
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate();
            }}
          >
            <div className="space-y-1">
              <Label htmlFor="c-bank">بانک</Label>
              <select
                id="c-bank"
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={bankCode}
                onChange={(e) => setBankCode(e.target.value)}
              >
                {Object.entries(BANK_LABELS_FA).map(([code, label]) => (
                  <option key={code} value={code}>
                    {label} ({code})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="c-full">شماره کارت ۱۶ رقمی (برای کپی در چک‌اوت)</Label>
              <Input
                id="c-full"
                dir="ltr"
                placeholder="6037997512341234"
                value={cardFull}
                onChange={(e) => setCardFull(e.target.value)}
                className="font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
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
            <div className="space-y-1">
              <Label htmlFor="c-sheba">شماره شبا</Label>
              <Input
                id="c-sheba"
                dir="ltr"
                required
                placeholder="IR060170000000100324200001"
                value={sheba}
                onChange={(e) => setSheba(e.target.value)}
                className="font-mono text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="c-owner">نام دارنده</Label>
              <Input id="c-owner" required value={ownerName} onChange={(e) => setOwnerName(e.target.value)} />
            </div>
            <div className="flex items-end">
              <Button type="submit" className="w-full" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'در حال ثبت...' : 'ثبت کارت'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-5">
          <div className="mb-4 flex gap-3">
            <select
              aria-label="فیلتر وضعیت کارت"
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">همه کارت‌ها</option>
              <option value="active">فعال</option>
              <option value="inactive">غیرفعال</option>
            </select>
          </div>

          {cardsQuery.isLoading ? (
            <TableSkeleton rows={4} cols={7} />
          ) : items.length === 0 ? (
            <EmptyState icon={CreditCard} title="کارتی ثبت نشده است" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>بانک</TableHead>
                  <TableHead>شماره کارت</TableHead>
                  <TableHead>شبا</TableHead>
                  <TableHead>دارنده</TableHead>
                  <TableHead>وضعیت</TableHead>
                  <TableHead>تاریخ ثبت</TableHead>
                  <TableHead>عملیات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="text-xs font-medium">
                      {BANK_LABELS_FA[c.bank_code] ?? c.bank_code}
                    </TableCell>
                    <TableCell dir="ltr" className="text-end font-mono text-xs">
                      {c.card_number_masked}
                    </TableCell>
                    <TableCell className="text-xs">
                      <div className="flex items-center gap-1 justify-end">
                        <span dir="ltr" className="font-mono">{c.sheba}</span>
                        <CopyButton value={c.sheba} label="کپی شبا" toastMessage="شماره شبا کپی شد" size="icon" className="h-6 w-6" />
                      </div>
                    </TableCell>
                    <TableCell>{c.owner_name}</TableCell>
                    <TableCell>
                      <Badge variant={c.status === 'active' ? 'success' : 'secondary'}>
                        {c.status === 'active' ? 'فعال' : 'غیرفعال'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs tabular-nums">
                      {formatJalaliDateTime(c.created_at)}
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => toggleMutation.mutate(c)}
                        >
                          {c.status === 'active' ? 'غیرفعال' : 'فعال'}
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
