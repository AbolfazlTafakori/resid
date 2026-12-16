'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, KeyRound, LogOut, QrCode, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CopyButton } from '@/components/ui/copy-button';
import { Input, Label } from '@/components/ui/input';
import { BffApiError, bffFetch } from '@/lib/api-client';
import { normalizeInputDigits } from '@/lib/format';

interface MeSetupResponse {
  user: {
    id: string;
    email: string;
    role?: 'owner' | 'merchant';
    totp_enabled: boolean;
    must_change_password: boolean;
    totp_required: boolean;
  };
  requires_security_setup: boolean;
}

interface TotpSetupResponse {
  secret: string;
  otpauth_url: string;
  qr_data_url: string;
}

export default function FirstSetupPage() {
  const router = useRouter();
  const qc = useQueryClient();

  const [currentPassword, setCurrentPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [totpData, setTotpData] = React.useState<TotpSetupResponse | null>(null);
  const [totpCode, setTotpCode] = React.useState('');

  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => bffFetch<MeSetupResponse>('auth/me'),
    retry: false,
  });

  React.useEffect(() => {
    if (meQuery.error instanceof BffApiError && meQuery.error.status === 401) {
      router.replace('/login?reason=expired');
    }
  }, [meQuery.error, router]);

  React.useEffect(() => {
    if (meQuery.data && !meQuery.data.requires_security_setup) {
      router.replace(meQuery.data.user.role === 'merchant' ? '/panel' : '/dashboard');
    }
  }, [meQuery.data, router]);

  const changePasswordMutation = useMutation({
    mutationFn: async () => {
      if (newPassword.length < 10) {
        throw new Error('رمز عبور جدید باید حداقل 10 کاراکتر باشد');
      }
      if (newPassword !== confirmPassword) {
        throw new Error('تکرار رمز عبور جدید با مقدار واردشده مطابقت ندارد');
      }
      return bffFetch<{ ok: boolean; must_change_password: boolean; totp_required: boolean }>(
        'auth/change-password',
        {
          method: 'POST',
          body: JSON.stringify({
            current_password: currentPassword,
            new_password: newPassword,
          }),
        },
      );
    },
    onSuccess: () => {
      toast.success('رمز عبور با موفقیت تغییر یافت');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      void qc.invalidateQueries({ queryKey: ['auth', 'me'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const setupTotpMutation = useMutation({
    mutationFn: () =>
      bffFetch<TotpSetupResponse>('auth/totp/setup', {
        method: 'POST',
      }),
    onSuccess: (data) => {
      setTotpData(data);
    },
    onError: (err) => toast.error(err.message),
  });

  const verifyTotpMutation = useMutation({
    mutationFn: () => {
      const cleaned = normalizeInputDigits(totpCode).replace(/\D/g, '');
      if (!/^\d{6}$/.test(cleaned)) {
        throw new Error('کد 6 رقمی تایید دو مرحله‌ای را به درستی وارد کنید');
      }
      return bffFetch<{ ok: boolean }>('auth/totp/verify', {
        method: 'POST',
        body: JSON.stringify({ code: cleaned }),
      });
    },
    onSuccess: () => {
      toast.success('احراز هویت دو مرحله‌ای فعال شد؛ خوش آمدید');
      void qc.invalidateQueries({ queryKey: ['auth', 'me'] });
      router.replace(meQuery.data?.user.role === 'merchant' ? '/panel' : '/dashboard');
    },
    onError: (err) => toast.error(err.message),
  });

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.replace('/login');
  };

  const user = meQuery.data?.user;
  const mustChangePassword = user?.must_change_password ?? false;
  const needsTotp = Boolean(user && user.totp_required && !user.totp_enabled);

  return (
    <div className="relative min-h-screen bg-background px-4 py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-grid-subtle opacity-40"
      />
      <div className="relative z-10 mx-auto max-w-2xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card p-5 shadow-card">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 ring-1 ring-amber-500/25 dark:text-amber-400">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-foreground">تکمیل امنیت اولیه حساب مدیریت</h1>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                پیش از دسترسی به پنل رسید، تغییر رمز عبور اولیه و فعال‌سازی تایید دو مرحله‌ای (TOTP) الزامی است.
              </p>
            </div>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={handleLogout}>
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>خروج</span>
          </Button>
        </div>

        {/* Step 1: Change Default Password */}
        <Card className={!mustChangePassword && user ? 'border-emerald-500/40' : ''}>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <KeyRound className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>مرحله 1: تغییر رمز عبور پیش‌فرض</span>
              </CardTitle>
              <CardDescription>حداقل 10 کاراکتر ترکیبی از حروف و اعداد انتخاب کنید.</CardDescription>
            </div>
            {user && (
              <Badge variant={mustChangePassword ? 'warning' : 'success'}>
                {mustChangePassword ? 'الزامی' : 'تکمیل‌شده'}
              </Badge>
            )}
          </CardHeader>

          {mustChangePassword ? (
            <CardContent>
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  changePasswordMutation.mutate();
                }}
              >
                <div className="space-y-1.5">
                  <Label htmlFor="fs-cur-pass">رمز عبور فعلی</Label>
                  <Input
                    id="fs-cur-pass"
                    type="password"
                    dir="ltr"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="fs-new-pass">رمز عبور جدید (حداقل 10 کاراکتر)</Label>
                    <Input
                      id="fs-new-pass"
                      type="password"
                      dir="ltr"
                      minLength={10}
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="fs-confirm-pass">تکرار رمز عبور جدید</Label>
                    <Input
                      id="fs-confirm-pass"
                      type="password"
                      dir="ltr"
                      minLength={10}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                  </div>
                </div>
                <Button type="submit" disabled={changePasswordMutation.isPending}>
                  {changePasswordMutation.isPending ? 'در حال ثبت...' : 'ذخیره رمز عبور جدید'}
                </Button>
              </form>
            </CardContent>
          ) : (
            <CardContent className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>رمز عبور شما با موفقیت به‌روز شده است.</span>
            </CardContent>
          )}
        </Card>

        {/* Step 2: Mandatory TOTP Enrollment */}
        <Card className={!needsTotp && user ? 'border-emerald-500/40' : ''}>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>مرحله 2: راه‌اندازی تایید دو مرحله‌ای (TOTP)</span>
              </CardTitle>
              <CardDescription>
                با اپلیکیشن Google Authenticator، Aegis یا Bitwarden کد QR زیر را اسکن کنید.
              </CardDescription>
            </div>
            {user && (
              <Badge variant={needsTotp ? 'warning' : 'success'}>
                {needsTotp ? 'الزامی' : 'فعال'}
              </Badge>
            )}
          </CardHeader>

          {needsTotp ? (
            <CardContent className="space-y-4">
              {!totpData ? (
                <Button
                  type="button"
                  onClick={() => setupTotpMutation.mutate()}
                  disabled={setupTotpMutation.isPending}
                >
                  <QrCode className="h-4 w-4" aria-hidden="true" />
                  <span>{setupTotpMutation.isPending ? 'در حال تولید QR...' : 'تولید کلید و کد QR امنیتی'}</span>
                </Button>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-col items-center gap-4 rounded-xl border bg-muted/30 p-4 sm:flex-row">
                    <img
                      src={totpData.qr_data_url}
                      alt="کد QR تایید دو مرحله‌ای رسید"
                      className="h-44 w-44 rounded-lg border bg-white p-2"
                    />
                    <div className="flex-1 space-y-2 text-xs">
                      <p className="font-medium text-foreground">
                        اگر امکان اسکن ندارید، کلید زیر را به‌صورت دستی وارد کنید:
                      </p>
                      <div className="flex items-center justify-between gap-2 rounded-md border bg-background px-3 py-2">
                        <code dir="ltr" className="break-all font-mono text-xs font-bold text-primary">
                          {totpData.secret}
                        </code>
                        <CopyButton
                          value={totpData.secret}
                          label="کپی کلید TOTP"
                          toastMessage="کلید TOTP کپی شد"
                        />
                      </div>
                    </div>
                  </div>

                  <form
                    className="flex flex-wrap items-end gap-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      verifyTotpMutation.mutate();
                    }}
                  >
                    <div className="min-w-48 flex-1 space-y-1.5">
                      <Label htmlFor="fs-totp-code">کد 6 رقمی برنامه Authenticator</Label>
                      <Input
                        id="fs-totp-code"
                        dir="ltr"
                        inputMode="numeric"
                        maxLength={6}
                        placeholder="123456"
                        value={totpCode}
                        onChange={(e) => setTotpCode(e.target.value)}
                        className="font-mono text-center text-base tracking-[0.35em]"
                      />
                    </div>
                    <Button type="submit" disabled={verifyTotpMutation.isPending}>
                      {verifyTotpMutation.isPending ? 'در حال بررسی...' : 'تایید و ورود به داشبورد'}
                    </Button>
                  </form>
                </div>
              )}
            </CardContent>
          ) : (
            <CardContent className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>احراز هویت دو مرحله‌ای (TOTP) برای این حساب فعال است.</span>
            </CardContent>
          )}
        </Card>
      </div>
    </div>
  );
}
