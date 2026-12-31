'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit2, Info, Layers, Plus, Save } from 'lucide-react';
import * as React from 'react';
import { toast } from 'sonner';
import { AdminShell } from '@/components/admin-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Label } from '@/components/ui/input';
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
import { bffFetch } from '@/lib/api-client';
import { formatToman, normalizeInputDigits, toPersianDigits } from '@/lib/format';

interface PlanItem {
  id: string;
  name: string;
  display_name_fa: string;
  fee_percent: string;
  min_amount_rial: number;
  max_amount_rial: number | null;
  auto_confirm_limit_rial: number | null;
  features: {
    custom_branding?: boolean;
    hide_powered_by?: boolean;
    webhooks_limit?: number | null;
    manual_flag?: boolean;
  };
  active: boolean;
  merchants_count: number;
}

interface PlanFormState {
  editingId: string | null;
  name: string;
  displayNameFa: string;
  feePercent: string;
  minRial: string;
  maxRial: string;
  autoLimitRial: string;
  customBranding: boolean;
  hidePoweredBy: boolean;
  manualFlag: boolean;
  active: boolean;
}

const EMPTY_FORM: PlanFormState = {
  editingId: null,
  name: '',
  displayNameFa: '',
  feePercent: '2.0',
  minRial: '1000',
  maxRial: '50000000',
  autoLimitRial: '2000000',
  customBranding: true,
  hidePoweredBy: false,
  manualFlag: false,
  active: true,
};

function formToPayload(f: PlanFormState) {
  const maxStr = normalizeInputDigits(f.maxRial).trim();
  const limitStr = normalizeInputDigits(f.autoLimitRial).trim();
  return {
    ...(f.editingId ? {} : { name: f.name.trim().toLowerCase() }),
    display_name_fa: f.displayNameFa.trim(),
    fee_percent: normalizeInputDigits(f.feePercent).trim(),
    min_amount_rial: Number(normalizeInputDigits(f.minRial).trim() || '1000'),
    max_amount_rial: maxStr ? Number(maxStr) : null,
    auto_confirm_limit_rial: limitStr ? Number(limitStr) : null,
    features: {
      custom_branding: f.customBranding,
      hide_powered_by: f.hidePoweredBy,
      manual_flag: f.manualFlag,
    },
    active: f.active,
  };
}

