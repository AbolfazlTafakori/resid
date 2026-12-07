export default function CheckoutLoading() {
  return (
    <main className="mx-auto w-full max-w-[420px] px-4 py-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="h-10 w-10 rounded-xl bg-muted" />
          <div className="space-y-1.5">
            <div className="h-3.5 w-28 rounded bg-muted" />
            <div className="h-2.5 w-40 rounded bg-muted" />
          </div>
        </div>
        <div className="h-11 w-11 rounded-xl bg-muted" />
      </div>

      <div className="h-[460px] rounded-2xl border bg-card p-4 shadow-sm">
        <div className="flex justify-between">
          <div className="h-8 w-28 rounded bg-muted" />
          <div className="h-7 w-28 rounded-full bg-muted" />
        </div>
        <div className="mt-4 h-20 rounded-xl bg-muted/60" />
        <div className="mx-auto mt-5 h-12 w-44 rounded bg-muted/60" />
        <div className="mt-6 grid grid-cols-3 gap-2">
          <div className="h-11 rounded-xl bg-muted" />
          <div className="h-11 rounded-xl bg-muted" />
          <div className="h-11 rounded-xl bg-muted" />
        </div>
        <div className="mt-3 h-11 rounded-xl bg-muted/70" />
      </div>
    </main>
  );
}
