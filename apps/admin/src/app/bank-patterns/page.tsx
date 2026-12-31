'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Edit3, Play, Plus, Regex, XCircle } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { AdminShell } from '@/components/admin-shell';
import { PaginationControls } from '@/components/pagination-controls';
import { TransactionKindsTable } from '@/components/transaction-kinds-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Label, Select, Textarea } from '@/components/ui/input';
import { QueryErrorBanner, ReadOnlyRoleBanner } from '@/components/ui/query-state';
import { TableSkeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatAdminErrorFa, ROLE_LABELS_FA, useAdminPermissions } from '@/lib/admin-auth';
import { bffFetch, buildBffCsvUrl } from '@/lib/api-client';
import {
  BANK_LABELS_FA,
  formatRial,
  formatToman,
  normalizeInputDigits,
  toPersianDigits,
} from '@/lib/format';

interface PatternItem {
  id: string;
  bank_code: string;
  priority: number;
  regex: string;
  fields: {
    amountGroup: number;
    unitGroup?: number;
    cardLast4Group?: number;
    refGroup?: number;
    amountUnit: 'rial' | 'toman';
    creditKeywords?: string[];
    debitKeywords?: string[];
  };
  active: boolean;
  version: number;
  verified_samples?: string[];
}

interface BankPackageItem {
  id: string;
  bank_code: string;
  package_name: string;
  app_name_fa: string;
  verified: boolean;
  active: boolean;
}

interface CorpusSample {
  title: string;
  expectMatch: boolean;
  text: string;
}

