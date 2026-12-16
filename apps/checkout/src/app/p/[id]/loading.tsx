export default function CheckoutLoading() {
  return (
    <main className="mx-auto w-full max-w-[436px] px-4 py-6">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="h-11 w-11 rounded-xl bg-muted motion-safe:animate-pulse" />
          <div className="space-y-1.5">
            <div className="h-3.5 w-28 rounded bg-muted motion-safe:animate-pulse" />
            <div className="h-2.5 w-40 rounded bg-muted motion-safe:animate-pulse" />
          </div>
        </div>
        <div className="h-10 w-11 rounded-xl bg-muted motion-safe:animate-pulse" />
      </div>

      <div className="rounded-2xl border bg-card p-5 shadow-sm">
        <div className="h-40 rounded-2xl bg-muted/70 motion-safe:animate-pulse" />
        <div className="mt-4 h-24 rounded-xl bg-muted/50 motion-safe:animate-pulse" />
        <div className="mt-4 h-12 rounded-xl bg-muted motion-safe:animate-pulse" />
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <div className="h-11 rounded-xl bg-muted/80 motion-safe:animate-pulse" />
          <div className="h-11 rounded-xl bg-muted/80 motion-safe:animate-pulse" />
        </div>
        <div className="mt-2.5 h-11 rounded-xl bg-muted/60 motion-safe:animate-pulse" />
      </div>
    </main>
  );
}
