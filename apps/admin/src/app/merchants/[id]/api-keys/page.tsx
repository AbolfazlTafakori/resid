'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Plus } from 'lucide-react';
import { useParams } from 'next/navigation';
import * as React from 'react';
import { toast } from 'sonner';
import { AdminShell } from '@/components/admin-shell';
import { MerchantTabs } from '@/components/merchant-tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CopyButton } from '@/components/ui/copy-button';
import { EmptyState } from '@/components/ui/empty-state';
import { TableSkeleton } from '@/components/ui/skeleton';
import { QueryErrorBanner, ReadOnlyRoleBanner } from '@/components/ui/query-state';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatAdminErrorFa, useAdminPermissions } from '@/lib/admin-auth';
import { bffFetch } from '@/lib/api-client';
import { formatJalaliDateTime } from '@/lib/format';

interface ApiKeyItem {
  id: string;
  key_id: string;
  scopes: string[];
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

export default function MerchantApiKeysPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const { canOperate, isSupportOnly } = useAdminPermissions(id);
  const [issuedKey, setIssuedKey] = React.useState<{ key_id: string; key_secret: string } | null>(
    null,
  );
  const [revokeTarget, setRevokeTarget] = React.useState<ApiKeyItem | null>(null);

  const keysQuery = useQuery({
    queryKey: ['merchant-api-keys', id],
    queryFn: () => bffFetch<{ items: ApiKeyItem[] }>(`merchants/${id}/api-keys`),
  });

  const issueMutation = useMutation({
    mutationFn: () =>
      bffFetch<ApiKeyItem & { key_secret: string }>(`merchants/${id}/api-keys`, {
        method: 'POST',
        body: JSON.stringify({ scopes: ['orders:read', 'orders:write'] }),
      }),
    onSuccess: (res) => {
      toast.success('کلید API جدید صادر شد');
      setIssuedKey({ key_id: res.key_id, key_secret: res.key_secret });
      void qc.invalidateQueries({ queryKey: ['merchant-api-keys', id] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const rotateMutation = useMutation({
    mutationFn: (keyId: string) =>
      bffFetch<ApiKeyItem & { key_secret: string }>(`merchants/${id}/api-keys/${keyId}/rotate`, {
        method: 'POST',
      }),
    onSuccess: (res) => {
      toast.success('کلید جدید چرخش یافت');
      setIssuedKey({ key_id: res.key_id, key_secret: res.key_secret });
      void qc.invalidateQueries({ queryKey: ['merchant-api-keys', id] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const revokeMutation = useMutation({
    mutationFn: (keyId: string) =>
      bffFetch(`merchants/${id}/api-keys/${keyId}/revoke`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('کلید API باطل شد');
      setRevokeTarget(null);
      void qc.invalidateQueries({ queryKey: ['merchant-api-keys', id] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const items = keysQuery.data?.items ?? [];

  return (
    <AdminShell
      title="کلیدهای API فروشنده"
      actions={
        canOperate ? (
          <Button size="sm" onClick={() => issueMutation.mutate()} disabled={issueMutation.isPending}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>صدور کلید جدید</span>
          </Button>
        ) : undefined
      }
    >
      <MerchantTabs merchantId={id} />
      {isSupportOnly && <ReadOnlyRoleBanner />}

      {issuedKey && (
        <Card className="mb-6 border-amber-300 bg-amber-50/80 dark:border-amber-800 dark:bg-amber-950/50">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
            <CardTitle className="text-amber-950 dark:text-amber-100">
              کلید جدید صادر شد (نمایش یک‌باره — پس از بستن قابل بازیابی نیست)
            </CardTitle>
            <Button type="button" size="sm" variant="outline" onClick={() => setIssuedKey(null)}>
              ذخیره کردم، بستن
            </Button>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span>X-Api-Id:</span>
              <code dir="ltr" className="rounded border bg-background px-2 py-0.5 font-mono text-xs">
                {issuedKey.key_id}
              </code>
              <CopyButton value={issuedKey.key_id} label="کپی شناسه" toastMessage="X-Api-Id کپی شد" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span>Secret:</span>
              <code dir="ltr" className="rounded border bg-background px-2 py-0.5 font-mono text-xs">
                {issuedKey.key_secret}
              </code>
              <CopyButton value={issuedKey.key_secret} label="کپی سکرت" toastMessage="کلید محرمانه کپی شد" />
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="pt-5">
          {keysQuery.isLoading ? (
            <TableSkeleton rows={4} cols={6} />
          ) : keysQuery.isError ? (
            <QueryErrorBanner error={keysQuery.error} onRetry={() => void keysQuery.refetch()} />
          ) : items.length === 0 ? (
            <EmptyState icon={KeyRound} title="کلیدی صادر نشده است" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>شناسه کلید</TableHead>
                  <TableHead>دسترسی‌ها</TableHead>
                  <TableHead>وضعیت</TableHead>
                  <TableHead>آخرین استفاده</TableHead>
                  <TableHead>تاریخ صدور</TableHead>
                  <TableHead>عملیات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((k) => (
                  <TableRow key={k.id}>
                    <TableCell dir="ltr" className="text-end font-mono text-xs">
                      {k.key_id}
                    </TableCell>
                    <TableCell dir="ltr" className="text-end font-mono text-xs">
                      {k.scopes.join(', ')}
                    </TableCell>
                    <TableCell>
                      <Badge variant={k.revoked_at ? 'destructive' : 'success'}>
                        {k.revoked_at ? 'باطل‌شده' : 'فعال'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs tabular-nums">
                      {formatJalaliDateTime(k.last_used_at)}
                    </TableCell>
                    <TableCell className="text-xs tabular-nums">
                      {formatJalaliDateTime(k.created_at)}
                    </TableCell>
                    <TableCell>
                      {!k.revoked_at && canOperate && (
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => rotateMutation.mutate(k.id)}
                          >
                            چرخش کلید
                          </Button>
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            onClick={() => setRevokeTarget(k)}
                          >
                            ابطال
                          </Button>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null);
        }}
        title="ابطال کلید API"
        description={`آیا از ابطال کلید «${revokeTarget?.key_id ?? ''}» مطمئن هستید؟ تمامی درخواست‌های فروشگاه با این کلید فوراً رد می‌شوند.`}
        confirmLabel="بله، ابطال شود"
        loading={revokeMutation.isPending}
        onConfirm={() => {
          if (revokeTarget) void revokeMutation.mutateAsync(revokeTarget.id);
        }}
      />
    </AdminShell>
  );
}