const SMS_CORPUS_BY_BANK: Record<string, CorpusSample[]> = {
  melli: [
    {
      title: 'واریز ریالی با نام بانک',
      expectMatch: true,
      text: 'بانک ملی ایران\nواریز به حساب ۰۳۱۰۵۵۸۹\nمبلغ: ۱۰,۰۴۷ ریال\nمانده: ۲۵,۴۰۰,۰۰۰ ریال\nکارت *۷۸۱۲',
    },
    {
      title: 'واریز ارقام فارسی و +',
      expectMatch: true,
      text: 'بانک ملی\nواریز +۱۵۰,۳۲۱ ریال به حساب شما\nکد پیگیری: ۹۸۲۳۷۴',
    },
    {
      title: 'برداشت (نباید تطبیق یابد)',
      expectMatch: false,
      text: 'بانک ملی ایران\nبرداشت از حساب\nمبلغ: ۵۰,۰۰۰ ریال\nخرید پایانه فروش',
    },
  ],
  mellat: [
    {
      title: 'حساب/واریز واقعی ملت (بدون نام بانک در متن)',
      expectMatch: true,
      text: 'حساب9854948015\nواریز2,006,430\nمانده79,114,492\n05/09/25-04:19',
    },
    {
      title: 'واریز با ممیز فارسی ٬',
      expectMatch: true,
      text: 'بانک ملت\nواریز مبلغ: ۱۰٬۱۴۷ ریال به کارت *۶۳۴۱\nپیگیری ۴۴۱۲۸۹',
    },
    {
      title: 'انتقال شتابی تومانی',
      expectMatch: true,
      text: 'به‌پرداخت بانک ملت\nانتقال به کارت شما\nمبلغ: ۲۵,۰۳۱ تومان\nکارت *۶۳۴۱',
    },
    {
      title: 'برداشت حساب ملت (منفی)',
      expectMatch: false,
      text: 'حساب2976553322\nبرداشت2,007,380\nمانده1,364,102\n05/09/25-04:04',
    },
  ],
  saderat: [
    {
      title: 'سپهر صادرات واریز',
      expectMatch: true,
      text: 'بانک صادرات ایران\nواریز به حساب سپهر\nمبلغ: ۴۲۰,۱۱۵ ریال\nکارت *۱۲۳۴',
    },
    {
      title: 'واریز پیامکی تومانی',
      expectMatch: true,
      text: 'صادرات: واریز مبلغ ۵۲,۰۰۷ تومان به کارت *۱۲۳۴\nموجودی: ۱,۲۰۰,۰۰۰ تومان',
    },
    {
      title: 'انتقال از حساب (منفی)',
      expectMatch: false,
      text: 'بانک صادرات ایران\nانتقال از حساب سپهر\nمبلغ: ۱۰۰,۰۰۰ ریال',
    },
  ],
  tejarat: [
    {
      title: 'واریز بانک تجارت',
      expectMatch: true,
      text: 'بانک تجارت\nواریز مبلغ: ۷۸,۴۱۲ ریال\nکارت *۹۰۱۲\nارجاع 77812',
    },
    {
      title: 'بستانکار شدن حساب',
      expectMatch: true,
      text: 'بانک تجارت\nحساب شما به مبلغ ۱۲,۵۹۰ تومان بستانکار شد\nکارت *۹۰۱۲',
    },
    {
      title: 'خرید کارتی (منفی)',
      expectMatch: false,
      text: 'بانک تجارت\nخرید از کارت *۹۰۱۲\nمبلغ: ۹۵,۰۰۰ ریال',
    },
  ],
  parsian: [
    {
      title: 'اعلان واریز پارسیان',
      expectMatch: true,
      text: 'بانک پارسیان\nواریز به کارت *۴۴۵۵\nمبلغ: ۳۳۰,۰۷۲ ریال',
    },
    {
      title: 'دریافت وجه کارت‌به‌کارت',
      expectMatch: true,
      text: 'پارسیان\nدریافت مبلغ: ۵۴,۱۰۸ تومان\nکارت *۴۴۵۵',
    },
    {
      title: 'برداشت کارمزدی (منفی)',
      expectMatch: false,
      text: 'بانک پارسیان\nبرداشت از کارت *۴۴۵۵\nمبلغ: ۱۲,۰۰۰ ریال',
    },
  ],
  saman: [
    {
      title: 'واریز شتابی سامان',
      expectMatch: true,
      text: 'بانک سامان\nواریز مبلغ: ۱,۲۵۰,۱۱۰ ریال به کارت *۷۷۸۸',
    },
    {
      title: 'انتقال ورودی سامان موبایل',
      expectMatch: true,
      text: 'سامان\nانتقال به کارت *۷۷۸۸\nمبلغ: ۸۵,۲۳۴ تومان\nمرجع: 55102',
    },
    {
      title: 'برداشت اینترنتی (منفی)',
      expectMatch: false,
      text: 'بانک سامان\nخرید اینترنتی\nمبلغ: ۳۲۰,۰۰۰ ریال',
    },
  ],
  blu: [
    {
      title: 'اعلان اپلیکیشن بلوبانک',
      expectMatch: true,
      text: 'بلو | واریز پول به حسابت\nمبلغ: ۱۸۵,۰۹۱ ریال\nکارت *۳۲۱۱',
    },
    {
      title: 'انتقال کارت به کارت تومانی بلو',
      expectMatch: true,
      text: 'بلوبانک\nواریز مبلغ ۲۵,۰۸۸ تومان\nکارت *۳۲۱۱',
    },
    {
      title: 'پرداخت قبض بلو (منفی)',
      expectMatch: false,
      text: 'بلو | برداشت از حساب\nمبلغ: ۴۴,۰۰۰ تومان',
    },
  ],
};

function evaluateClientPreview(params: {
  regex: string;
  amountGroup: number;
  unitGroup?: number;
  cardLast4Group?: number;
  refGroup?: number;
  amountUnit: 'rial' | 'toman';
  sampleText: string;
}) {
  try {
    const re = new RegExp(params.regex, 'u');
    const debitHit = ['برداشت', 'انتقال از', 'خرید'].find((kw) => params.sampleText.includes(kw));
    const match = re.exec(params.sampleText);
    if (!match) {
      return { error: null, matched: false, debitBlocked: Boolean(debitHit), segments: null, parsedAmountRial: null, cardLast4: null, reference: null };
    }
    const rawAmount = match[params.amountGroup] ?? '';
    const digits = normalizeInputDigits(rawAmount).replace(/\D/g, '');
    const numeric = Number(digits);
    const rawUnit = params.unitGroup ? match[params.unitGroup] : undefined;
    const isToman = rawUnit ? rawUnit.includes('توم') : params.amountUnit === 'toman';
    const amountRial = Number.isFinite(numeric) && numeric > 0 ? (isToman ? numeric * 10 : numeric) : null;

    const fullStart = match.index;
    const fullEnd = fullStart + match[0].length;
    return {
      error: null,
      matched: !debitHit && Boolean(amountRial),
      debitBlocked: Boolean(debitHit),
      before: params.sampleText.slice(0, fullStart),
      hit: match[0],
      after: params.sampleText.slice(fullEnd),
      rawAmount,
      rawUnit: rawUnit ?? null,
      parsedAmountRial: amountRial,
      cardLast4: params.cardLast4Group ? (match[params.cardLast4Group] ?? null) : null,
      reference: params.refGroup ? (match[params.refGroup] ?? null) : null,
    };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : 'Regex نامعتبر',
      matched: false,
      debitBlocked: false,
      segments: null,
      parsedAmountRial: null,
      cardLast4: null,
      reference: null,
    };
  }
}

