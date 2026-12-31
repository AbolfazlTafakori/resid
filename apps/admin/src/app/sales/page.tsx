'use client';

import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Coins, Download, Store, Undo2 } from 'lucide-react';
import Link from 'next/link';
import { AdminShell } from '@/components/admin-shell';
import {
  type ShopSales,
  ShopSalesCard,
  ShopSalesTable,
  useSalesPeriod,
} from '@/components/sales-report';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { QueryErrorBanner } from '@/components/ui/query-state';
import { CardGridSkeleton } from '@/components/ui/skeleton';
import { StatCard } from '@/components/ui/stat-card';
import { bffFetch, buildBffCsvUrl } from '@/lib/api-client';
import { formatRial, formatTomanParts, toPersianDigits } from '@/lib/format';
import { describeChangeFa } from '@/lib/sales';

interface SalesComparison {
  shops: ShopSales[];
  totals: {
    paid_count: number;
    gross_rial: number;
    previous_gross_rial: number;
    reversed_count: number;
    reversed_rial: number;
  };
}

export default function SalesPage() {
  const period = useSalesPeriod();
  const query = useQuery({
    queryKey: ['sales', period.query],
    queryFn: () => bffFetch<SalesComparison>(`sales?${period.query}`),
  });
  const shops = [...(query.data?.shops ?? [])].sort((a, b) => b.gross_rial - a.gross_rial);
  const totals = query.data?.totals;
  const gross = totals ? formatTomanParts(totals.gross_rial) : null;
  const reversed = totals ? formatTomanParts(totals.reversed_rial) : null;
  const change = totals ? describeChangeFa(totals.gross_rial, totals.previous_gross_rial) : null;

  return (
    <AdminShell
      title="حسابداری و فروش"
      subtitle="نمای یکپارچهٔ مالک از فروش، پرداخت موفق و برگشت هر فروشگاه، حتی با کارت‌های مشترک"
      actions={
        <Button asChild variant="outline" size="sm">
          <a href={buildBffCsvUrl('sales', period.params)} download>
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>خروجی CSV</span>
          </a>
        </Button>
      }
    >
      {period.picker}

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard
          title="فروش همه فروشگاه‌ها"
          value={gross?.tomanNumber ?? null}
          unit="تومان"
          remainderBadge={gross?.remainderText}
          sub={
            totals ? [formatRial(totals.gross_rial), change?.text].filter(Boolean).join(' · ') : ''
          }
          icon={Coins}
          tone="blue"
          loading={query.isLoading}
        />
        <StatCard
          title="پرداخت موفق"
          value={totals ? toPersianDigits(totals.paid_count) : null}
          unit="پرداخت"
          sub={`در ${toPersianDigits(shops.length)} فروشگاه`}
          icon={CheckCircle2}
          tone="slate"
          loading={query.isLoading}
        />
        <StatCard
          title="برگشت‌خورده"
          value={reversed?.tomanNumber ?? null}
          unit="تومان"
          sub={totals ? `${toPersianDigits(totals.reversed_count)} مورد؛ در فروش حساب نشده` : ''}
          icon={Undo2}
          tone="slate"
          loading={query.isLoading}
        />
      </div>

      {query.isLoading ? (
        <CardGridSkeleton count={3} />
      ) : query.isError ? (
        <QueryErrorBanner
          error={query.error}
          title="گزارش فروش فروشگاه‌ها دریافت نشد."
          onRetry={() => void query.refetch()}
        />
      ) : shops.length === 0 ? (
        <EmptyState icon={Store} title="هنوز فروشگاهی ندارید" />
      ) : (
        <>
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 2xl:grid-cols-3">
            {shops.map((shop) => (
              <ShopSalesCard
                key={shop.merchant_id}
                shop={shop}
                share={totals?.gross_rial ? shop.gross_rial / totals.gross_rial : undefined}
                actions={
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/merchants/${shop.merchant_id}/sales`}>دسترسی در اپ</Link>
                  </Button>
                }
              />
            ))}
          </div>
          {shops.length > 1 && (
            <Card className="mt-6">
              <CardContent className="pt-5">
                <ShopSalesTable shops={shops} />
              </CardContent>
            </Card>
          )}
        </>
      )}
    </AdminShell>
  );
}
