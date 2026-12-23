'use client';

import { useQuery } from '@tanstack/react-query';
import { MerchantShell } from '@/components/merchant-shell';
import { ReportAccess } from '@/components/report-access';
import { type ShopSales, ShopSalesCard, useSalesPeriod } from '@/components/sales-report';
import { CardGridSkeleton } from '@/components/ui/skeleton';
import { merchantBffFetch } from '@/lib/api-client';

export default function PanelSalesPage() {
  const period = useSalesPeriod();
  const query = useQuery({
    queryKey: ['merchant-portal', 'sales', period.query],
    queryFn: () => merchantBffFetch<{ shop: ShopSales }>(`sales?${period.query}`),
  });

  return (
    <MerchantShell title="فروش و حسابداری" subtitle="فروش فروشگاه شما و گوشی‌هایی که آن را می‌بینند">
      {period.picker}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        {query.isLoading && <CardGridSkeleton count={1} />}
        {query.isError && <p className="text-sm text-destructive">{query.error.message}</p>}
        {query.data && <ShopSalesCard shop={query.data.shop} />}
        <ReportAccess fetcher={merchantBffFetch} path="report-viewers" />
      </div>
    </MerchantShell>
  );
}
