'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Plus, Settings, ShieldAlert, Store, Trash2 } from 'lucide-react';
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
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Label, Select } from '@/components/ui/input';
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
import { formatAdminErrorFa, useAdminPermissions } from '@/lib/admin-auth';
import { bffFetch, buildBffCsvUrl } from '@/lib/api-client';
import { formatJalaliDateTime, formatRelativeTimeFa } from '@/lib/format';

interface MerchantItem {
  id: string;
  name: string;
  slug: string;
  status: 'active' | 'suspended';
  webhook_url: string | null;
  has_webhook_secret?: boolean;
  created_at: string;
  updated_at?: string;
}

export default function MerchantsPage() {
  const qc = useQueryClient();
  const { canOperate, isOwner, isSupportOnly } = useAdminPermissions();
  const [page, setPage] = React.useState(1);
  const [search, setSearch] = React.useState('');
  const [status, setStatus] = React.useState('');
  const [openCreate, setOpenCreate] = React.useState(false);
  const [name, setName] = React.useState('');
  const [slug, setSlug] = React.useState('');
  const [webhookUrl, setWebhookUrl] = React.useState('');
  const [createdSecret, setCreatedSecret] = React.useState<string | null>(null);
  const [secretAck, setSecretAck] = React.useState(false);
  const [confirmTarget, setConfirmTarget] = React.useState<MerchantItem | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<MerchantItem | null>(null);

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
      bffFetch<MerchantItem & { webhook_secret?: string }>('merchants', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          slug: slug.trim(),
          webhook_url: webhookUrl.trim() ? webhookUrl.trim() : null,
        }),
      }),
    onSuccess: (data) => {
      toast.success('فروشنده جدید با موفقیت ایجاد شد');
      setName('');
      setSlug('');
      setWebhookUrl('');
      setSecretAck(false);
      void qc.invalidateQueries({ queryKey: ['merchants'] });
      void qc.invalidateQueries({ queryKey: ['auth', 'me'] });
      if (data.webhook_secret) {
        setCreatedSecret(data.webhook_secret);
      } else {
        setOpenCreate(false);
      }
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: (m: MerchantItem) =>
      bffFetch(`merchants/${m.id}/${m.status === 'active' ? 'suspend' : 'activate'}`, {
        method: 'POST',
      }),
    onSuccess: (_, m) => {
      toast.success(
        m.status === 'active' ? `فروشنده «${m.name}» معلق شد` : `فروشنده «${m.name}» فعال شد`,
      );
      setConfirmTarget(null);
      void qc.invalidateQueries({ queryKey: ['merchants'] });
      void qc.invalidateQueries({ queryKey: ['merchant', m.id] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (merchantId: string) => bffFetch(`merchants/${merchantId}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('فروشگاه به‌صورت نرم حذف و غیرفعال شد');
      setDeleteTarget(null);
      void qc.invalidateQueries({ queryKey: ['merchants'] });
      void qc.invalidateQueries({ queryKey: ['auth', 'me'] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const closeCreateDialog = () => {
    if (createdSecret && !secretAck) return;
    setCreatedSecret(null);
    setSecretAck(false);
    setOpenCreate(false);
  };

  const items = query.data?.items ?? [];

  return (
    <AdminShell
      title="فروشندگان"
      subtitle="مدیریت حساب پذیرندگان، وضعیت فعالیت، نشانی وب‌هوک و پیکربندی اختصاصی هر فروشگاه"
      actions={
        canOperate ? (
          <Dialog
            open={openCreate}
            onOpenChange={(next) => {
              if (!next) closeCreateDialog();
              else setOpenCreate(true);
            }}
          >
            <DialogTrigger asChild>
              <Button size="sm">
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>افزودن فروشنده جدید</span>
              </Button>
            </DialogTrigger>
            <DialogContent
              onEscapeKeyDown={(e) => {
                if (createdSecret && !secretAck) e.preventDefault();
              }}
              onInteractOutside={(e) => {
                if (createdSecret && !secretAck) e.preventDefault();
              }}
            >
              <DialogHeader>
                <DialogTitle>
                  {createdSecret ? 'کلید امضای وب‌هوک (نمایش یک‌باره)' : 'ایجاد فروشنده جدید'}
                </DialogTitle>
                <DialogDescription>
                  {createdSecret
                    ? 'این کلید محرمانه دیگر قابل مشاهده نخواهد بود. پیش از بستن آن را در محل امن ذخیره کنید.'
                    : 'پس از ایجاد، کلید امضای وب‌هوک اختصاصی این فروشنده تنها یک‌بار نمایش داده می‌شود.'}
                </DialogDescription>
              </DialogHeader>
              {createdSecret ? (
                <div className="space-y-4">
                  <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      پس از بستن این پنجره، مقدار کلید از حافظه رابط کاربری پاک می‌شود و امکان نمایش
                      مجدد وجود ندارد.
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-xl border bg-muted p-3">
                    <bdi dir="ltr" className="min-w-0 flex-1 break-all font-mono text-xs font-bold">
                      {createdSecret}
                    </bdi>
                    <CopyButton
                      value={createdSecret}
                      label="کپی کلید وب‌هوک"
                      toastMessage="کلید وب‌هوک کپی شد"
                    />
                  </div>
                  <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border/80 bg-muted/30 p-3 text-xs">
                    <input
                      type="checkbox"
                      checked={secretAck}
                      onChange={(e) => setSecretAck(e.target.checked)}
                      className="h-4 w-4 rounded accent-primary"
                    />
                    <span>
                      کلید امضای وب‌هوک را ذخیره کرده‌ام و می‌دانم دوباره نمایش داده نمی‌شود.
                    </span>
                  </label>
                  <Button
                    type="button"
                    className="w-full"
                    disabled={!secretAck}
                    onClick={closeCreateDialog}
                  >
                    بستن و پاک‌کردن از صفحه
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
                    <Input
                      id="m-name"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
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
                      placeholder="https://shop.example.com/webhooks/tazhadpay"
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
        ) : undefined
      }
    >
      {isSupportOnly && <ReadOnlyRoleBanner />}

      <Card className="rounded-2xl">
        <CardContent className="pt-5">
          <div className="mb-4 flex flex-wrap gap-3">
            <Input
              aria-label="جستجو بر اساس نام یا شناسه"
              className="max-w-xs"
              placeholder="جستجو بر اساس نام یا slug..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
            <div className="w-44">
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
            <TableSkeleton rows={5} cols={7} />
          ) : query.isError ? (
            <QueryErrorBanner error={query.error} onRetry={() => void query.refetch()} />
          ) : items.length === 0 ? (
            <EmptyState
              icon={Store}
              title="اطلاعاتی برای این فیلتر پیدا نشد"
              description="فیلترهای فعال را تغییر دهید یا فروشنده جدیدی ایجاد کنید."
            />
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>نام فروشگاه</TableHead>
                      <TableHead>شناسه</TableHead>
                      <TableHead>وضعیت</TableHead>
                      <TableHead>وب‌هوک</TableHead>
                      <TableHead>تاریخ ایجاد</TableHead>
                      <TableHead>آخرین فعالیت</TableHead>
                      <TableHead>عملیات</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((m) => (
                      <TableRow key={m.id}>
                        <TableCell>
                          <Link
                            href={`/merchants/${m.id}`}
                            className="font-semibold text-primary hover:underline"
                          >
                            {m.name}
                          </Link>
                          <div className="text-[11px] text-muted-foreground">
                            <bdi dir="ltr" className="font-mono">
                              {m.slug}
                            </bdi>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <bdi dir="ltr" className="font-mono text-xs text-muted-foreground">
                              {m.id.slice(0, 8)}…
                            </bdi>
                            <CopyButton
                              value={m.id}
                              label="کپی شناسه"
                              toastMessage="شناسه فروشنده کپی شد"
                              size="icon"
                              className="h-6 w-6"
                            />
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge dot variant={m.status === 'active' ? 'success' : 'destructive'}>
                            {m.status === 'active' ? 'فعال' : 'معلق'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {m.webhook_url ? (
                            <div className="max-w-[200px] space-y-0.5">
                              <Badge variant="info" className="text-[10px]">
                                تنظیم‌شده
                              </Badge>
                              <p
                                dir="ltr"
                                className="truncate font-mono text-[11px] text-muted-foreground"
                              >
                                {m.webhook_url}
                              </p>
                            </div>
                          ) : (
                            <Badge variant="secondary" className="text-[10px]">
                              تنظیم‌نشده
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground tabular-nums">
                          {formatJalaliDateTime(m.created_at)}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground tabular-nums">
                          {formatRelativeTimeFa(m.updated_at ?? m.created_at)}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Button size="sm" variant="outline" asChild>
                              <Link href={`/merchants/${m.id}`}>
                                <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>مدیریت</span>
                              </Link>
                            </Button>
                            {canOperate && (
                              <Button
                                type="button"
                                size="sm"
                                variant={m.status === 'active' ? 'destructive' : 'secondary'}
                                onClick={() => setConfirmTarget(m)}
                              >
                                {m.status === 'active' ? 'تعلیق' : 'فعال‌سازی'}
                              </Button>
                            )}
                            {isOwner && (
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-9 w-9 text-destructive hover:bg-destructive/10"
                                aria-label={`حذف فروشگاه ${m.name}`}
                                title="حذف نرم فروشگاه"
                                onClick={() => setDeleteTarget(m)}
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile Stacked Cards */}
              <div className="grid gap-3 md:hidden">
                {items.map((m) => (
                  <div
                    key={m.id}
                    className="space-y-3 rounded-2xl border border-border/80 bg-card p-4 shadow-card"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <Link
                          href={`/merchants/${m.id}`}
                          className="text-sm font-bold text-primary hover:underline"
                        >
                          {m.name}
                        </Link>
                        <p dir="ltr" className="font-mono text-xs text-muted-foreground">
                          {m.slug}
                        </p>
                      </div>
                      <Badge dot variant={m.status === 'active' ? 'success' : 'destructive'}>
                        {m.status === 'active' ? 'فعال' : 'معلق'}
                      </Badge>
                    </div>
                    <div className="space-y-1 text-xs text-muted-foreground">
                      <div className="flex justify-between gap-2">
                        <span>وب‌هوک:</span>
                        <span>{m.webhook_url ? 'تنظیم‌شده' : 'تنظیم‌نشده'}</span>
                      </div>
                      <div className="flex justify-between gap-2 tabular-nums">
                        <span>آخرین فعالیت:</span>
                        <span>{formatRelativeTimeFa(m.updated_at ?? m.created_at)}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button size="sm" variant="outline" className="flex-1" asChild>
                        <Link href={`/merchants/${m.id}`}>
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>جزئیات و مدیریت</span>
                        </Link>
                      </Button>
                      {canOperate && (
                        <Button
                          type="button"
                          size="sm"
                          variant={m.status === 'active' ? 'destructive' : 'secondary'}
                          onClick={() => setConfirmTarget(m)}
                        >
                          {m.status === 'active' ? 'تعلیق' : 'فعال‌سازی'}
                        </Button>
                      )}
                      {isOwner && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="text-destructive hover:bg-destructive/10"
                          onClick={() => setDeleteTarget(m)}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>حذف نرم</span>
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </>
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

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        destructive
        title="حذف نرم فروشگاه"
        description={`فروشگاه «${deleteTarget?.name ?? ''}» از فهرست فعال خارج می‌شود و عملیات آن متوقف خواهد شد. داده‌های مالی برای ممیزی نگه‌داری می‌شوند. ادامه می‌دهید؟`}
        confirmLabel="بله، حذف نرم شود"
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) void deleteMutation.mutateAsync(deleteTarget.id);
        }}
      />
    </AdminShell>
  );
}
