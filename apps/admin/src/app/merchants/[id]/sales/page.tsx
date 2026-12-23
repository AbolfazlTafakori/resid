'use client';

import { useQuery } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { AdminShell } from '@/components/admin-shell';
import { MerchantTabs } from '@/components/merchant-tabs';
import { ReportAccess } from '@/components/report-access';
import { type ShopSales, ShopSalesCard, useSalesPeriod } from '@/components/sales-report';
import { CardGridSkeleton } from '@/components/ui/skeleton';
import { bffFetch } from '@/lib/api-client';

export default function MerchantSalesPage() {
  const { id } = useParams<{ id: string }>();
  const period = useSalesPeriod();
  const query = useQuery({
    queryKey: ['sales', id, period.query],
    queryFn: () => bffFetch<{ shops: ShopSales[] }>(`sales?merchant_id=${id}&${period.query}`),
  });
  const shop = query.data?.shops[0];

  return (
    <AdminShell title="فروش و حسابداری" subtitle="فقط فروش همین فروشگاه">
      <MerchantTabs merchantId={id} />
      {period.picker}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        {query.isLoading && <CardGridSkeleton count={1} />}
        {query.isError && <p className="text-sm text-destructive">{query.error.message}</p>}
        {shop && <ShopSalesCard shop={shop} />}
        <ReportAccess fetcher={bffFetch} path={`merchants/${id}/report-viewers`} />
      </div>
    </AdminShell>
  );
}
