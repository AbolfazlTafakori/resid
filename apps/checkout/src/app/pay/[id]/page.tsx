import { LockKeyhole, Store } from 'lucide-react';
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
    <main
      className="grid min-h-screen min-h-[100svh] place-items-center px-3 py-6 sm:py-10"
      style={{
        background:
          'radial-gradient(ellipse at 50% 40%, hsl(var(--primary) / .12), transparent 68%)',
      }}
    >
      <section className="w-full min-w-0 max-w-[460px] overflow-hidden rounded-[26px] border bg-card shadow-[0_24px_70px_-20px_rgba(4,36,39,0.28)] dark:shadow-black/40">
        <header className="relative isolate overflow-hidden bg-gradient-to-br from-[#047962] via-[#086153] to-[#073c3b] px-6 py-6 text-center text-white">
          <svg
            aria-hidden="true"
            className="absolute inset-0 -z-10 h-full w-full text-emerald-200/25"
            viewBox="0 0 460 144"
            preserveAspectRatio="none"
            fill="none"
            stroke="currentColor"
            strokeWidth="0.8"
          >
            {Array.from({ length: 22 }, (_, i) => (
              <path
                key={i}
                d={`M-12 ${8 + i * 6} C100 ${-28 + i * 6} 80 ${144 + i * 3} 210 ${160 + i * 3} M270 ${-30 - i * 3} C365 ${15 - i * 4} 370 ${180 - i * 7} 480 ${123 - i * 5}`}
              />
            ))}
          </svg>
          <div className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl border border-white/25 bg-white/15 shadow-sm">
            <Store size={25} aria-hidden="true" />
          </div>
          <p className="text-xs text-emerald-100">پرداخت به</p>
          <h1 className="mt-1 break-words text-xl font-extrabold">{page.title}</h1>
        </header>
        <div className="px-5 py-5 sm:px-7 sm:py-6">
          {page.note && (
            <p className="mb-5 break-words text-center text-xs leading-6 text-muted-foreground">
              {page.note}
            </p>
          )}
          <AmountEntry page={page} />
          <div className="mt-5 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
            <LockKeyhole size={13} aria-hidden="true" />
            درگاه پرداخت TazhadPAY
          </div>
        </div>
      </section>
    </main>
  );
}
