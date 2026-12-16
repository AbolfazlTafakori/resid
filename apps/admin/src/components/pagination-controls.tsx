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
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
      <div className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
        <span className="inline-flex items-center rounded-md bg-muted/70 px-2 py-0.5 font-medium text-foreground">
          صفحه {toPersianDigits(page)} از {toPersianDigits(totalPages)}
        </span>
        <span>
          (مجموع {toPersianDigits(total.toLocaleString('en-US'))} مورد)
        </span>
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
        <div className="inline-flex items-center gap-1.5">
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
    </div>
  );
}
