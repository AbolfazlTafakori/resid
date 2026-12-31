'use client';

import { useMutation } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  Webhook,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import * as React from 'react';
import { toast } from 'sonner';
import { useTheme } from '@/components/theme-provider';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { normalizeInputDigits } from '@/lib/format';

const HIGHLIGHTS = [
  {
    icon: CheckCircle2,
    title: 'تطبیق دقیق تراکنش‌ها و کد یکتا',
    desc: 'رهگیری خودکار سفارش‌ها و بررسی موارد نیازمند تایید اپراتور همراه با سوابق کامل ممیزی.',
  },
  {
    icon: Smartphone,
    title: 'پایش پیوسته دستگاه‌های رله اندروید',
    desc: 'رصد ضربان قلب، دسترسی اعلان، صف آفلاین پیامک و صدور کدهای جفت‌سازی یک‌بارمصرف.',
  },
  {
    icon: Webhook,
    title: 'کنترل تحویل وب‌هوک‌ها و امنیت کلیدها',
    desc: 'بررسی وضعیت ارسال‌های امضاشده، بازپخش رویدادها و کنترل دسترسی بر اساس نقش کاربری.',
  },
];

function LoginFormInner({
  portalMode = false,
}: {
  portalMode?: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { resolvedTheme, toggleTheme } = useTheme();
  const expiredReason = searchParams.get('reason') === 'expired';

  const [email, setEmail] = React.useState('');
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
          throw new Error('حساب شما دارای تایید دو مرحله‌ای است؛ کد 6 رقمی را وارد کنید.');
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
    <div className="relative min-h-screen overflow-hidden bg-background">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-grid-subtle opacity-45"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-44 start-1/2 h-[420px] w-[420px] -translate-x-1/2 rounded-full bg-primary/10 blur-3xl"
      />

      <Button
        type="button"
        variant="outline"
        size="icon"
        onClick={toggleTheme}
        aria-label={resolvedTheme === 'dark' ? 'تغییر به تم روشن' : 'تغییر به تم تیره'}
        className="fixed end-4 top-4 z-20 rounded-xl bg-card/90 backdrop-blur-md"
      >
        {resolvedTheme === 'dark' ? (
          <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
        ) : (
          <Moon className="h-4 w-4" aria-hidden="true" />
        )}
      </Button>

      <div className="relative z-10 mx-auto grid min-h-screen max-w-6xl items-center gap-10 px-4 py-12 lg:grid-cols-12 lg:px-8">
        {/* Operations Identity Column (Desktop) */}
        <section className="hidden lg:col-span-6 lg:block">
          <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#020D36] p-9 text-white shadow-elevated">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -left-16 -top-16 h-64 w-64 rounded-full bg-[#0055FF]/30 blur-3xl"
            />
            <div className="relative flex items-center gap-3.5">
              <div className="rounded-xl bg-white/95 px-3 py-1.5 shadow-sm">
                <img
                  src="/brand/tazhadpay-logo.png"
                  alt="لوگوی رسمی TazhadPAY"
                  className="h-10 w-auto object-contain"
                />
              </div>
              <div>
                <p className="text-xs font-semibold text-[#27C4FF]">
                  {portalMode ? 'پورتال اختصاصی پذیرندگان' : 'کنسول عملیات داخلی پلتفرم'}
                </p>
              </div>
            </div>

            <h2 className="relative mt-8 text-2xl font-extrabold leading-snug tracking-tight">
              مدیریت متمرکز زیرساخت پرداخت، پایش رله و رسیدگی تراکنش‌ها
            </h2>
            <p className="relative mt-3 text-xs leading-relaxed text-[#AAB7CA]">
              {portalMode
                ? 'فروش، کارت‌های تسویه، گوشی‌های رله اندروید و تنظیمات صفحه پرداخت خود را از یک پنل یکپارچه مدیریت کنید.'
                : 'نظارت دقیق بر سفارش‌ها، صف مغایرت‌ها، الگوهای بانکی، سلامت دستگاه‌ها، واریزهای رمزارزی و گزارش ممیزی در یک محیط یکپارچه.'}
            </p>

            <div className="relative mt-8 space-y-4">
              {HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/5 p-3.5 backdrop-blur-sm"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0055FF]/25 text-[#27C4FF]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-white">{item.title}</p>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#AAB7CA]">{item.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Login Card Column */}
        <section className="mx-auto w-full max-w-md lg:col-span-6">
          <Card variant="elevated" className="overflow-hidden rounded-2xl">
            <div className="h-1.5 w-full bg-gradient-to-l from-brand-sky via-primary to-brand-active" />
            <CardContent className="p-6 sm:p-8">
              <div className="mb-6 flex flex-col items-center text-center">
                <div className="mb-3 rounded-xl dark:bg-white/95 dark:px-3 dark:py-1">
                  <img
                    src="/brand/tazhadpay-logo.png"
                    alt="لوگوی رسمی TazhadPAY"
                    className="h-12 w-auto object-contain"
                  />
                </div>
                <span className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/8 px-3 py-0.5 text-[11px] font-semibold text-primary">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  <span>{portalMode ? 'پورتال پذیرندگان' : 'ورود کارکنان عملیات'}</span>
                </span>
                <h1 className="text-xl font-bold tracking-tight text-foreground">
                  {portalMode ? 'ورود به پنل پذیرندگان TazhadPAY' : 'ورود به کنسول عملیات TazhadPAY'}
                </h1>
                <p className="mt-1 text-xs text-muted-foreground">
                  {portalMode
                    ? 'مدیریت سفارش‌ها، کارت‌ها، دستگاه‌ها و ظاهر صفحه پرداخت'
                    : 'دسترسی اختصاصی بر اساس نقش کاربری و ممیزی رویدادها'}
                </p>
              </div>

              {expiredReason && (
                <div
                  role="status"
                  className="mb-4 flex items-center gap-2 rounded-xl border border-amber-300/80 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-200"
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
                    placeholder="operator@tazhadpay.local"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="font-mono text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="password">رمز عبور</Label>
                  <div className="relative" dir="ltr">
                    <Input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pe-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
                      className="absolute end-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {!needsTotp ? (
                  <button
                    type="button"
                    onClick={() => setNeedsTotp(true)}
                    className="inline-flex items-center gap-1.5 rounded-md text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>دارای کد تایید دو مرحله‌ای (TOTP) هستم</span>
                  </button>
                ) : (
                  <div className="space-y-2 rounded-xl border border-border/80 bg-muted/35 p-3.5">
                    <Label id="totp-label" className="block text-xs">
                      کد 6 رقمی تایید دو مرحله‌ای (TOTP)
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
                          className="h-11 bg-card text-center font-mono text-base font-bold"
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
                  <span>مرا به خاطر بسپار (30 روز)</span>
                </label>

                {loginMutation.error && (
                  <div
                    role="alert"
                    className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900/70 dark:bg-red-950/60 dark:text-red-300"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{loginMutation.error.message}</span>
                  </div>
                )}

                <Button type="submit" size="lg" className="w-full" disabled={loginMutation.isPending}>
                  {loginMutation.isPending ? 'در حال بررسی اعتبار...' : 'ورود به پنل'}
                </Button>
              </form>

              {!portalMode && (
                <div className="mt-5 border-t border-border/60 pt-4 text-center text-[11px] text-muted-foreground">
                  در اولین ورود و پیش از دسترسی به کنسول، تکمیل{' '}
                  <Link href="/first-setup" className="font-semibold text-primary hover:underline">
                    تنظیمات امنیتی اولیه
                  </Link>{' '}
                  انجام می‌شود.
                </div>
              )}
            </CardContent>
          </Card>
        </section>
      </div>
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
