'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileUp, Info, Loader2, ShieldAlert, Upload } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { toast } from 'sonner';
import { AdminShell } from '@/components/admin-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CopyButton } from '@/components/ui/copy-button';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Label, Textarea } from '@/components/ui/input';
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
import { bffFetch, bffUploadForm, type UploadProgressInfo } from '@/lib/api-client';
import { formatJalaliDateTime, toPersianDigits } from '@/lib/format';

interface AppReleaseItem {
  id: string;
  version_code: number;
  version_name: string;
  min_supported_version_code: number;
  force: boolean;
  notes: string;
  sha256: string;
  file_size_bytes: number;
  active: boolean;
  published_at: string;
}

export default function AppReleasesPage() {
  const qc = useQueryClient();
  const { canOperate, role, meQuery } = useAdminPermissions();
  const [versionCode, setVersionCode] = React.useState('2');
  const [versionName, setVersionName] = React.useState('1.0.1');
  const [minSupported, setMinSupported] = React.useState('1');
  const [force, setForce] = React.useState(false);
  const [notes, setNotes] = React.useState('');
  const [apkFile, setApkFile] = React.useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = React.useState<UploadProgressInfo | null>(null);
  const [pendingToggle, setPendingToggle] = React.useState<{
    release: AppReleaseItem;
    patch: { active?: boolean; force?: boolean };
  } | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const uploadAbortRef = React.useRef<AbortController | null>(null);

  const releasesQuery = useQuery({
    queryKey: ['admin-app-releases'],
    queryFn: () => bffFetch<{ items: AppReleaseItem[] }>('app-releases'),
  });

  const publishMutation = useMutation({
    mutationFn: async () => {
      if (!apkFile) {
        throw new Error('لطفاً فایل APK امضاشده را انتخاب کنید');
      }
      const controller = new AbortController();
      uploadAbortRef.current = controller;
      setUploadProgress({
        loaded: 0,
        total: apkFile.size,
        percent: 0,
        stage: 'uploading',
      });
      const fd = new FormData();
      fd.set('apk', apkFile);
      fd.set('version_code', versionCode.trim());
      fd.set('version_name', versionName.trim());
      fd.set('min_supported_version_code', minSupported.trim() || '1');
      fd.set('force', force ? 'true' : 'false');
      fd.set('notes', notes.trim());
      return bffUploadForm<AppReleaseItem>('app-releases', fd, {
        signal: controller.signal,
        onProgress: (info) => setUploadProgress(info),
      });
    },
    onSuccess: (created) => {
      toast.success(`نسخه ${created.version_name} با موفقیت منتشر شد`);
      setApkFile(null);
      setNotes('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      void qc.invalidateQueries({ queryKey: ['admin-app-releases'] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
    onSettled: () => {
      uploadAbortRef.current = null;
      setUploadProgress(null);
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: { active?: boolean; force?: boolean } }) =>
      bffFetch(`app-releases/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      }),
    onSuccess: () => {
      toast.success('تنظیمات نسخه بروزرسانی شد');
      setPendingToggle(null);
      void qc.invalidateQueries({ queryKey: ['admin-app-releases'] });
    },
    onError: (err) => toast.error(formatAdminErrorFa(err)),
  });

  const items = releasesQuery.data?.items ?? [];

  return (
    <AdminShell
      title="انتشار و بروزرسانی خودکار اپلیکیشن اندروید"
      subtitle="بارگذاری APK امضاشده برای بروزرسانی داخلی گوشی‌های رله بدون نیاز به Google Play (همراه با بررسی SHA-256)"
    >
      {!canOperate && !meQuery.isLoading ? (
        <ReadOnlyRoleBanner roleLabel={role ? ROLE_LABELS_FA[role] : undefined} />
      ) : null}

      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary/25 bg-primary/5 px-4 py-3 text-xs leading-6 text-foreground">
        <span className="flex items-start gap-2">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span>
            وضعیت «منتشرشده/فعال» در این بخش فقط مشخص می‌کند کدام فایل APK برای دریافت گوشی‌ها آماده است؛ پایش آنلاین بودن هر گوشی در بخش سلامت دستگاه‌ها انجام می‌شود.
          </span>
        </span>
        <Button variant="outline" size="sm" asChild>
          <Link href="/devices">مشاهده سلامت دستگاه‌ها</Link>
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {canOperate && (
          <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileUp className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>انتشار نسخه جدید (Release APK)</span>
            </CardTitle>
            <CardDescription>
              حتماً فایل <code dir="ltr">app-release.apk</code> امضاشده با کلید واحد فروشگاه را بارگذاری کنید تا گوشی‌ها قادر به نصب بروزرسانی باشند.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                publishMutation.mutate();
              }}
            >
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="rel-code">کد نسخه (versionCode)</Label>
                  <Input
                    id="rel-code"
                    type="number"
                    dir="ltr"
                    min={1}
                    required
                    value={versionCode}
                    onChange={(e) => setVersionCode(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="rel-name">نام نسخه (versionName)</Label>
                  <Input
                    id="rel-name"
                    dir="ltr"
                    required
                    placeholder="1.0.1"
                    value={versionName}
                    onChange={(e) => setVersionName(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="rel-min">حداقل کد نسخه مجاز (minSupported)</Label>
                <Input
                  id="rel-min"
                  type="number"
                  dir="ltr"
                  min={1}
                  required
                  value={minSupported}
                  onChange={(e) => setMinSupported(e.target.value)}
                />
                <p className="text-[11px] text-muted-foreground">
                  گوشی‌هایی با کد نسخه کمتر از این عدد، پیام بروزرسانی اجباری غیرقابل رد دریافت می‌کنند.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rel-apk">فایل APK امضاشده (.apk)</Label>
                <label
                  htmlFor="rel-apk"
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed border-input bg-muted/30 px-3.5 py-3 text-xs transition-colors hover:border-primary/60 hover:bg-muted/50"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-primary/12 px-2.5 py-1.5 font-semibold text-primary">
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>انتخاب فایل APK</span>
                    </span>
                    <span className="truncate text-muted-foreground">
                      {apkFile
                        ? `${apkFile.name} (${toPersianDigits((apkFile.size / (1024 * 1024)).toFixed(2))} MB)`
                        : 'هنوز فایلی انتخاب نشده است'}
                    </span>
                  </div>
                  <input
                    ref={fileInputRef}
                    id="rel-apk"
                    type="file"
                    accept=".apk,application/vnd.android.package-archive"
                    required
                    onChange={(e) => setApkFile(e.target.files?.[0] ?? null)}
                    className="sr-only"
                  />
                </label>
              </div>

              <div className="space-y-1">
                <Label htmlFor="rel-notes">توضیحات تغییرات (نمایش در دیالوگ گوشی)</Label>
                <Textarea
                  id="rel-notes"
                  rows={3}
                  placeholder="بهبود پایداری دو سیم‌کارت و دریافت اعلان بانک‌ها..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={force}
                  onChange={(e) => setForce(e.target.checked)}
                  className="h-4 w-4 rounded border-input accent-primary"
                />
                <span>بروزرسانی اجباری برای تمام دستگاه‌ها (Force Update)</span>
              </label>

              <div className="space-y-2">
                <Button
                  type="submit"
                  className="relative h-11 w-full overflow-hidden disabled:opacity-95"
                  disabled={publishMutation.isPending}
                >
                  {publishMutation.isPending && uploadProgress && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 start-0 bg-white/20 transition-[width] duration-150 ease-out"
                      style={{ width: `${uploadProgress.percent}%` }}
                    />
                  )}
                  {publishMutation.isPending ? (
                    <span className="relative z-10 flex w-full items-center justify-between gap-2 text-xs sm:text-sm">
                      <span className="flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>
                          {uploadProgress?.stage === 'processing'
                            ? 'در حال ثبت و محاسبه SHA-256...'
                            : 'در حال آپلود فایل APK...'}
                        </span>
                      </span>
                      <span
                        dir="ltr"
                        className="rounded-md bg-black/20 px-2 py-0.5 font-mono text-xs font-bold tabular-nums"
                      >
                        {uploadProgress
                          ? uploadProgress.stage === 'processing'
                            ? '100%'
                            : `${uploadProgress.percent}% (${(uploadProgress.loaded / (1024 * 1024)).toFixed(1)}/${(uploadProgress.total / (1024 * 1024)).toFixed(1)} MB)`
                          : '0%'}
                      </span>
                    </span>
                  ) : (
                    <>
                      <Upload className="h-4 w-4" aria-hidden="true" />
                      <span>انتشار نسخه جدید</span>
                    </>
                  )}
                </Button>

                {publishMutation.isPending && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => uploadAbortRef.current?.abort()}
                  >
                    لغو بارگذاری
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>
        )}

        <Card className={canOperate ? 'lg:col-span-3' : 'lg:col-span-5'}>
          <CardHeader>
            <CardTitle>تاریخچه نسخه‌های منتشرشده</CardTitle>
            <CardDescription>
              گوشی‌های رله هنگام باز شدن و هر 24 ساعت یک‌بار جدیدترین نسخه فعال را از سرور استعلام می‌کنند.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {releasesQuery.isLoading ? (
              <TableSkeleton rows={4} cols={6} />
            ) : releasesQuery.isError ? (
              <QueryErrorBanner
                error={releasesQuery.error}
                title="دریافت تاریخچه نسخه‌ها انجام نشد."
                onRetry={() => void releasesQuery.refetch()}
              />
            ) : items.length === 0 ? (
              <EmptyState
                icon={Download}
                title="هنوز نسخه‌ای منتشر نشده است"
                description="از فرم کنار صفحه اولین نسخه Release APK را منتشر کنید."
              />
            ) : (
              <>
                <div className="grid gap-3 md:hidden">
                  {items.map((rel) => (
                    <div key={rel.id} className="space-y-2.5 rounded-2xl border border-border/80 bg-card p-4 shadow-card">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div dir="ltr" className="font-mono text-xs font-bold">
                            v{rel.version_name} ({rel.version_code})
                          </div>
                          <div className="text-[11px] text-muted-foreground tabular-nums">
                            {formatJalaliDateTime(rel.published_at)}
                          </div>
                        </div>
                        <Badge dot variant={rel.active ? 'success' : 'secondary'}>
                          {rel.active ? 'منتشرشده و فعال' : 'متوقف‌شده'}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                        <span>حداقل کد: {toPersianDigits(rel.min_supported_version_code)}</span>
                        <span>{toPersianDigits((rel.file_size_bytes / (1024 * 1024)).toFixed(2))} MB</span>
                      </div>
                      {canOperate && (
                        <div className="flex gap-2 border-t border-border/60 pt-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="flex-1"
                            onClick={() =>
                              setPendingToggle({ release: rel, patch: { active: !rel.active } })
                            }
                          >
                            {rel.active ? 'توقف انتشار' : 'فعال‌سازی'}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="flex-1"
                            onClick={() =>
                              setPendingToggle({ release: rel, patch: { force: !rel.force } })
                            }
                          >
                            {rel.force ? 'لغو اجبار' : 'اجباری کردن'}
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                <div className="hidden md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>نسخه</TableHead>
                        <TableHead>حداقل مجاز</TableHead>
                        <TableHead>SHA-256</TableHead>
                        <TableHead>حجم</TableHead>
                        <TableHead>وضعیت</TableHead>
                        <TableHead>عملیات</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {items.map((rel) => (
                        <TableRow key={rel.id}>
                          <TableCell className="whitespace-nowrap">
                            <div className="font-mono text-xs font-bold" dir="ltr">
                              v{rel.version_name} ({rel.version_code})
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              {formatJalaliDateTime(rel.published_at)}
                            </div>
                          </TableCell>
                          <TableCell className="whitespace-nowrap tabular-nums text-xs">
                            {toPersianDigits(rel.min_supported_version_code)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <div className="flex items-center gap-1">
                              <code dir="ltr" className="font-mono text-[11px] text-muted-foreground">
                                {rel.sha256.slice(0, 12)}…
                              </code>
                              <CopyButton value={rel.sha256} label="کپی هش SHA-256" toastMessage="هش SHA-256 کپی شد" />
                            </div>
                          </TableCell>
                          <TableCell className="whitespace-nowrap tabular-nums text-xs">
                            {toPersianDigits((rel.file_size_bytes / (1024 * 1024)).toFixed(2))} MB
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              <Badge dot variant={rel.active ? 'success' : 'secondary'}>
                                {rel.active ? 'منتشرشده و فعال' : 'متوقف‌شده'}
                              </Badge>
                              {rel.force && (
                                <Badge variant="warning" className="gap-1">
                                  <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                                  <span>اجباری</span>
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            {canOperate ? (
                              <div className="flex flex-wrap gap-1.5">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    setPendingToggle({ release: rel, patch: { active: !rel.active } })
                                  }
                                >
                                  {rel.active ? 'توقف' : 'فعال'}
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() =>
                                    setPendingToggle({ release: rel, patch: { force: !rel.force } })
                                  }
                                >
                                  {rel.force ? 'لغو اجبار' : 'اجباری'}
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
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={pendingToggle !== null}
        onOpenChange={(next) => {
          if (!next) setPendingToggle(null);
        }}
        title="تغییر وضعیت نسخه انتشار"
        description={
          pendingToggle
            ? pendingToggle.patch.active !== undefined
              ? `نسخه ${pendingToggle.release.version_name} برای دستگاه‌های رله ${
                  pendingToggle.patch.active ? 'فعال' : 'متوقف (غیرفعال)'
                } شود؟`
              : `وضعیت اجباری بودن بروزرسانی برای نسخه ${pendingToggle.release.version_name} تغییر کند؟`
            : ''
        }
        confirmLabel="اعمال تغییر"
        destructive={pendingToggle?.patch.active === false}
        loading={toggleMutation.isPending}
        onConfirm={() => {
          if (pendingToggle) {
            toggleMutation.mutate({ id: pendingToggle.release.id, patch: pendingToggle.patch });
          }
        }}
      />
    </AdminShell>
  );
}
