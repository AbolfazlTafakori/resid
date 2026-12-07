'use client';

import { useMutation } from '@tanstack/react-query';
import { Activity, AlertCircle, Eye, EyeOff, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import * as React from 'react';
import { toast } from 'sonner';
import { useTheme } from '@/components/theme-provider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { normalizeInputDigits } from '@/lib/format';

function LoginFormInner({
  portalMode = false,
}: {
  portalMode?: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { resolvedTheme, toggleTheme } = useTheme();
  const expiredReason = searchParams.get('reason') === 'expired';

  const [email, setEmail] = React.useState(portalMode ? '' : 'admin@resid.local');
  const [password, setPassword] = React.useState('');
  const [rememberMe, setRememberMe] = React.useState(false);
  const [showPassword, setShowPassword] = React.useState(false);
  const [needsTotp, setNeedsTotp] = React.useState(false);
  const [otpDigits, setOtpDigits] = React.useState<string[]>(['', '', '', '', '', '']);
  const otpRefs = React.useRef<Array<HTMLInputElement | null>>([]);

  const totpCode = otpDigits.join('');

  const loginMutation = useMutation({
    mutationFn: async (explicitTotp?: string) => {
      const code = explicitTotp ?? totpCode;
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          password,
          remember_me: rememberMe,
          ...(code.length === 6 ? { totp_code: code } : {}),
        }),
      });
      if (!res.ok) {
        const problem = (await res.json().catch(() => ({}))) as { detail?: string; code?: string };
        const detail = problem.detail ?? 'ورود ناموفق بود';
        if (detail.includes('TOTP_REQUIRED') || problem.code === 'TOTP_REQUIRED') {
          setNeedsTotp(true);
          window.setTimeout(() => otpRefs.current[0]?.focus(), 50);
          throw new Error('حساب شما دارای تایید دو مرحله‌ای است؛ کد ۶ رقمی را وارد کنید.');
        }
        throw new Error(detail);
      }
      return (await res.json()) as {
        user: { role?: 'owner' | 'merchant' };
        memberships: unknown;
        requires_security_setup?: boolean;
      };
    },
    onSuccess: (data) => {
      if (data.requires_security_setup) {
        toast.info('تکمیل تنظیمات امنیتی اولیه الزامی است');
        router.replace('/first-setup');
        return;
      }
      toast.success('خوش آمدید');
      router.replace(data.user.role === 'merchant' ? '/panel' : '/dashboard');
    },
  });

  const handleSubmit = (e: React.SyntheticEvent) => {
    e.preventDefault();
    loginMutation.mutate(undefined);
  };

  const handleOtpChange = (idx: number, rawVal: string) => {
    const cleaned = normalizeInputDigits(rawVal).replace(/\D/g, '');
    if (cleaned.length > 1) {
      const pasted = cleaned.slice(0, 6).split('');
      const next = ['', '', '', '', '', ''];
      pasted.forEach((ch, i) => {
        next[i] = ch;
      });
      setOtpDigits(next);
      otpRefs.current[Math.min(5, pasted.length)]?.focus();
      if (pasted.length === 6 && password) {
        loginMutation.mutate(next.join(''));
      }
      return;
    }

    const next = [...otpDigits];
    next[idx] = cleaned;
    setOtpDigits(next);
    if (cleaned && idx < 5) {
      otpRefs.current[idx + 1]?.focus();
    }
    const joined = next.join('');
    if (joined.length === 6 && password) {
      loginMutation.mutate(joined);
    }
  };

  const handleOtpKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[idx] && idx > 0) {
      otpRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      otpRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowRight' && idx < 5) {
      otpRefs.current[idx + 1]?.focus();
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background p-4">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-primary/10 blur-3xl"
      />

      <Button
        type="button"
        variant="outline"
        size="icon"
        onClick={toggleTheme}
        aria-label={resolvedTheme === 'dark' ? 'تغییر به تم روشن' : 'تغییر به تم تیره'}
        className="absolute start-4 top-4 z-10"
      >
        {resolvedTheme === 'dark' ? (
          <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
        ) : (
          <Moon className="h-4 w-4" aria-hidden="true" />
        )}
      </Button>

      <Card className="relative z-10 w-full max-w-md shadow-xl">
        <CardHeader className="items-center pb-4 text-center">
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Activity className="h-6 w-6" aria-hidden="true" />
          </div>
          <CardTitle className="text-xl font-bold">
            {portalMode ? 'ورود به پنل پذیرندگان رسید' : 'ورود به پنل مدیریت رسید'}
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            {portalMode
              ? 'مدیریت سفارش‌ها، کارت‌ها، دستگاه‌ها و ظاهر صفحه پرداخت'
              : 'درگاه تایید خودکار تراکنش‌های کارت‌به‌کارت'}
          </p>
        </CardHeader>

        <CardContent>
          {expiredReason && (
            <div
              role="status"
              className="mb-4 flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>نشست شما منقضی شده است؛ لطفاً دوباره وارد شوید.</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">نشانی ایمیل</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                dir="ltr"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">رمز عبور</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  dir="ltr"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pe-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
                  className="absolute end-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {!needsTotp ? (
              <button
                type="button"
                onClick={() => setNeedsTotp(true)}
                className="flex items-center gap-1.5 rounded text-xs text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>دارای کد تایید دو مرحله‌ای (TOTP) هستم</span>
              </button>
            ) : (
              <div className="space-y-2">
                <Label id="totp-label" className="block">
                  کد ۶ رقمی تایید دو مرحله‌ای (TOTP)
                </Label>
                <div
                  dir="ltr"
                  role="group"
                  aria-labelledby="totp-label"
                  className="grid grid-cols-6 gap-2"
                >
                  {otpDigits.map((digit, idx) => (
                    <Input
                      key={idx}
                      ref={(el) => {
                        otpRefs.current[idx] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      aria-label={`رقم ${idx + 1} کد تایید`}
                      value={digit}
                      onChange={(e) => handleOtpChange(idx, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                      className="h-11 text-center font-mono text-base font-bold"
                    />
                  ))}
                </div>
              </div>
            )}

            <label className="flex cursor-pointer select-none items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded border-input accent-primary"
              />
              <span>مرا به خاطر بسپار (۳۰ روز)</span>
            </label>

            {loginMutation.error && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{loginMutation.error.message}</span>
              </div>
            )}

            <Button type="submit" className="w-full" disabled={loginMutation.isPending}>
              {loginMutation.isPending ? 'در حال بررسی اعتبار...' : 'ورود به پنل'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export function LoginScreen({ portalMode = false }: { portalMode?: boolean }) {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
          در حال بارگذاری...
        </div>
      }
    >
      <LoginFormInner portalMode={portalMode} />
    </React.Suspense>
  );
}
