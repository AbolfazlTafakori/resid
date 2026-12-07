import { redirect } from 'next/navigation';
import { fetchAdminServerJson } from '@/lib/bff-server';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const me = await fetchAdminServerJson<{ user?: { role?: 'owner' | 'merchant' } }>('auth/me');
  if (!me?.user) {
    redirect('/login');
  }
  redirect(me.user.role === 'merchant' ? '/panel' : '/dashboard');
}