export default function BankPatternsPage() {
  const qc = useQueryClient();
  const [page, setPage] = React.useState(1);
  const { canOperate, role, meQuery } = useAdminPermissions();
  const [filterBank, setFilterBank] = React.useState('');
  const [deletePkgTarget, setDeletePkgTarget] = React.useState<BankPackageItem | null>(null);

  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editingVersion, setEditingVersion] = React.useState<number | null>(null);
  const [bankCode, setBankCode] = React.useState('melli');
  const [priority, setPriority] = React.useState('10');
  const [regex, setRegex] = React.useState(
    '(?:بانک\\s*ملی|واریز)[\\s\\S]*?مبلغ\\s*[:\\s\\+]*([\\d۰-۹,٬]+)\\s*(ریال|تومان|تومن)?',
  );
  const [amountGroup, setAmountGroup] = React.useState('1');
  const [unitGroup, setUnitGroup] = React.useState('2');
  const [cardLast4Group, setCardLast4Group] = React.useState('');
  const [refGroup, setRefGroup] = React.useState('');
  const [amountUnit, setAmountUnit] = React.useState<'rial' | 'toman'>('rial');

  const [sampleText, setSampleText] = React.useState(
    SMS_CORPUS_BY_BANK.melli?.[0]?.text ?? 'بانک ملی ایران\nواریز به حساب\nمبلغ: ۱۰,۰۴۵ ریال',
  );
  const [serverTestOutput, setServerTestOutput] = React.useState<string | null>(null);

  const patternsQuery = useQuery({
    queryKey: ['bank-patterns', page, filterBank],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), limit: '25' });
      if (filterBank) qs.set('bank_code', filterBank);
      return bffFetch<{ items: PatternItem[]; total: number }>(`bank-patterns?${qs.toString()}`);
    },
  });

  const buildPayload = () => ({
    bank_code: bankCode.trim(),
    priority: Number(normalizeInputDigits(priority)) || 10,
    regex,
    fields: {
      amountGroup: Number(normalizeInputDigits(amountGroup)) || 1,
      ...(unitGroup ? { unitGroup: Number(normalizeInputDigits(unitGroup)) } : {}),
      ...(cardLast4Group ? { cardLast4Group: Number(normalizeInputDigits(cardLast4Group)) } : {}),
      ...(refGroup ? { refGroup: Number(normalizeInputDigits(refGroup)) } : {}),
      amountUnit,
      creditKeywords: ['واریز', 'انتقال به کارت', 'بستانکار', 'دریافت'],
      debitKeywords: ['برداشت', 'انتقال از', 'خرید'],
    },
    active: true,
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      editingId
        ? bffFetch<PatternItem>(`bank-patterns/${editingId}`, {
            method: 'PATCH',
            body: JSON.stringify(buildPayload()),
          })
        : bffFetch<PatternItem>('bank-patterns', {
            method: 'POST',
            body: JSON.stringify(buildPayload()),
          }),
    onSuccess: (saved) => {
      toast.success(
        editingId
          ? `الگو بروزرسانی شد (نسخه ${toPersianDigits(saved.version)})`
          : 'الگوی جدید بانکی ثبت و فعال شد',
      );
      setEditingId(null);
      setEditingVersion(null);
      void qc.invalidateQueries({ queryKey: ['bank-patterns'] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const testMutation = useMutation({
    mutationFn: () =>
      bffFetch('bank-patterns/test', {
        method: 'POST',
        body: JSON.stringify({
          bank_code: bankCode.trim(),
          regex,
          fields: buildPayload().fields,
          sample_text: sampleText,
        }),
      }),
    onSuccess: (data) => {
      setServerTestOutput(JSON.stringify(data, null, 2));
      toast.success('آزمایش سمت سرور انجام شد');
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const toggleActiveMutation = useMutation({
    mutationFn: (p: PatternItem) =>
      bffFetch(`bank-patterns/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !p.active }),
      }),
    onSuccess: () => {
      toast.success('وضعیت الگو تغییر یافت');
      void qc.invalidateQueries({ queryKey: ['bank-patterns'] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const [pkgBankCode, setPkgBankCode] = React.useState('melli');
  const [pkgName, setPkgName] = React.useState('');
  const [pkgAppNameFa, setPkgAppNameFa] = React.useState('');
  const [pkgVerified, setPkgVerified] = React.useState(false);

  const packagesQuery = useQuery({
    queryKey: ['bank-packages'],
    queryFn: () => bffFetch<{ items: BankPackageItem[] }>('bank-packages'),
  });

  const savePackageMutation = useMutation({
    mutationFn: () =>
      bffFetch('bank-packages', {
        method: 'POST',
        body: JSON.stringify({
          bank_code: pkgBankCode.trim(),
          package_name: pkgName.trim(),
          app_name_fa: pkgAppNameFa.trim(),
          verified: pkgVerified,
          active: true,
        }),
      }),
    onSuccess: () => {
      toast.success('پکیج اعلان بانکی ذخیره شد');
      setPkgName('');
      setPkgAppNameFa('');
      setPkgVerified(false);
      void qc.invalidateQueries({ queryKey: ['bank-packages'] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const togglePackageMutation = useMutation({
    mutationFn: (pkg: BankPackageItem) =>
      bffFetch(`bank-packages/${pkg.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !pkg.active }),
      }),
    onSuccess: () => {
      toast.success('وضعیت پکیج تغییر یافت');
      void qc.invalidateQueries({ queryKey: ['bank-packages'] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const deletePackageMutation = useMutation({
    mutationFn: (id: string) =>
      bffFetch(`bank-packages/${id}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      toast.success('پکیج حذف شد');
      setDeletePkgTarget(null);
      void qc.invalidateQueries({ queryKey: ['bank-packages'] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const livePreview = React.useMemo(
    () =>
      evaluateClientPreview({
        regex,
        amountGroup: Number(normalizeInputDigits(amountGroup)) || 1,
        unitGroup: unitGroup ? Number(normalizeInputDigits(unitGroup)) : undefined,
        cardLast4Group: cardLast4Group ? Number(normalizeInputDigits(cardLast4Group)) : undefined,
        refGroup: refGroup ? Number(normalizeInputDigits(refGroup)) : undefined,
        amountUnit,
        sampleText,
      }),
    [regex, amountGroup, unitGroup, cardLast4Group, refGroup, amountUnit, sampleText],
  );

  const bankCorpus = SMS_CORPUS_BY_BANK[bankCode.trim()] ?? SMS_CORPUS_BY_BANK.melli ?? [];

  const corpusResults = React.useMemo(
    () =>
      bankCorpus.map((sample) => {
        const res = evaluateClientPreview({
          regex,
          amountGroup: Number(normalizeInputDigits(amountGroup)) || 1,
          unitGroup: unitGroup ? Number(normalizeInputDigits(unitGroup)) : undefined,
          cardLast4Group: cardLast4Group ? Number(normalizeInputDigits(cardLast4Group)) : undefined,
          refGroup: refGroup ? Number(normalizeInputDigits(refGroup)) : undefined,
          amountUnit,
          sampleText: sample.text,
        });
        const ok = sample.expectMatch ? res.matched : !res.matched;
        return { ...sample, res, ok };
      }),
    [bankCorpus, regex, amountGroup, unitGroup, cardLast4Group, refGroup, amountUnit],
  );

  return (
    <AdminShell
      title="الگوهای پردازش پیامک بانکی (Regex)"
      subtitle="ویرایش پویا بدون نیاز به تغییر کد، نسخه برداری خودکار و آزمایش روی بدنه پیامک‌های واقعی"
    >
      {!canOperate && !meQuery.isLoading ? (
        <ReadOnlyRoleBanner roleLabel={role ? ROLE_LABELS_FA[role] : undefined} />
      ) : null}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Pattern Editor */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div className="flex items-center gap-2">
              <Regex className="h-4 w-4 text-primary" aria-hidden="true" />
              <CardTitle>
                {editingId ? 'ویرایش و ارتقای نسخه الگو' : 'تعریف الگوی جدید بانکی'}
              </CardTitle>
            </div>
            {editingVersion !== null && (
              <Badge variant="info" className="tabular-nums">
                نسخه {toPersianDigits(editingVersion)} ← نسخه {toPersianDigits(editingVersion + 1)}
              </Badge>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="bp-bank">کد بانک</Label>
                <Select
                  id="bp-bank"
                  value={bankCode}
                  onChange={(e) => {
                    const nextBank = e.target.value;
                    setBankCode(nextBank);
                    const firstSample = SMS_CORPUS_BY_BANK[nextBank]?.[0];
                    if (firstSample) setSampleText(firstSample.text);
                  }}
                >
                  {Object.entries(BANK_LABELS_FA).map(([code, label]) => (
                    <option key={code} value={code}>
                      {label} ({code})
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="bp-priority">اولویت اجرا (کمتر = زودتر)</Label>
                <Input
                  id="bp-priority"
                  dir="ltr"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  className="font-mono"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="bp-regex">عبارت باقاعده (ECMA Regex / Unicode)</Label>
              <Textarea
                id="bp-regex"
                dir="ltr"
                rows={3}
                value={regex}
                onChange={(e) => setRegex(e.target.value)}
                className="font-mono text-xs"
              />
              {livePreview.error && (
                <p className="text-xs text-destructive">خطای نحوی Regex: {livePreview.error}</p>
              )}
            </div>

            <div className="grid gap-3 grid-cols-2 md:grid-cols-5">
              <div className="space-y-1">
                <Label htmlFor="bp-amt-g" className="text-xs">گروه مبلغ</Label>
                <Input
                  id="bp-amt-g"
                  dir="ltr"
                  value={amountGroup}
                  onChange={(e) => setAmountGroup(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="bp-unit-g" className="text-xs">گروه واحد</Label>
                <Input
                  id="bp-unit-g"
                  dir="ltr"
                  value={unitGroup}
                  onChange={(e) => setUnitGroup(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="bp-card-g" className="text-xs">گروه کارت</Label>
                <Input
                  id="bp-card-g"
                  dir="ltr"
                  value={cardLast4Group}
                  onChange={(e) => setCardLast4Group(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="bp-ref-g" className="text-xs">گروه پیگیری</Label>
                <Input
                  id="bp-ref-g"
                  dir="ltr"
                  value={refGroup}
                  onChange={(e) => setRefGroup(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1 col-span-2 md:col-span-1">
                <Label htmlFor="bp-unit" className="text-xs">پیش‌فرض</Label>
                <Select
                  id="bp-unit"
                  className="text-xs"
                  value={amountUnit}
                  onChange={(e) => setAmountUnit(e.target.value as 'rial' | 'toman')}
                >
                  <option value="rial">ریال</option>
                  <option value="toman">تومان</option>
                </Select>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {canOperate ? (
                <Button
                  type="button"
                  onClick={() => saveMutation.mutate()}
                  disabled={saveMutation.isPending || Boolean(livePreview.error)}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>{editingId ? 'ذخیره تغییرات و ارتقای نسخه' : 'ثبت الگوی جدید'}</span>
                </Button>
              ) : (
                <span className="text-xs text-muted-foreground">
                  آزمایش الگو برای همه نقش‌ها فعال است؛ ذخیره یا ویرایش نیازمند نقش مدیر یا مالک است.
                </span>
              )}
              {editingId && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setEditingId(null);
                    setEditingVersion(null);
                  }}
                >
                  انصراف از ویرایش
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Live Match Highlighter & Corpus Verifier */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle>آزمایش زنده و پالایش پیامک‌های نمونه ({BANK_LABELS_FA[bankCode] ?? bankCode})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">
                نمونه‌های آماده این بانک ({toPersianDigits(bankCorpus.length)} قالب واقعی):
              </Label>
              <div className="flex flex-wrap gap-1.5">
                {corpusResults.map((c) => (
                  <button
                    key={c.title}
                    type="button"
                    onClick={() => setSampleText(c.text)}
                    className="inline-flex items-center gap-1.5 rounded-full border bg-muted/40 px-2.5 py-1 text-[11px] hover:bg-muted transition-colors"
                  >
                    {c.ok ? (
                      <CheckCircle2 className="h-3 w-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    ) : (
                      <XCircle className="h-3 w-3 text-destructive" aria-hidden="true" />
                    )}
                    <span>{c.title}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="bp-sample">متن پیامک آزمایشی</Label>
              <Textarea
                id="bp-sample"
                rows={4}
                value={sampleText}
                onChange={(e) => setSampleText(e.target.value)}
                className="text-xs leading-relaxed"
              />
            </div>

            {/* Instant Client Visual Match Highlighter */}
            <div className="rounded-lg border bg-muted/30 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-muted-foreground">پیش‌نمایش لحظه‌ای تطبیق:</span>
                {livePreview.debitBlocked ? (
                  <Badge variant="destructive">رد شده (کلیدواژه برداشت/خرید)</Badge>
                ) : livePreview.parsedAmountRial ? (
                  <Badge variant="success" className="tabular-nums">
                    تطبیق موفق: {formatToman(livePreview.parsedAmountRial)} ({formatRial(livePreview.parsedAmountRial)})
                  </Badge>
                ) : (
                  <Badge variant="warning">بدون تطبیق مبلغ</Badge>
                )}
              </div>
              {livePreview.hit && (
                <pre className="whitespace-pre-wrap rounded bg-background p-2.5 font-sans text-xs leading-relaxed border">
                  {livePreview.before}
                  <mark className="rounded bg-emerald-200 px-1 text-emerald-950 dark:bg-emerald-700/70 dark:text-emerald-50">
                    {livePreview.hit}
                  </mark>
                  {livePreview.after}
                </pre>
              )}
              {livePreview.hit && (
                <div className="flex flex-wrap gap-2 text-[11px]">
                  <Badge variant="outline">مبلغ خام: {livePreview.rawAmount}</Badge>
                  {livePreview.rawUnit && <Badge variant="outline">واحد: {livePreview.rawUnit}</Badge>}
                  {livePreview.cardLast4 && <Badge variant="outline">۴ رقم کارت: {livePreview.cardLast4}</Badge>}
                  {livePreview.reference && <Badge variant="outline">پیگیری: {livePreview.reference}</Badge>}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => testMutation.mutate()}
                disabled={testMutation.isPending}
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>تایید نهایی در هسته سرور</span>
              </Button>
              <span className="text-[11px] text-muted-foreground tabular-nums">
                موفقیت مجموعه نمونه: {toPersianDigits(corpusResults.filter((r) => r.ok).length)} از {toPersianDigits(corpusResults.length)}
              </span>
            </div>

            {serverTestOutput && (
              <pre dir="ltr" className="max-h-36 overflow-auto rounded-md border bg-muted p-2.5 font-mono text-[11px]">
                {serverTestOutput}
              </pre>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Stored Patterns Table */}
      <Card className="mt-6">
        <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3">
          <CardTitle>الگوهای ثبت‌شده در پایگاه‌داده</CardTitle>
          <div className="w-44">
            <Select
              aria-label="فیلتر بر اساس بانک"
              className="h-8 text-xs"
              value={filterBank}
              onChange={(e) => {
                setFilterBank(e.target.value);
                setPage(1);
              }}
            >
              <option value="">همه بانک‌ها</option>
              {Object.entries(BANK_LABELS_FA).map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {patternsQuery.isLoading ? (
            <TableSkeleton rows={5} cols={6} />
          ) : patternsQuery.isError ? (
            <QueryErrorBanner
              error={patternsQuery.error}
              title="دریافت الگوهای بانکی انجام نشد."
              onRetry={() => void patternsQuery.refetch()}
            />
          ) : (patternsQuery.data?.items ?? []).length === 0 ? (
            <EmptyState
              icon={Regex}
              title="الگویی یافت نشد"
              description="برای این بانک هنوز الگویی ثبت نشده است."
            />
          ) : (
            <>
              <div className="grid gap-3 md:hidden">
                {(patternsQuery.data?.items ?? []).map((p) => (
                  <div key={p.id} className="space-y-2 rounded-2xl border border-border/80 bg-card p-4 shadow-card">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold">
                        {BANK_LABELS_FA[p.bank_code] ?? p.bank_code} ({p.bank_code})
                      </span>
                      <Badge variant={p.active ? 'success' : 'secondary'}>
                        {p.active ? 'فعال' : 'غیرفعال'}
                      </Badge>
                    </div>
                    <pre dir="ltr" className="overflow-x-auto rounded-lg border bg-muted/40 p-2 font-mono text-[11px]">
                      {p.regex}
                    </pre>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-muted-foreground tabular-nums">
                        اولویت {toPersianDigits(p.priority)} · نسخه {toPersianDigits(p.version)}
                      </span>
                      {canOperate && (
                        <div className="flex gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setEditingId(p.id);
                              setEditingVersion(p.version);
                              setBankCode(p.bank_code);
                              setPriority(String(p.priority));
                              setRegex(p.regex);
                              setAmountGroup(String(p.fields.amountGroup));
                              setUnitGroup(p.fields.unitGroup ? String(p.fields.unitGroup) : '');
                              setCardLast4Group(
                                p.fields.cardLast4Group ? String(p.fields.cardLast4Group) : '',
                              );
                              setRefGroup(p.fields.refGroup ? String(p.fields.refGroup) : '');
                              setAmountUnit(p.fields.amountUnit);
                              const sample = SMS_CORPUS_BY_BANK[p.bank_code]?.[0];
                              if (sample) setSampleText(sample.text);
                            }}
                          >
                            ویرایش
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => toggleActiveMutation.mutate(p)}
                          >
                            {p.active ? 'غیرفعال' : 'فعال'}
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>بانک</TableHead>
                      <TableHead>اولویت</TableHead>
                      <TableHead>نسخه</TableHead>
                      <TableHead>عبارت باقاعده</TableHead>
                      <TableHead>وضعیت</TableHead>
                      <TableHead>عملیات</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(patternsQuery.data?.items ?? []).map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="text-xs font-medium">
                          {BANK_LABELS_FA[p.bank_code] ?? p.bank_code}{' '}
                          <span dir="ltr" className="font-mono text-muted-foreground">({p.bank_code})</span>
                        </TableCell>
                        <TableCell className="tabular-nums">{toPersianDigits(p.priority)}</TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1">
                            <Badge variant="info" className="tabular-nums">نسخه {toPersianDigits(p.version)}</Badge>
                            {(p.verified_samples?.length ?? 0) > 0 && (
                              <Badge variant="success" className="tabular-nums text-[10px]">
                                +{toPersianDigits(p.verified_samples?.length ?? 0)} نمونه
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell dir="ltr" className="max-w-xs truncate font-mono text-xs">
                          {p.regex}
                        </TableCell>
                        <TableCell>
                          <Badge variant={p.active ? 'success' : 'secondary'}>
                            {p.active ? 'فعال' : 'غیرفعال'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {canOperate ? (
                            <div className="flex items-center gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setEditingId(p.id);
                                  setEditingVersion(p.version);
                                  setBankCode(p.bank_code);
                                  setPriority(String(p.priority));
                                  setRegex(p.regex);
                                  setAmountGroup(String(p.fields.amountGroup));
                                  setUnitGroup(p.fields.unitGroup ? String(p.fields.unitGroup) : '');
                                  setCardLast4Group(
                                    p.fields.cardLast4Group ? String(p.fields.cardLast4Group) : '',
                                  );
                                  setRefGroup(p.fields.refGroup ? String(p.fields.refGroup) : '');
                                  setAmountUnit(p.fields.amountUnit);
                                  const sample = SMS_CORPUS_BY_BANK[p.bank_code]?.[0];
                                  if (sample) setSampleText(sample.text);
                                }}
                              >
                                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>ویرایش</span>
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => toggleActiveMutation.mutate(p)}
                              >
                                {p.active ? 'غیرفعال' : 'فعال‌سازی'}
                              </Button>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">فقط مشاهده</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
          <PaginationControls
            page={page}
            limit={25}
            total={patternsQuery.data?.total ?? 0}
            onPageChange={setPage}
            csvUrl={buildBffCsvUrl('bank-patterns', {
              bank_code: filterBank || undefined,
            })}
          />
        </CardContent>
      </Card>

      {/* Bank App Notification Package Whitelist (C5) */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>پکیج‌های مجاز اعلان اپلیکیشن‌های بانکی (Notification Whitelist)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-lg border bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
            <div>
              این فهرست از طریق ضربان قلب به‌صورت خودکار به گوشی‌های رله همگام‌سازی می‌شود تا اپلیکیشن‌های بانکی (مانند بلوبانک و همراه‌بانک‌ها) نیز مستقیماً پشتیبانی شوند. مواردی که برچسب{' '}
              <Badge variant="warning" className="mx-1 text-[10px]">نیاز به تایید میدانی</Badge> دارند را روی گوشی تست بررسی کنید:
            </div>
            <code dir="ltr" className="mt-1.5 block rounded bg-background px-2.5 py-1.5 font-mono text-[11px] text-foreground">
              adb shell dumpsys notification --noredact | findstr pkg=
            </code>
          </div>

          {canOperate && (
            <form
              className="grid gap-3 md:grid-cols-5"
              onSubmit={(e) => {
                e.preventDefault();
                savePackageMutation.mutate();
              }}
            >
              <div className="space-y-1">
                <Label htmlFor="pkg-bank">کد بانک</Label>
                <Select
                  id="pkg-bank"
                  className="text-xs"
                  value={pkgBankCode}
                  onChange={(e) => setPkgBankCode(e.target.value)}
                >
                  {Object.entries(BANK_LABELS_FA).map(([code, label]) => (
                    <option key={code} value={code}>
                      {label} ({code})
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1 md:col-span-2">
                <Label htmlFor="pkg-name">شناسه پکیج اندروید (Package ID)</Label>
                <Input
                  id="pkg-name"
                  dir="ltr"
                  required
                  placeholder="com.sibche.blubank"
                  value={pkgName}
                  onChange={(e) => setPkgName(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="pkg-fa">نام اپلیکیشن</Label>
                <Input
                  id="pkg-fa"
                  required
                  placeholder="بلوبانک"
                  value={pkgAppNameFa}
                  onChange={(e) => setPkgAppNameFa(e.target.value)}
                />
              </div>
              <div className="flex flex-col justify-end gap-1.5">
                <label className="flex items-center gap-1.5 text-[11px]">
                  <input
                    type="checkbox"
                    className="accent-primary"
                    checked={pkgVerified}
                    onChange={(e) => setPkgVerified(e.target.checked)}
                  />
                  <span>تاییدشده میدانی</span>
                </label>
                <Button type="submit" size="sm" disabled={savePackageMutation.isPending}>
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>افزودن / بروزرسانی</span>
                </Button>
              </div>
            </form>
          )}

          {packagesQuery.isLoading ? (
            <TableSkeleton rows={4} cols={5} />
          ) : packagesQuery.isError ? (
            <QueryErrorBanner
              error={packagesQuery.error}
              title="دریافت فهرست پکیج‌های بانکی انجام نشد."
              onRetry={() => void packagesQuery.refetch()}
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>بانک</TableHead>
                  <TableHead>نام برنامه</TableHead>
                  <TableHead>Package Name</TableHead>
                  <TableHead>تاییدیه / وضعیت</TableHead>
                  <TableHead>عملیات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(packagesQuery.data?.items ?? []).map((pkg) => (
                  <TableRow key={pkg.id}>
                    <TableCell className="text-xs">
                      {BANK_LABELS_FA[pkg.bank_code] ?? pkg.bank_code}
                    </TableCell>
                    <TableCell className="text-xs font-medium">{pkg.app_name_fa}</TableCell>
                    <TableCell dir="ltr" className="text-end font-mono text-xs">
                      {pkg.package_name}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        <Badge variant={pkg.verified ? 'success' : 'warning'}>
                          {pkg.verified ? 'تاییدشده' : 'نیاز به تایید میدانی'}
                        </Badge>
                        <Badge variant={pkg.active ? 'info' : 'secondary'}>
                          {pkg.active ? 'فعال' : 'غیرفعال'}
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell>
                      {canOperate ? (
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => togglePackageMutation.mutate(pkg)}
                          >
                            {pkg.active ? 'غیرفعال' : 'فعال'}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setDeletePkgTarget(pkg)}
                          >
                            حذف
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">فقط مشاهده</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <TransactionKindsTable />

      <ConfirmDialog
        open={deletePkgTarget !== null}
        onOpenChange={(next) => {
          if (!next) setDeletePkgTarget(null);
        }}
        title="حذف پکیج اعلان بانکی"
        description={
          deletePkgTarget
            ? `پکیج «${deletePkgTarget.app_name_fa}» (${deletePkgTarget.package_name}) از فهرست مجاز حذف شود؟`
            : ''
        }
        confirmLabel="حذف پکیج"
        destructive
        loading={deletePackageMutation.isPending}
        onConfirm={() => {
          if (deletePkgTarget) deletePackageMutation.mutate(deletePkgTarget.id);
        }}
      />
    </AdminShell>
  );
}
