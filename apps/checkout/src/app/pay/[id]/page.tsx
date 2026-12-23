import { notFound } from 'next/navigation';
import { AmountEntry } from '@/components/amount-entry';
import { fetchPublicPaymentPage } from '@/lib/api';

export const dynamic = 'force-dynamic';

export default async function PaymentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const res = await fetchPublicPaymentPage(id);

  if (!res.ok) {
    if (res.notFound) notFound();
    throw new Error(`Payment page API answered ${res.status}`);
  }

  const page = res.data;
  return (
    <div className="mx-auto w-full max-w-md px-4 py-10">
      <div
        className="border border-border bg-card p-6 shadow-sm"
        style={{ borderRadius: 'var(--brand-radius, 1rem)' }}
      >
        <h1 className="text-lg font-extrabold tracking-tight text-foreground">{page.title}</h1>
        {page.note && (
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground sm:text-sm">
            {page.note}
          </p>
        )}
        <div className="my-5 border-t border-dashed border-border" />
        <AmountEntry page={page} />
      </div>
    </div>
  );
}
