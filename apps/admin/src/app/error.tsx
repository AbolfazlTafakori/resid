'use client';

import { AlertTriangle, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

export default function AdminErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <Card className="w-full max-w-md">
        <CardContent className="flex flex-col items-center pt-8 text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-bold">خطای غیرمنتظره رخ داد</h1>
          <p className="mt-2 text-xs text-muted-foreground">
            {error.message || 'در بارگذاری این صفحه مشکلی پیش آمد.'}
          </p>
          <div className="mt-6 flex items-center gap-2">
            <Button type="button" onClick={reset} className="gap-1.5">
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>تلاش مجدد</span>
            </Button>
            <Button type="button" variant="outline" asChild>
              <Link href="/dashboard">بازگشت به داشبورد</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
