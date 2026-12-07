'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2, Users } from 'lucide-react';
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
import { bffFetch } from '@/lib/api-client';
import { formatJalaliDateTime } from '@/lib/format';

interface MerchantDetail {
  id: string;
  name: string;
  slug: string;
  status: string;
  webhook_url: string | null;
  created_at: string;
}

interface MerchantUserItem {
  user_id: string;
  email: string;
  status: string;
  totp_enabled: boolean;
  role: 'owner' | 'admin' | 'support';
  created_at: string;
}

export default function MerchantOverviewPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [role, setRole] = React.useState<'owner' | 'admin' | 'support'>('admin');
  const [removeTarget, setRemoveTarget] = React.useState<MerchantUserItem | null>(null);

  const merchantQuery = useQuery({
    queryKey: ['merchant', id],
    queryFn: () => bffFetch<MerchantDetail>(`merchants/${id}`),
  });

  const usersQuery = useQuery({
    queryKey: ['merchant-users', id],
    queryFn: () => bffFetch<{ items: MerchantUserItem[] }>(`merchants/${id}/users`),
  });

  const inviteMutation = useMutation({
    mutationFn: () =>
      bffFetch(`merchants/${id}/users`, {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password, role }),
      }),
    onSuccess: () => {
      toast.success('همکار جدید به فروشگاه اضافه شد');
      setEmail('');
      setPassword('');
      void qc.invalidateQueries({ queryKey: ['merchant-users', id] });
    },
    onError: (err) => toast.error(err.message),
  });

  const updateRoleMutation = useMutation({
    mutationFn: (p: { userId: string; role: 'owner' | 'admin' | 'support' }) =>
      bffFetch(`merchants/${id}/users/${p.userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ role: p.role }),
      }),
    onSuccess: () => {
      toast.success('نقش کاربر بروزرسانی شد');
      void qc.invalidateQueries({ queryKey: ['merchant-users', id] });
    },
    onError: (err) => toast.error(err.message),
  });

  const removeMutation = useMutation({
    mutationFn: (userId: string) =>
      bffFetch(`merchants/${id}/users/${userId}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('عضویت کاربر حذف شد');
      setRemoveTarget(null);
      void qc.invalidateQueries({ queryKey: ['merchant-users', id] });
    },
    onError: (err) => toast.error(err.message),
  });

  const users = usersQuery.data?.items ?? [];

  return (
    <AdminShell title={`فروشنده: ${merchantQuery.data?.name ?? '...'}`}>
      <MerchantTabs merchantId={id} />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>مشخصات فروشگاه</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">شناسه:</span>
              <div className="flex items-center gap-1 min-w-0">
                <span dir="ltr" className="truncate font-mono text-xs">
                  {merchantQuery.data?.id ?? '—'}
                </span>
                {merchantQuery.data?.id && (
                  <CopyButton value={merchantQuery.data.id} label="کپی شناسه" toastMessage="شناسه فروشنده کپی شد" size="icon" className="h-6 w-6" />
                )}
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Slug:</span>
              <span dir="ltr" className="font-mono text-xs">
                {merchantQuery.data?.slug ?? '—'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">وضعیت:</span>
              <Badge variant={merchantQuery.data?.status === 'active' ? 'success' : 'destructive'}>
                {merchantQuery.data?.status === 'active' ? 'فعال' : 'معلق'}
              </Badge>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">ایجاد:</span>
              <span className="tabular-nums">{formatJalaliDateTime(merchantQuery.data?.created_at)}</span>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>دعوت همکار جدید</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="grid gap-3 md:grid-cols-4"
              onSubmit={(e) => {
                e.preventDefault();
                inviteMutation.mutate();
              }}
            >
              <div className="space-y-1">
                <Label htmlFor="invite-email">ایمیل</Label>
                <Input
                  id="invite-email"
                  dir="ltr"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="invite-pass">رمز اولیه</Label>
                <Input
                  id="invite-pass"
                  dir="ltr"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="invite-role">نقش</Label>
                <select
                  id="invite-role"
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={role}
                  onChange={(e) => setRole(e.target.value as 'owner' | 'admin' | 'support')}
                >
                  <option value="owner">مالک (owner)</option>
                  <option value="admin">مدیر (admin)</option>
                  <option value="support">پشتیبانی (support)</option>
                </select>
              </div>
              <div className="flex items-end">
                <Button type="submit" className="w-full" disabled={inviteMutation.isPending}>
                  {inviteMutation.isPending ? 'در حال ثبت...' : 'افزودن کاربر'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>اعضای تیم فروشنده</CardTitle>
        </CardHeader>
        <CardContent>
          {usersQuery.isLoading ? (
            <TableSkeleton rows={3} cols={5} />
          ) : users.length === 0 ? (
            <EmptyState icon={Users} title="کاربری ثبت نشده است" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ایمیل</TableHead>
                  <TableHead>نقش</TableHead>
                  <TableHead>ورود دومرحله‌ای</TableHead>
                  <TableHead>تاریخ عضویت</TableHead>
                  <TableHead>عملیات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((u) => (
                  <TableRow key={u.user_id}>
                    <TableCell dir="ltr" className="text-end font-mono text-xs">
                      {u.email}
                    </TableCell>
                    <TableCell>
                      <select
                        aria-label={`نقش ${u.email}`}
                        className="h-8 rounded border border-input bg-background px-2 text-xs"
                        value={u.role}
                        onChange={(e) =>
                          updateRoleMutation.mutate({
                            userId: u.user_id,
                            role: e.target.value as 'owner' | 'admin' | 'support',
                          })
                        }
                      >
                        <option value="owner">owner</option>
                        <option value="admin">admin</option>
                        <option value="support">support</option>
                      </select>
                    </TableCell>
                    <TableCell>
                      <Badge variant={u.totp_enabled ? 'success' : 'secondary'}>
                        {u.totp_enabled ? 'فعال' : 'غیرفعال'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs tabular-nums">
                      {formatJalaliDateTime(u.created_at)}
                    </TableCell>
                    <TableCell>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => setRemoveTarget(u)}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>حذف</span>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(removeTarget)}
        onOpenChange={(open) => {
          if (!open) setRemoveTarget(null);
        }}
        title="حذف عضویت همکار"
        description={`آیا مطمئن هستید که دسترسی کاربر «${removeTarget?.email ?? ''}» از این فروشگاه حذف شود؟`}
        confirmLabel="بله، حذف شود"
        loading={removeMutation.isPending}
        onConfirm={() => {
          if (removeTarget) void removeMutation.mutateAsync(removeTarget.user_id);
        }}
      />
    </AdminShell>
  );
}
