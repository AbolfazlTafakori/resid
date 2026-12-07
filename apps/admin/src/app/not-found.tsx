import { FileQuestion } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background p-6 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <FileQuestion className="h-7 w-7" aria-hidden="true" />
      </div>
      <h1 className="text-2xl font-bold">صفحه مورد نظر یافت نشد (۴۰۴)</h1>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">
        نشانی واردشده وجود ندارد یا به صفحه دیگری منتقل شده است.
      </p>
      <div className="mt-6 flex gap-3">
        <Button asChild>
          <Link href="/dashboard">بازگشت به داشبورد</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/orders">مشاهده سفارش‌ها</Link>
        </Button>
      </div>
    </div>
  );
}
