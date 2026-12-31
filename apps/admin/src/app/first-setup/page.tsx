'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  QrCode,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CopyButton } from '@/components/ui/copy-button';
import { Input, Label } from '@/components/ui/input';
import { formatAdminErrorFa } from '@/lib/admin-auth';
import { BffApiError, bffFetch } from '@/lib/api-client';
import { normalizeInputDigits, toPersianDigits } from '@/lib/format';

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
  const [showCurrentPw, setShowCurrentPw] = React.useState(false);
  const [showNewPw, setShowNewPw] = React.useState(false);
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
      setTotpData(null);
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
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const setupTotpMutation = useMutation({
    mutationFn: () =>
      bffFetch<TotpSetupResponse>('auth/totp/setup', {
        method: 'POST',
      }),
    onSuccess: (data) => {
      setTotpData(data);
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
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
      setTotpData(null);
      setTotpCode('');
      toast.success('احراز هویت دو مرحله‌ای فعال شد؛ خوش آمدید');
      void qc.invalidateQueries({ queryKey: ['auth', 'me'] });
      router.replace(meQuery.data?.user.role === 'merchant' ? '/panel' : '/dashboard');
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const handleLogout = async () => {
    setTotpData(null);
    await fetch('/api/auth/logout', { method: 'POST' });
    router.replace('/login');
  };

  const user = meQuery.data?.user;
  const mustChangePassword = user?.must_change_password ?? false;
  const needsTotp = Boolean(user && user.totp_required && !user.totp_enabled);
  const completedCount = (user && !mustChangePassword ? 1 : 0) + (user && !needsTotp ? 1 : 0);

  return (
    <div className="relative min-h-screen bg-background px-4 py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-grid-subtle opacity-40"
      />
      <div className="relative z-10 mx-auto max-w-2xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border/80 bg-card p-5 shadow-card sm:flex-nowrap">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <div className="shrink-0 rounded-xl dark:bg-white/95 dark:px-2.5 dark:py-1">
              <img
                src="/brand/tazhadpay-logo.png"
                alt="لوگوی رسمی TazhadPAY"
                className="h-10 w-auto object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                  تکمیل امنیت اولیه حساب
                </h1>
                {user && (
                  <Badge variant={completedCount === 2 ? 'success' : 'warning'} className="tabular-nums">
                    {toPersianDigits(completedCount)} از ۲ مرحله
                  </Badge>
                )}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                پیش از دسترسی به کنسول عملیات TazhadPAY، تکمیل تغییر رمز عبور و فعال‌سازی تایید دو مرحله‌ای (TOTP) الزامی است.
              </p>
            </div>
          </div>
          <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={handleLogout}>
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>خروج</span>
          </Button>
        </div>

        {/* Next Action Guidance */}
        {user && (
          <div className="flex items-center gap-2.5 rounded-xl border border-primary/20 bg-primary/8 px-4 py-3 text-xs text-foreground">
            <ShieldAlert className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>
              <strong>اقدام بعدی:</strong>{' '}
              {mustChangePassword
                ? 'ابتدا رمز عبور موقت را تغییر دهید و سپس تایید دو مرحله‌ای را فعال کنید.'
                : needsTotp
                  ? 'رمز عبور تکمیل شده است؛ اکنون کد QR زیر را در اپلیکیشن Authenticator ثبت و تایید کنید.'
                  : 'هر دو الزام امنیتی تکمیل شده است و به کنسول هدایت می‌شوید.'}
            </span>
          </div>
        )}

        {/* Step 1: Change Default Password */}
        <Card className={!mustChangePassword && user ? 'border-emerald-500/40' : ''}>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <KeyRound className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>مرحله ۱: تغییر رمز عبور پیش‌فرض</span>
              </CardTitle>
              <CardDescription>حداقل ۱۰ کاراکتر ترکیبی از حروف و اعداد انتخاب کنید.</CardDescription>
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
                  <div className="relative" dir="ltr">
                    <Input
                      id="fs-cur-pass"
                      type={showCurrentPw ? 'text' : 'password'}
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="pe-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPw((v) => !v)}
                      aria-label={showCurrentPw ? 'پنهان کردن رمز فعلی' : 'نمایش رمز فعلی'}
                      className="absolute end-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      {showCurrentPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="fs-new-pass">رمز عبور جدید (حداقل ۱۰ کاراکتر)</Label>
                    <div className="relative" dir="ltr">
                      <Input
                        id="fs-new-pass"
                        type={showNewPw ? 'text' : 'password'}
                        minLength={10}
                        required
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="pe-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPw((v) => !v)}
                        aria-label={showNewPw ? 'پنهان کردن رمز جدید' : 'نمایش رمز جدید'}
                        className="absolute end-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        {showNewPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="fs-confirm-pass">تکرار رمز عبور جدید</Label>
                    <Input
                      id="fs-confirm-pass"
                      type={showNewPw ? 'text' : 'password'}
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
              <span>رمز عبور شما با موفقیت به‌روزرسانی شده است.</span>
            </CardContent>
          )}
        </Card>

        {/* Step 2: Mandatory TOTP Enrollment */}
        <Card className={!needsTotp && user ? 'border-emerald-500/40' : ''}>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>مرحله ۲: راه‌اندازی تایید دو مرحله‌ای (TOTP)</span>
              </CardTitle>
              <CardDescription>
                با اپلیکیشن Google Authenticator، Aegis یا Bitwarden کد QR زیر را اسکن کنید. پس از تایید، کلید محرمانه دیگر نمایش داده نمی‌شود.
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
                      alt="کد QR تایید دو مرحله‌ای"
                      className="h-44 w-44 rounded-lg border bg-white p-2"
                    />
                    <div className="flex-1 space-y-2 text-xs">
                      <p className="font-semibold text-amber-800 dark:text-amber-300">
                        نمایش یک‌باره کلید TOTP:
                      </p>
                      <p className="text-muted-foreground">
                        اگر امکان اسکن ندارید، کلید زیر را به‌صورت دستی وارد و در جای امن ذخیره کنید:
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
                      <Label htmlFor="fs-totp-code">کد ۶ رقمی برنامه Authenticator</Label>
                      <Input
                        id="fs-totp-code"
                        dir="ltr"
                        inputMode="numeric"
                        maxLength={6}
                        placeholder="123456"
                        value={totpCode}
                        onChange={(e) => setTotpCode(e.target.value)}
                        className="text-center font-mono text-base tracking-[0.35em]"
                      />
                    </div>
                    <Button type="submit" disabled={verifyTotpMutation.isPending}>
                      {verifyTotpMutation.isPending ? 'در حال بررسی...' : 'تایید و ورود به کنسول'}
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
