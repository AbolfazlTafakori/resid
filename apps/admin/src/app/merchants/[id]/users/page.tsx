'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, ShieldAlert, UserPlus, Users } from 'lucide-react';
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

interface MerchantUserItem {
  user_id: string;
  email: string;
  user_role: 'owner' | 'merchant';
  status: 'active' | 'disabled';
  totp_enabled: boolean;
  must_change_password: boolean;
  totp_required: boolean;
  role: 'owner' | 'admin' | 'support';
  created_at: string;
}

interface OneTimeCredential {
  email: string;
  temporary_password: string;
  kind: 'invite' | 'reset';
}

const MEMBERSHIP_ROLE_LABELS: Record<string, string> = {
  owner: 'مالک فروشگاه',
  admin: 'مدیر فروشگاه',
  support: 'پشتیبان',
};

export default function MerchantUsersPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [email, setEmail] = React.useState('');
  const [role, setRole] = React.useState<'owner' | 'admin' | 'support'>('owner');
  const [issued, setIssued] = React.useState<OneTimeCredential | null>(null);
  const [resetTarget, setResetTarget] = React.useState<MerchantUserItem | null>(null);

  const usersQuery = useQuery({
    queryKey: ['merchant-users', id],
    queryFn: () => bffFetch<{ items: MerchantUserItem[] }>(`merchants/${id}/users`),
  });

  const inviteMutation = useMutation({
    mutationFn: () =>
      bffFetch<{ email: string; temporary_password: string }>(
        `merchants/${id}/users/merchant-account`,
        {
          method: 'POST',
          body: JSON.stringify({ email: email.trim().toLowerCase(), role }),
        },
      ),
    onSuccess: (res) => {
      setIssued({ email: res.email, temporary_password: res.temporary_password, kind: 'invite' });
      setEmail('');
      toast.success('حساب پذیرنده ساخته شد');
      void qc.invalidateQueries({ queryKey: ['merchant-users', id] });
    },
    onError: (err) => toast.error(err.message),
  });

  const resetMutation = useMutation({
    mutationFn: (userId: string) =>
      bffFetch<{ email: string; temporary_password: string }>(
        `merchants/${id}/users/${userId}/reset-password`,
        { method: 'POST' },
      ),
    onSuccess: (res) => {
      setIssued({ email: res.email, temporary_password: res.temporary_password, kind: 'reset' });
      setResetTarget(null);
      toast.success('رمز موقت جدید صادر شد');
      void qc.invalidateQueries({ queryKey: ['merchant-users', id] });
    },
    onError: (err) => toast.error(err.message),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: (u: MerchantUserItem) => {
      const action = u.status === 'active' ? 'disable' : 'enable';
      return bffFetch(`merchants/${id}/users/${u.user_id}/${action}`, { method: 'POST' });
    },
    onSuccess: () => {
      toast.success('وضعیت حساب کاربری به‌روزرسانی شد');
      void qc.invalidateQueries({ queryKey: ['merchant-users', id] });
    },
    onError: (err) => toast.error(err.message),
  });

  const items = usersQuery.data?.items ?? [];
  const loginOrigin =
    typeof window !== 'undefined' ? `${window.location.origin}/panel/login` : '/panel/login';

  return (
    <AdminShell title="کاربران پنل پذیرنده">
      <MerchantTabs merchantId={id} />

      <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p className="leading-relaxed">
          این سامانه ایمیل ارسال نمی‌کند؛ هنگام دعوت یا بازنشانی رمز، رمز عبور موقت فقط یک بار در همین صفحه نمایش داده می‌شود. آن را به همراه نشانی ورود (<span dir="ltr" className="font-mono">/panel/login</span>) برای پذیرنده ارسال کنید. در اولین ورود تغییر رمز و راه‌اندازی TOTP اجباری است.
        </p>
      </div>

      {issued && (
        <Card className="mb-6 border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/40">
          <CardContent className="space-y-2.5 pt-5 text-xs text-emerald-950 dark:text-emerald-100">
            <div className="font-semibold">
              {issued.kind === 'invite'
                ? 'اطلاعات ورود پذیرنده (نمایش یک‌باره)'
                : 'رمز موقت جدید (نمایش یک‌باره)'}
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <div>
                <span className="text-muted-foreground">ایمیل: </span>
                <span dir="ltr" className="font-mono font-semibold">{issued.email}</span>
              </div>
              <div>
                <span className="text-muted-foreground">رمز موقت: </span>
                <span dir="ltr" className="font-mono font-semibold">{issued.temporary_password}</span>
              </div>
              <div>
                <span className="text-muted-foreground">مسیر ورود: </span>
                <span dir="ltr" className="font-mono">{loginOrigin}</span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <CopyButton
                value={`آدرس ورود: ${loginOrigin}\nایمیل: ${issued.email}\nرمز موقت: ${issued.temporary_password}`}
                label="کپی پیام دعوت کامل"
                toastMessage="مشخصات ورود پذیرنده کپی شد"
                showText
              />
              <CopyButton
                value={issued.temporary_password}
                label="کپی رمز موقت"
                toastMessage="رمز موقت کپی شد"
                variant="outline"
                showText
              />
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>دعوت / ایجاد حساب کاربری پذیرنده</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              inviteMutation.mutate();
            }}
          >
            <div className="min-w-[240px] flex-1 space-y-1.5">
              <Label htmlFor="invite-email">ایمیل پذیرنده</Label>
              <Input
                id="invite-email"
                type="email"
                dir="ltr"
                required
                placeholder="merchant@shop.ir"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="font-mono text-xs"
              />
            </div>
            <div className="w-44 space-y-1.5">
              <Label htmlFor="invite-role">سطح دسترسی</Label>
              <select
                id="invite-role"
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                value={role}
                onChange={(e) => setRole(e.target.value as 'owner' | 'admin' | 'support')}
              >
                <option value="owner">مالک فروشگاه</option>
                <option value="admin">مدیر فروشگاه</option>
                <option value="support">پشتیبان</option>
              </select>
            </div>
            <Button type="submit" disabled={inviteMutation.isPending}>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>ساخت حساب و صدور رمز موقت</span>
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4" aria-hidden="true" />
            <span>حساب‌های متصل به این فروشنده</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {usersQuery.isLoading ? (
            <TableSkeleton rows={4} cols={6} />
          ) : items.length === 0 ? (
            <EmptyState
              icon={Users}
              title="حسابی برای این پذیرنده ثبت نشده است"
              description="از فرم بالا برای ساخت حساب پذیرنده و دریافت رمز موقت استفاده کنید."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ایمیل</TableHead>
                  <TableHead>نقش</TableHead>
                  <TableHead>وضعیت حساب</TableHead>
                  <TableHead>امنیت ورود (2FA)</TableHead>
                  <TableHead>تاریخ عضویت</TableHead>
                  <TableHead>عملیات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((u) => (
                  <TableRow key={u.user_id}>
                    <TableCell dir="ltr" className="font-mono text-xs">
                      {u.email}
                    </TableCell>
                    <TableCell className="text-xs">
                      {MEMBERSHIP_ROLE_LABELS[u.role] ?? u.role}
                      {u.user_role === 'owner' && (
                        <Badge variant="info" className="mr-1.5">
                          اپراتور کل
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={u.status === 'active' ? 'success' : 'destructive'}>
                        {u.status === 'active' ? 'فعال' : 'غیرفعال'}
                      </Badge>
                    </TableCell>
                    <TableCell className="space-x-1 space-x-reverse">
                      <Badge variant={u.totp_enabled ? 'success' : 'warning'}>
                        {u.totp_enabled ? 'TOTP فعال' : 'در انتظار راه‌اندازی TOTP'}
                      </Badge>
                      {u.must_change_password && <Badge variant="secondary">نیازمند تغییر رمز</Badge>}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground tabular-nums">
                      {formatJalaliDateTime(u.created_at)}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={resetMutation.isPending}
                          onClick={() => setResetTarget(u)}
                        >
                          <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>بازنشانی رمز / دعوت مجدد</span>
                        </Button>
                        {u.user_role !== 'owner' && (
                          <Button
                            type="button"
                            size="sm"
                            variant={u.status === 'active' ? 'destructive' : 'outline'}
                            disabled={toggleStatusMutation.isPending}
                            onClick={() => toggleStatusMutation.mutate(u)}
                          >
                            {u.status === 'active' ? 'غیرفعال‌سازی' : 'فعال‌سازی'}
                          </Button>
                        )}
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
        open={resetTarget !== null}
        onOpenChange={(open) => {
          if (!open) setResetTarget(null);
        }}
        title="بازنشانی رمز عبور پذیرنده"
        description={
          resetTarget
            ? `رمز موقت جدید برای «${resetTarget.email}» تولید می‌شود، نشست‌های فعال او ابطال شده و در ورود بعدی ملزم به تغییر رمز و فعال‌سازی TOTP خواهد بود.`
            : ''
        }
        confirmLabel="بله، رمز موقت جدید صادر شود"
        loading={resetMutation.isPending}
        onConfirm={() => {
          if (resetTarget) return void resetMutation.mutateAsync(resetTarget.user_id);
        }}
      />
    </AdminShell>
  );
}
