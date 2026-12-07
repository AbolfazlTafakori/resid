'use client';

import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toPersianDigits } from '@/lib/format';

export function PaginationControls({
  page,
  limit,
  total,
  onPageChange,
  csvUrl,
}: {
  page: number;
  limit: number;
  total: number;
  onPageChange: (nextPage: number) => void;
  csvUrl?: string;
}) {
  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
      <div className="text-xs text-muted-foreground tabular-nums">
        نمایش صفحه {toPersianDigits(page)} از {toPersianDigits(totalPages)} (مجموع{' '}
        {toPersianDigits(total.toLocaleString('en-US'))} مورد)
      </div>
      <div className="flex items-center gap-2">
        {csvUrl && (
          <Button variant="outline" size="sm" asChild>
            <a href={csvUrl} download>
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>خروجی CSV</span>
            </a>
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <span>قبلی</span>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          <span>بعدی</span>
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