export default function PlansPage() {
  const qc = useQueryClient();
  const { isOwner, role, meQuery } = useAdminPermissions();
  const [form, setForm] = React.useState<PlanFormState>(EMPTY_FORM);

  const plansQuery = useQuery({
    queryKey: ['plans'],
    queryFn: () => bffFetch<{ items: PlanItem[] }>('plans'),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = formToPayload(form);
      if (form.editingId) {
        return bffFetch(`plans/${form.editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }
      return bffFetch('plans', { method: 'POST', body: JSON.stringify(payload) });
    },
    onSuccess: () => {
      toast.success(form.editingId ? 'پلن به‌روزرسانی شد' : 'پلن جدید ایجاد شد');
      setForm(EMPTY_FORM);
      void qc.invalidateQueries({ queryKey: ['plans'] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const startEdit = (p: PlanItem) => {
    setForm({
      editingId: p.id,
      name: p.name,
      displayNameFa: p.display_name_fa,
      feePercent: p.fee_percent,
      minRial: String(p.min_amount_rial),
      maxRial: p.max_amount_rial !== null ? String(p.max_amount_rial) : '',
      autoLimitRial: p.auto_confirm_limit_rial !== null ? String(p.auto_confirm_limit_rial) : '',
      customBranding: p.features.custom_branding !== false,
      hidePoweredBy: Boolean(p.features.hide_powered_by),
      manualFlag: Boolean(p.features.manual_flag),
      active: p.active,
    });
  };

  const items = plansQuery.data?.items ?? [];

  return (
    <AdminShell title="پلن‌ها و سقف مبالغ" subtitle="تعریف تعرفه کارمزد، حداقل/حداکثر مبلغ و سقف تایید خودکار">
      {!isOwner && !meQuery.isLoading ? (
        <ReadOnlyRoleBanner roleLabel={role ? ROLE_LABELS_FA[role] : undefined} />
      ) : null}

      <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-primary/25 bg-primary/5 px-4 py-3 text-xs leading-6 text-foreground">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <span>
          سقف «تایید خودکار» در این جدول صرفاً مربوط به تطبیق خودکار تراکنش‌های کارتی و پیامکی است؛ فعال‌سازی
          و بررسی واریزهای رمزارزی جداگانه توسط مالک و در صفحه هر فروشگاه کنترل می‌شود.
        </span>
      </div>

      {isOwner && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Plus className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{form.editingId ? `ویرایش پلن (${form.name})` : 'ایجاد پلن جدید'}</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                saveMutation.mutate();
              }}
            >
              <div className="grid gap-3 md:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="plan-name">شناسه انگلیسی (slug)</Label>
                  <Input
                    id="plan-name"
                    dir="ltr"
                    required
                    disabled={Boolean(form.editingId)}
                    placeholder="pro"
                    value={form.name}
                    onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))}
                    className="font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="plan-fa">نام نمایشی فارسی</Label>
                  <Input
                    id="plan-fa"
                    required
                    placeholder="حرفه‌ای"
                    value={form.displayNameFa}
                    onChange={(e) => setForm((s) => ({ ...s, displayNameFa: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="plan-fee">درصد کارمزد (%)</Label>
                  <Input
                    id="plan-fee"
                    dir="ltr"
                    required
                    value={form.feePercent}
                    onChange={(e) => setForm((s) => ({ ...s, feePercent: e.target.value }))}
                    className="font-mono text-xs"
                  />
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="plan-min">حداقل مبلغ (ریال)</Label>
                  <Input
                    id="plan-min"
                    dir="ltr"
                    required
                    value={form.minRial}
                    onChange={(e) => setForm((s) => ({ ...s, minRial: e.target.value }))}
                    className="font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="plan-max">حداکثر مبلغ (ریال — خالی = نامحدود)</Label>
                  <Input
                    id="plan-max"
                    dir="ltr"
                    value={form.maxRial}
                    onChange={(e) => setForm((s) => ({ ...s, maxRial: e.target.value }))}
                    className="font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="plan-limit">سقف تایید خودکار (ریال — خالی = نامحدود)</Label>
                  <Input
                    id="plan-limit"
                    dir="ltr"
                    value={form.autoLimitRial}
                    onChange={(e) => setForm((s) => ({ ...s, autoLimitRial: e.target.value }))}
                    className="font-mono text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-4 text-xs">
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    className="accent-primary"
                    checked={form.customBranding}
                    onChange={(e) => setForm((s) => ({ ...s, customBranding: e.target.checked }))}
                  />
                  <span>سفارشی‌سازی برند و لوگو</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    className="accent-primary"
                    checked={form.hidePoweredBy}
                    onChange={(e) => setForm((s) => ({ ...s, hidePoweredBy: e.target.checked }))}
                  />
                  <span>اجازه حذف نشان TazhadPAY</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    className="accent-primary"
                    checked={form.active}
                    onChange={(e) => setForm((s) => ({ ...s, active: e.target.checked }))}
                  />
                  <span>پلن فعال</span>
                </label>
              </div>

              <div className="flex gap-2">
                <Button type="submit" disabled={saveMutation.isPending}>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  <span>{form.editingId ? 'ذخیره تغییرات پلن' : 'ایجاد پلن'}</span>
                </Button>
                {form.editingId && (
                  <Button type="button" variant="outline" onClick={() => setForm(EMPTY_FORM)}>
                    انصراف از ویرایش
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Layers className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>فهرست پلن‌ها</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {plansQuery.isLoading ? (
            <TableSkeleton rows={3} cols={7} />
          ) : plansQuery.isError ? (
            <QueryErrorBanner
              error={plansQuery.error}
              title="دریافت فهرست پلن‌ها انجام نشد."
              onRetry={() => void plansQuery.refetch()}
            />
          ) : items.length === 0 ? (
            <EmptyState
              icon={Layers}
              title="پلنی ثبت نشده است"
              description="پس از تعریف پلن توسط مالک، فروشگاه‌ها به تعرفه‌های مختلف متصل می‌شوند."
            />
          ) : (
            <>
              <div className="grid gap-3 md:hidden">
                {items.map((p) => (
                  <div key={p.id} className="space-y-2.5 rounded-2xl border border-border/80 bg-card p-4 shadow-card">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold">{p.display_name_fa}</div>
                        <div dir="ltr" className="font-mono text-xs text-muted-foreground">{p.name}</div>
                      </div>
                      <Badge variant={p.active ? 'success' : 'secondary'}>
                        {p.active ? 'فعال' : 'غیرفعال'}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                      <div>کارمزد: <strong>{toPersianDigits(p.fee_percent)}%</strong></div>
                      <div>پذیرندگان: <strong>{toPersianDigits(p.merchants_count)}</strong></div>
                      <div>حداقل: {formatToman(p.min_amount_rial)}</div>
                      <div>سقف خودکار: {p.auto_confirm_limit_rial !== null ? formatToman(p.auto_confirm_limit_rial) : 'نامحدود'}</div>
                    </div>
                    {isOwner && (
                      <Button type="button" size="sm" variant="outline" className="w-full" onClick={() => startEdit(p)}>
                        <Edit2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>ویرایش پلن</span>
                      </Button>
                    )}
                  </div>
                ))}
              </div>
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>پلن</TableHead>
                      <TableHead>کارمزد</TableHead>
                      <TableHead>حداقل</TableHead>
                      <TableHead>حداکثر</TableHead>
                      <TableHead>سقف تایید خودکار</TableHead>
                      <TableHead>پذیرندگان</TableHead>
                      <TableHead>وضعیت / ویرایش</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell>
                          <div className="font-medium">{p.display_name_fa}</div>
                          <div dir="ltr" className="font-mono text-xs text-muted-foreground">
                            {p.name}
                          </div>
                        </TableCell>
                        <TableCell className="tabular-nums font-semibold">
                          {toPersianDigits(p.fee_percent)}%
                        </TableCell>
                        <TableCell className="tabular-nums text-xs">
                          {formatToman(p.min_amount_rial)}
                        </TableCell>
                        <TableCell className="tabular-nums text-xs">
                          {p.max_amount_rial !== null ? formatToman(p.max_amount_rial) : 'نامحدود'}
                        </TableCell>
                        <TableCell className="tabular-nums text-xs">
                          {p.auto_confirm_limit_rial !== null
                            ? formatToman(p.auto_confirm_limit_rial)
                            : 'نامحدود'}
                        </TableCell>
                        <TableCell className="tabular-nums text-xs">
                          {toPersianDigits(p.merchants_count)}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Badge variant={p.active ? 'success' : 'secondary'}>
                              {p.active ? 'فعال' : 'غیرفعال'}
                            </Badge>
                            {isOwner && (
                              <Button type="button" size="sm" variant="outline" onClick={() => startEdit(p)}>
                                <Edit2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>ویرایش</span>
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </AdminShell>
  );
}
