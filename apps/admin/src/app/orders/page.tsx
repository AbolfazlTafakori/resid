import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query';
import { OrdersClient } from '@/components/orders-client';
import { fetchAdminServerJson } from '@/lib/bff-server';

export const dynamic = 'force-dynamic';

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; search?: string }>;
}) {
  const params = await searchParams;
  const status = params.status ?? '';
  const search = params.search ?? '';
  const qs = new URLSearchParams({ page: '1', limit: '25' });
  if (status) qs.set('status', status);
  if (search) qs.set('search', search);

  const queryClient = new QueryClient();
  const [me, summary, orders] = await Promise.all([
    fetchAdminServerJson('auth/me'),
    fetchAdminServerJson('orders/summary'),
    fetchAdminServerJson(`orders?${qs.toString()}`),
  ]);
  if (me !== null) queryClient.setQueryData(['auth', 'me'], me);
  if (summary !== null) queryClient.setQueryData(['orders', 'summary', ''], summary);
  if (orders !== null) {
    queryClient.setQueryData(
      ['orders', '', 1, 25, status, search, '', '', '', undefined, undefined],
      orders,
    );
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <OrdersClient />
    </HydrationBoundary>
  );
}
