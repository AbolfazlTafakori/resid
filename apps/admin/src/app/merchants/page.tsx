'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Settings, Store } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { toast } from 'sonner';
import { AdminShell } from '@/components/admin-shell';
import { PaginationControls } from '@/components/pagination-controls';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CopyButton } from '@/components/ui/copy-button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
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
import { bffFetch, buildBffCsvUrl } from '@/lib/api-client';
import { formatJalaliDateTime } from '@/lib/format';

interface MerchantItem {
  id: string;
  name: string;
  slug: string;
  status: 'active' | 'suspended';
  webhook_url: string | null;
  created_at: string;
}

export default function MerchantsPage() {
  const qc = useQueryClient();
  const [page, setPage] = React.useState(1);
  const [search, setSearch] = React.useState('');
  const [status, setStatus] = React.useState('');
  const [openCreate, setOpenCreate] = React.useState(false);
  const [name, setName] = React.useState('');
  const [slug, setSlug] = React.useState('');
  const [webhookUrl, setWebhookUrl] = React.useState('');
  const [createdSecret, setCreatedSecret] = React.useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = React.useState<MerchantItem | null>(null);

  const query = useQuery({
    queryKey: ['merchants', page, search, status],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), limit: '25' });
      if (search.trim()) qs.set('search', search.trim());
      if (status) qs.set('status', status);
      return bffFetch<{ items: MerchantItem[]; total: number }>(`merchants?${qs.toString()}`);
    },
  });

  const createMutation = useMutation({
    mutationFn: () =>
      bffFetch<MerchantItem & { webhook_secret: string }>('merchants', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          slug: slug.trim(),
          webhook_url: webhookUrl.trim() ? webhookUrl.trim() : null,
        }),
      }),
    onSuccess: (data) => {
      toast.success('فروشنده جدید با موفقیت ایجاد شد');
      setCreatedSecret(data.webhook_secret);
      setName('');
      setSlug('');
      setWebhookUrl('');
      void qc.invalidateQueries({ queryKey: ['merchants'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: (m: MerchantItem) =>
      bffFetch(`merchants/${m.id}/${m.status === 'active' ? 'suspend' : 'activate'}`, {
        method: 'POST',
      }),
    onSuccess: (_, m) => {
      toast.success(
        m.status === 'active'
          ? `فروشنده «${m.name}» معلق شد`
          : `فروشنده «${m.name}» فعال شد`,
      );
      setConfirmTarget(null);
      void qc.invalidateQueries({ queryKey: ['merchants'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const items = query.data?.items ?? [];

  return (
    <AdminShell
      title="مدیریت فروشندگان"
      subtitle="ساخت، تنظیم وب‌هوک، مدیریت کارت‌های بانکی و دستگاه‌های رله هر فروشگاه"
      actions={
        <Dialog open={openCreate} onOpenChange={setOpenCreate}>
          <DialogTrigger asChild>
            <Button size="sm">
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>افزودن فروشنده جدید</span>
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>ایجاد فروشنده جدید</DialogTitle>
            </DialogHeader>
            {createdSecret ? (
              <div className="space-y-4">
                <p className="text-xs text-emerald-700 dark:text-emerald-300">
                  فروشنده ایجاد شد. کلید امضای وب‌هوک را ذخیره کنید (فقط یک‌بار نمایش داده می‌شود):
                </p>
                <div className="flex items-center justify-between gap-2 rounded-md border bg-muted p-3">
                  <pre dir="ltr" className="overflow-x-auto font-mono text-xs">
                    {createdSecret}
                  </pre>
                  <CopyButton value={createdSecret} label="کپی کلید وب‌هوک" toastMessage="کلید وب‌هوک کپی شد" />
                </div>
                <Button
                  type="button"
                  className="w-full"
                  onClick={() => {
                    setCreatedSecret(null);
                    setOpenCreate(false);
                  }}
                >
                  متوجه شدم، بستن
                </Button>
              </div>
            ) : (
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  createMutation.mutate();
                }}
              >
                <div className="space-y-1.5">
                  <Label htmlFor="m-name">نام فروشگاه</Label>
                  <Input id="m-name" required value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="m-slug">شناسه یکتا (Slug)</Label>
                  <Input
                    id="m-slug"
                    dir="ltr"
                    required
                    placeholder="my-shop"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    className="font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="m-webhook">آدرس وب‌هوک (اختیاری)</Label>
                  <Input
                    id="m-webhook"
                    dir="ltr"
                    type="url"
                    placeholder="https://shop.ir/webhook"
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    className="font-mono text-xs"
                  />
                </div>
                <Button type="submit" className="w-full" disabled={createMutation.isPending}>
                  {createMutation.isPending ? 'در حال ثبت...' : 'ثبت فروشنده'}
                </Button>
              </form>
            )}
          </DialogContent>
        </Dialog>
      }
    >
      <Card>
        <CardContent className="pt-5">
          <div className="mb-4 flex flex-wrap gap-3">
            <Input
              aria-label="جستجو بر اساس نام یا slug"
              className="max-w-xs"
              placeholder="جستجو بر اساس نام یا slug..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
            <div className="w-40">
              <Select
                aria-label="فیلتر وضعیت فروشنده"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">همه وضعیت‌ها</option>
                <option value="active">فعال</option>
                <option value="suspended">معلق</option>
              </Select>
            </div>
          </div>

          {query.isLoading ? (
            <TableSkeleton rows={5} cols={6} />
          ) : items.length === 0 ? (
            <EmptyState
              icon={Store}
              title="فروشنده‌ای یافت نشد"
              description="با فیلترهای انتخابی موردی پیدا نشد یا هنوز فروشنده‌ای ثبت نشده است."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>نام فروشگاه</TableHead>
                  <TableHead>Slug</TableHead>
                  <TableHead>وضعیت</TableHead>
                  <TableHead>وب‌هوک</TableHead>
                  <TableHead>تاریخ ایجاد</TableHead>
                  <TableHead>عملیات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="font-medium">
                      <Link href={`/merchants/${m.id}`} className="text-primary hover:underline">
                        {m.name}
                      </Link>
                    </TableCell>
                    <TableCell dir="ltr" className="text-end font-mono text-xs">
                      {m.slug}
                    </TableCell>
                    <TableCell>
                      <Badge dot variant={m.status === 'active' ? 'success' : 'destructive'}>
                        {m.status === 'active' ? 'فعال' : 'معلق'}
                      </Badge>
                    </TableCell>
                    <TableCell dir="ltr" className="max-w-xs truncate text-end font-mono text-xs text-muted-foreground">
                      {m.webhook_url ?? '—'}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground tabular-nums">
                      {formatJalaliDateTime(m.created_at)}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Button size="sm" variant="outline" asChild>
                          <Link href={`/merchants/${m.id}`}>
                            <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>مدیریت</span>
                          </Link>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant={m.status === 'active' ? 'destructive' : 'secondary'}
                          onClick={() => setConfirmTarget(m)}
                        >
                          {m.status === 'active' ? 'تعلیق' : 'فعال‌سازی'}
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
            total={query.data?.total ?? 0}
            onPageChange={setPage}
            csvUrl={buildBffCsvUrl('merchants', {
              search: search.trim() || undefined,
              status: status || undefined,
            })}
          />
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        onOpenChange={(open) => {
          if (!open) setConfirmTarget(null);
        }}
        destructive={confirmTarget?.status === 'active'}
        title={confirmTarget?.status === 'active' ? 'تعلیق فروشنده' : 'فعال‌سازی فروشنده'}
        description={
          confirmTarget?.status === 'active'
            ? `آیا از تعلیق فروشگاه «${confirmTarget.name}» مطمئن هستید؟ ثبت سفارش و پردازش پیامک برای این فروشگاه متوقف می‌شود.`
            : `آیا می‌خواهید فروشگاه «${confirmTarget?.name ?? ''}» دوباره فعال شود؟`
        }
        confirmLabel={confirmTarget?.status === 'active' ? 'بله، معلق شود' : 'بله، فعال شود'}
        loading={toggleStatusMutation.isPending}
        onConfirm={() => {
          if (confirmTarget) void toggleStatusMutation.mutateAsync(confirmTarget);
        }}
      />
    </AdminShell>
  );
}
