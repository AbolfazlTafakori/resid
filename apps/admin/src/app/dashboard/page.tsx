import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query';
import { DashboardClient } from '@/components/dashboard-client';
import { fetchAdminServerJson } from '@/lib/bff-server';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const queryClient = new QueryClient();

  const [me, summary] = await Promise.all([
    fetchAdminServerJson('auth/me'),
    fetchAdminServerJson('orders/summary'),
  ]);
  if (me !== null) queryClient.setQueryData(['auth', 'me'], me);
  if (summary !== null) queryClient.setQueryData(['orders', 'summary', ''], summary);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <DashboardClient />
    </HydrationBoundary>
  );
}
