'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { API_KEY_SCOPES } from '@resid/shared';
import { KeyRound, Plus, RotateCw } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { MerchantShell } from '@/components/merchant-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CopyButton } from '@/components/ui/copy-button';
import { EmptyState } from '@/components/ui/empty-state';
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
import { cn, formatJalaliDateTime } from '@/lib/format';

interface ApiKeyItem {
  id: string;
  key_id: string;
  scopes: string[];
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

export default function MerchantApiKeysPage() {
  const qc = useQueryClient();
  const [scopes, setScopes] = React.useState<string[]>(['payment_links:write', 'orders:read']);
  const [issuedKey, setIssuedKey] = React.useState<{ key_id: string; key_secret: string } | null>(
    null,
  );
  const [revokeTarget, setRevokeTarget] = React.useState<ApiKeyItem | null>(null);

  const keysQuery = useQuery({
    queryKey: ['merchant-portal', 'api-keys'],
    queryFn: () => merchantBffFetch<{ items: ApiKeyItem[] }>('api-keys'),
  });

  const issueMutation = useMutation({
    mutationFn: () =>
      merchantBffFetch<ApiKeyItem & { key_secret: string }>('api-keys', {
        method: 'POST',
        body: JSON.stringify({ scopes }),
      }),
    onSuccess: (res) => {
      toast.success('کلید API جدید صادر شد');
      setIssuedKey({ key_id: res.key_id, key_secret: res.key_secret });
      void qc.invalidateQueries({ queryKey: ['merchant-portal', 'api-keys'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const rotateMutation = useMutation({
    mutationFn: (id: string) =>
      merchantBffFetch<ApiKeyItem & { key_secret: string }>(`api-keys/${id}/rotate`, {
        method: 'POST',
      }),
    onSuccess: (res) => {
      toast.success('کلید جدید چرخش یافت');
      setIssuedKey({ key_id: res.key_id, key_secret: res.key_secret });
      void qc.invalidateQueries({ queryKey: ['merchant-portal', 'api-keys'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) => merchantBffFetch(`api-keys/${id}/revoke`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('کلید API باطل شد');
      setRevokeTarget(null);
      void qc.invalidateQueries({ queryKey: ['merchant-portal', 'api-keys'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const toggleScope = (scope: string) => {
    setScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope],
    );
  };

  const items = keysQuery.data?.items ?? [];

  return (
    <MerchantShell
      title="کلیدهای API و دسترسی‌ها"
      subtitle="صدور و مدیریت کلیدهای امضای HMAC برای ایجاد لینک پرداخت و اتصال ربات یا وب‌سایت"
    >
      {issuedKey && (
        <Card className="mb-6 border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/40">
          <CardContent className="space-y-2 py-4 text-xs">
            <div className="font-semibold">کلید API جدید (Secret فقط همین یک بار نمایش داده می‌شود):</div>
            <div className="flex flex-wrap items-center gap-4">
              <div>
                <span className="text-muted-foreground">Key ID: </span>
                <code dir="ltr" className="font-mono font-bold">{issuedKey.key_id}</code>
              </div>
              <div>
                <span className="text-muted-foreground">Key Secret: </span>
                <code dir="ltr" className="font-mono font-bold">{issuedKey.key_secret}</code>
              </div>
            </div>
            <div className="flex gap-2">
              <CopyButton
                value={`RESID_API_KEY=${issuedKey.key_id}\nRESID_API_SECRET=${issuedKey.key_secret}`}
                label="کپی هر دو در .env"
                toastMessage="متغیرهای محیطی کپی شدند"
                showText
              />
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>صدور کلید API جدید با سطح دسترسی دلخواه</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2 text-xs">
            {API_KEY_SCOPES.map((sc) => {
              const checked = scopes.includes(sc);
              return (
                <label
                  key={sc}
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 font-mono transition-all',
                    checked
                      ? 'border-primary/60 bg-primary/10 text-primary font-semibold'
                      : 'border-border/80 bg-muted/30 text-muted-foreground hover:bg-muted/60',
                  )}
                >
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 rounded accent-primary"
                    checked={checked}
                    onChange={() => toggleScope(sc)}
                  />
                  <span dir="ltr">{sc}</span>
                </label>
              );
            })}
          </div>
          <Button
            type="button"
            disabled={issueMutation.isPending || scopes.length === 0}
            onClick={() => issueMutation.mutate()}
          >
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            <span>صدور کلید API</span>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-5">
          {keysQuery.isLoading ? (
            <TableSkeleton rows={3} cols={5} />
          ) : items.length === 0 ? (
            <EmptyState
              icon={KeyRound}
              title="کلیدی یافت نشد"
              description="برای اتصال وب‌سایت یا ربات تلگرام یک کلید API صادر کنید."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Key ID</TableHead>
                  <TableHead>دسترسی‌ها (Scopes)</TableHead>
                  <TableHead>وضعیت</TableHead>
                  <TableHead>تاریخ ایجاد</TableHead>
                  <TableHead>عملیات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((k) => (
                  <TableRow key={k.id}>
                    <TableCell dir="ltr" className="font-mono text-xs font-semibold">
                      {k.key_id}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1" dir="ltr">
                        {k.scopes.map((s) => (
                          <Badge key={s} variant="outline" className="font-mono text-[10px]">
                            {s}
                          </Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={k.revoked_at ? 'destructive' : 'success'}>
                        {k.revoked_at ? 'باطل‌شده' : 'فعال'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground tabular-nums">
                      {formatJalaliDateTime(k.created_at)}
                    </TableCell>
                    <TableCell>
                      {!k.revoked_at && (
                        <div className="flex gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={rotateMutation.isPending}
                            onClick={() => rotateMutation.mutate(k.id)}
                          >
                            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>چرخش کلید</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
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
        open={revokeTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null);
        }}
        title="ابطال کلید API"
        description={`کلید ${revokeTarget?.key_id ?? ''} بلافاصله غیرفعال خواهد شد.`}
        confirmLabel="بله، باطل شود"
        loading={revokeMutation.isPending}
        onConfirm={() => {
          if (revokeTarget) return void revokeMutation.mutateAsync(revokeTarget.id);
        }}
      />
    </MerchantShell>
  );
}
