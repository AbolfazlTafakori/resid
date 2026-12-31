'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Palette, Save, Upload } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { MerchantShell } from '@/components/merchant-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, Select, Textarea } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { merchantBffFetch, merchantUploadForm } from '@/lib/api-client';

interface BrandProfile {
  merchant_id: string;
  logo_url: string | null;
  accent_color: string;
  bg_color: string | null;
  radius: 'sm' | 'md' | 'lg' | 'full';
  font_scale: number;
  logo_position: 'top' | 'center' | 'inline';
  instructions_text: string | null;
  success_text: string | null;
  show_powered_by: boolean;
}

function getCheckoutOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_CHECKOUT_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  if (typeof window === 'undefined') return 'http://localhost:3002';
  const { origin, protocol, hostname, port } = window.location;
  if (port === '3000') return `${protocol}//${hostname}:3002`;
  if (hostname.startsWith('panel.')) {
    return `${protocol}//pay.${hostname.slice(6)}${port ? `:${port}` : ''}`;
  }
  return origin;
}

export default function MerchantBrandPage() {
  const qc = useQueryClient();
  const [accentColor, setAccentColor] = React.useState('#0055FF');
  const [bgColor, setBgColor] = React.useState('');
  const [radius, setRadius] = React.useState<'sm' | 'md' | 'lg' | 'full'>('lg');
  const [fontScale, setFontScale] = React.useState('1');
  const [logoPosition, setLogoPosition] = React.useState<'top' | 'center' | 'inline'>('top');
  const [instructionsText, setInstructionsText] = React.useState('');
  const [successText, setSuccessText] = React.useState('');
  const [showPoweredBy, setShowPoweredBy] = React.useState(true);
  const [logoUrl, setLogoUrl] = React.useState<string | null>(null);
  const [previewState, setPreviewState] = React.useState<'pending' | 'paid'>('pending');

  const brandQuery = useQuery({
    queryKey: ['merchant-portal', 'brand'],
    queryFn: () => merchantBffFetch<BrandProfile>('brand'),
  });

  React.useEffect(() => {
    const b = brandQuery.data;
    if (!b) return;
    setAccentColor(b.accent_color || '#0055FF');
    setBgColor(b.bg_color ?? '');
    setRadius(b.radius);
    setFontScale(String(b.font_scale));
    setLogoPosition(b.logo_position);
    setInstructionsText(b.instructions_text ?? '');
    setSuccessText(b.success_text ?? '');
    setShowPoweredBy(b.show_powered_by);
    setLogoUrl(b.logo_url);
  }, [brandQuery.data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      merchantBffFetch<BrandProfile>('brand', {
        method: 'PATCH',
        body: JSON.stringify({
          accent_color: accentColor,
          bg_color: bgColor.trim() || null,
          radius,
          font_scale: Number(fontScale) || 1,
          logo_position: logoPosition,
          instructions_text: instructionsText.trim() || null,
          success_text: successText.trim() || null,
          show_powered_by: showPoweredBy,
        }),
      }),
    onSuccess: (res) => {
      toast.success('ظاهر صفحه پرداخت ذخیره شد');
      setLogoUrl(res.logo_url);
      void qc.invalidateQueries({ queryKey: ['merchant-portal', 'brand'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const uploadMutation = useMutation({
    mutationFn: (file: File) => {
      const fd = new FormData();
      fd.append('logo', file);
      return merchantUploadForm<BrandProfile>('brand/logo', fd);
    },
    onSuccess: (res) => {
      toast.success('لوگو با موفقیت بارگذاری شد');
      setLogoUrl(res.logo_url);
      void qc.invalidateQueries({ queryKey: ['merchant-portal', 'brand'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const previewUrl = React.useMemo(() => {
    const qs = new URLSearchParams({
      accent: accentColor,
      radius,
      font_scale: fontScale,
      logo_position: logoPosition,
      show_powered_by: String(showPoweredBy),
      state: previewState,
    });
    if (bgColor.trim()) qs.set('bg', bgColor.trim());
    if (logoUrl) qs.set('logo_url', logoUrl);
    if (instructionsText.trim()) qs.set('instructions_text', instructionsText.trim());
    if (successText.trim()) qs.set('success_text', successText.trim());
    return `${getCheckoutOrigin()}/p/preview?${qs.toString()}`;
  }, [
    accentColor,
    bgColor,
    radius,
    fontScale,
    logoPosition,
    showPoweredBy,
    previewState,
    logoUrl,
    instructionsText,
    successText,
  ]);

  return (
    <MerchantShell
      title="تم و هویت بصری صفحه پرداخت"
      subtitle="تنظیم لوگو، رنگ‌ها، گردی دکمه‌ها و پیش‌نمایش زنده صفحه پرداخت"
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Palette className="h-4 w-4" aria-hidden="true" />
              <span>تنظیمات برند و لوگو</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            {brandQuery.isLoading ? (
              <Skeleton className="h-64 w-full" />
            ) : (
              <>
                <div className="space-y-2 rounded-lg border bg-muted/30 p-3.5 text-xs">
                  <Label htmlFor="mb-logo">
                    لوگوی فروشگاه (PNG / SVG / WebP حداکثر 500 کیلوبایت)
                  </Label>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    {logoUrl && (
                      <img
                        src={logoUrl}
                        alt="لوگوی فروشگاه"
                        className="h-12 w-12 rounded-md border bg-white object-contain p-1"
                      />
                    )}
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border bg-background px-3 py-2 font-medium hover:bg-muted">
                      <Upload className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {uploadMutation.isPending ? 'در حال بارگذاری...' : 'انتخاب فایل لوگو'}
                      </span>
                      <input
                        id="mb-logo"
                        type="file"
                        accept="image/png,image/svg+xml,image/webp"
                        className="sr-only"
                        disabled={uploadMutation.isPending}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) uploadMutation.mutate(file);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                </div>

                <form
                  className="space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveMutation.mutate();
                  }}
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="mb-accent">رنگ اصلی (Accent)</Label>
                      <div className="flex gap-2">
                        <input
                          type="color"
                          aria-label="انتخاب رنگ اصلی"
                          value={accentColor}
                          onChange={(e) => setAccentColor(e.target.value)}
                          className="h-9 w-11 cursor-pointer rounded border"
                        />
                        <Input
                          id="mb-accent"
                          dir="ltr"
                          value={accentColor}
                          onChange={(e) => setAccentColor(e.target.value)}
                          className="font-mono text-xs"
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="mb-bg">رنگ پس‌زمینه (اختیاری #hex)</Label>
                      <Input
                        id="mb-bg"
                        dir="ltr"
                        placeholder="#f8fafc"
                        value={bgColor}
                        onChange={(e) => setBgColor(e.target.value)}
                        className="font-mono text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="mb-rad">گردی لبه‌ها (Radius)</Label>
                      <Select
                        id="mb-rad"
                        className="text-xs"
                        value={radius}
                        onChange={(e) => setRadius(e.target.value as BrandProfile['radius'])}
                      >
                        <option value="sm">کمی گرد (sm)</option>
                        <option value="md">متوسط (md)</option>
                        <option value="lg">گرد استاندارد (lg)</option>
                        <option value="full">کاملاً گرد (full)</option>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="mb-pos">موقعیت لوگو</Label>
                      <Select
                        id="mb-pos"
                        className="text-xs"
                        value={logoPosition}
                        onChange={(e) =>
                          setLogoPosition(e.target.value as BrandProfile['logo_position'])
                        }
                      >
                        <option value="top">بالا</option>
                        <option value="center">وسط</option>
                        <option value="inline">هم‌راستا با عنوان</option>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="mb-fs">مقیاس قلم ({fontScale})</Label>
                      <Select
                        id="mb-fs"
                        className="text-xs"
                        value={fontScale}
                        onChange={(e) => setFontScale(e.target.value)}
                      >
                        <option value="0.9">0.9 (فشرده)</option>
                        <option value="1">1.0 (استاندارد)</option>
                        <option value="1.1">1.1 (درشت)</option>
                        <option value="1.2">1.2 (خیلی درشت)</option>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="mb-inst">متن راهنمای پیش از واریز (اختیاری)</Label>
                    <Textarea
                      id="mb-inst"
                      rows={2}
                      placeholder="لطفاً دقیقاً مبلغ نمایش‌داده‌شده را کارت‌به‌کارت کنید."
                      value={instructionsText}
                      onChange={(e) => setInstructionsText(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="mb-succ">متن تایید پس از پرداخت موفق (اختیاری)</Label>
                    <Textarea
                      id="mb-succ"
                      rows={2}
                      placeholder="سفارش شما با موفقیت ثبت شد."
                      value={successText}
                      onChange={(e) => setSuccessText(e.target.value)}
                    />
                  </div>

                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={showPoweredBy}
                      onChange={(e) => setShowPoweredBy(e.target.checked)}
                    />
                    <span>نمایش نشان «قدرت‌گرفته از رسید» در پایین صفحه</span>
                  </label>

                  <div>
                    <Button type="submit" disabled={saveMutation.isPending}>
                      <Save className="h-4 w-4" aria-hidden="true" />
                      <span>ذخیره ظاهر صفحه پرداخت</span>
                    </Button>
                  </div>
                </form>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base">پیش‌نمایش زنده صفحه پرداخت</CardTitle>
            <div className="flex gap-1.5 text-xs">
              <Button
                type="button"
                size="sm"
                variant={previewState === 'pending' ? 'default' : 'outline'}
                onClick={() => setPreviewState('pending')}
              >
                حالت در انتظار
              </Button>
              <Button
                type="button"
                size="sm"
                variant={previewState === 'paid' ? 'default' : 'outline'}
                onClick={() => setPreviewState('paid')}
              >
                حالت موفق
              </Button>
            </div>
          </CardHeader>
          <CardContent className="flex justify-center">
            <div className="w-full max-w-[430px] overflow-hidden rounded-[2rem] border-[6px] border-slate-800/90 bg-background shadow-elevated dark:border-slate-700/80">
              <div className="flex items-center justify-center border-b border-border/60 bg-muted/40 py-2">
                <span
                  className="h-1.5 w-14 rounded-full bg-muted-foreground/30"
                  aria-hidden="true"
                />
              </div>
              <iframe
                title="پیش‌نمایش صفحه پرداخت"
                src={previewUrl}
                className="h-[660px] w-full bg-background"
              />
            </div>
          </CardContent>
        </Card>
      </div>
    </MerchantShell>
  );
}
