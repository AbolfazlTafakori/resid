'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowUpLeft, KeyRound, ShieldCheck, Store, UserRound } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { MerchantShell, useMerchantProfile } from '@/components/merchant-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input, Label } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { formatAdminErrorFa } from '@/lib/admin-auth';
import { BffApiError, bffFetch } from '@/lib/api-client';

const roles: Record<string, string> = { owner: 'مالک فروشگاه', admin: 'مدیر', support: 'پشتیبان' };

function SecuritySettings() {
  const [confirm, setConfirm] = useState(false);
  const cache = useQueryClient();
  const password = useMutation({
    gcTime: 0,
    mutationFn: async (form: HTMLFormElement) => {
      const fields = new FormData(form);
      const current = fields.get('current_password');
      const next = fields.get('new_password');
      if (current === next) throw new Error('رمز جدید باید با رمز فعلی متفاوت باشد.');
      if (next !== fields.get('repeat')) throw new Error('تکرار رمز عبور با رمز جدید یکسان نیست.');
      await bffFetch('auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ current_password: current, new_password: next }),
      });
      form.reset();
    },
    onSuccess: () => {
      toast.success('رمز عبور تغییر کرد.');
      void cache.invalidateQueries({ queryKey: ['auth', 'me'] });
    },
  });
  const logout = useMutation({
    mutationFn: () => bffFetch('auth/logout-all', { method: 'POST' }),
    onSuccess: async () => {
      await fetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
      cache.clear();
      window.location.replace('/panel/login');
    },
    onError: (error) => toast.error(formatAdminErrorFa(error)),
  });
  const busy = password.isPending || logout.isPending;
  return (
    <div className="min-w-0 space-y-5">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="size-5 text-primary" />
            تغییر رمز عبور
          </CardTitle>
          <CardDescription>برای رمز جدید از ۱۰ تا ۱۲۸ نویسه استفاده کنید.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            method="post"
            className="space-y-5"
            onChange={() => {
              if (password.isError) password.reset();
            }}
            onSubmit={(event) => {
              event.preventDefault();
              if (!busy) password.mutate(event.currentTarget);
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="current-password">رمز عبور فعلی</Label>
              <Input
                dir="ltr"
                type="password"
                id="current-password"
                name="current_password"
                autoComplete="current-password"
                required
                minLength={8}
                maxLength={128}
                readOnly={busy}
              />
            </div>
            <div className="grid gap-5 md:grid-cols-2">
              {['new_password', 'repeat'].map((name) => (
                <div key={name} className="min-w-0 space-y-2">
                  <Label htmlFor={name}>
                    {name === 'repeat' ? 'تکرار رمز جدید' : 'رمز عبور جدید'}
                  </Label>
                  <Input
                    dir="ltr"
                    type="password"
                    id={name}
                    name={name}
                    autoComplete="new-password"
                    required
                    minLength={10}
                    maxLength={128}
                    readOnly={busy}
                  />
                </div>
              ))}
            </div>
            {password.error && (
              <p role="alert" className="text-sm text-destructive">
                {password.error instanceof BffApiError &&
                password.error.detail === 'Current password is incorrect'
                  ? 'رمز عبور فعلی درست نیست.'
                  : formatAdminErrorFa(password.error)}
              </p>
            )}
            <Button className="w-full sm:w-auto" disabled={busy} type="submit">
              {password.isPending ? 'در حال ذخیره…' : 'ذخیره رمز جدید'}
            </Button>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>نشست‌های حساب</CardTitle>
          <CardDescription>
            اگر دستگاهی را گم کرده‌اید یا به ورود دیگری مشکوک هستید، از همهٔ مرورگرها خارج شوید.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            type="button"
            variant="outline"
            className="text-destructive"
            disabled={busy}
            onClick={() => setConfirm(true)}
          >
            خروج از همهٔ نشست‌ها
          </Button>
        </CardContent>
      </Card>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="خروج از همهٔ نشست‌ها؟"
        description="نشست فعلی هم بسته می‌شود و برای بازگشت باید دوباره وارد شوید."
        confirmLabel="خروج از همه"
        loading={logout.isPending}
        onConfirm={() => logout.mutate()}
      />
    </div>
  );
}

export default function MerchantAccount() {
  const profile = useMerchantProfile();
  const data = profile.data;
  return (
    <MerchantShell title="حساب کاربری" subtitle="اطلاعات ورود، امنیت حساب و دسترسی به فروشگاه‌ها">
      {profile.isError ? (
        <p role="alert">
          دریافت اطلاعات حساب ممکن نشد.{' '}
          <Button variant="outline" onClick={() => void profile.refetch()}>
            تلاش دوباره
          </Button>
        </p>
      ) : !data || data.requires_security_setup ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(300px,2fr)_minmax(0,3fr)]">
          <Card className="min-w-0 overflow-hidden">
            <CardHeader className="bg-gradient-to-l from-primary/10 to-card">
              <div className="mb-2 flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
                <UserRound />
              </div>
              <CardTitle>حساب پذیرنده</CardTitle>
              <p
                dir="ltr"
                className="text-right text-sm text-muted-foreground [overflow-wrap:anywhere]"
              >
                {data.user.email}
              </p>
            </CardHeader>
            <CardContent className="space-y-5 pt-5">
              <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                <span className="flex items-center gap-2">
                  <ShieldCheck className="size-4 text-primary" />
                  تأیید دومرحله‌ای
                </span>
                <Badge variant={data.user.totp_enabled ? 'success' : 'warning'}>
                  {data.user.totp_enabled ? 'فعال' : 'غیرفعال'}
                </Badge>
              </div>
              <div className="space-y-3 border-t pt-5">
                <h2 className="font-semibold">دسترسی به فروشگاه‌ها</h2>
                {data.memberships.map((member) => (
                  <div
                    key={member.merchantId}
                    className="flex flex-wrap items-center justify-between gap-2 text-sm"
                  >
                    <span className="flex min-w-0 items-center gap-2 [overflow-wrap:anywhere]">
                      <Store className="size-4 shrink-0 text-muted-foreground" />
                      {member.merchantName}
                    </span>
                    <Badge variant="outline">{roles[member.role] ?? member.role}</Badge>
                  </div>
                ))}
                {!data.memberships.length && (
                  <p className="text-sm text-muted-foreground">فروشگاهی به این حساب متصل نیست.</p>
                )}
              </div>
              <Button asChild variant="outline" className="w-full">
                <Link href="/panel/settings">
                  تنظیمات فروشگاه <ArrowUpLeft className="size-4" />
                </Link>
              </Button>
            </CardContent>
          </Card>
          <SecuritySettings />
        </div>
      )}
    </MerchantShell>
  );
}
