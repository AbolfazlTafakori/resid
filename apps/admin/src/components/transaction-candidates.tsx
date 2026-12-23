import { Sparkles } from 'lucide-react';
import {
  cn,
  formatAmountDiffFa,
  formatToman,
  isConfirmableOrderStatus,
  ORDER_STATUS_FA,
} from '@/lib/format';

export interface CandidateOrder {
  id: string;
  merchant_order_ref: string;
  merchant_name?: string;
  total_amount_rial: number;
  status?: string;
  amount_diff_rial?: number | null;
}

export function CandidateOrderPicker({
  candidates,
  selectedId,
  onSelect,
}: {
  candidates: CandidateOrder[] | undefined;
  selectedId: string;
  onSelect: (orderId: string) => void;
}) {
  if (!candidates?.length) return null;
  const severalShops = new Set(candidates.map((candidate) => candidate.merchant_name)).size > 1;
  return (
    <div className="rounded-lg border border-primary/30 bg-accent/30 p-3.5">
      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-primary">
        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
        <span>سفارش‌های پیشنهادی</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {candidates.map((candidate) => {
          const diff = formatAmountDiffFa(candidate.amount_diff_rial);
          return (
            <button
              key={candidate.id}
              type="button"
              disabled={!isConfirmableOrderStatus(candidate.status)}
              aria-pressed={selectedId === candidate.id}
              onClick={() => onSelect(candidate.id)}
              className={cn(
                'flex flex-wrap items-center gap-2 rounded-md border px-3 py-1.5 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-60',
                selectedId === candidate.id
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card enabled:hover:bg-muted',
              )}
            >
              <span dir="ltr" className="font-mono font-semibold">
                {candidate.merchant_order_ref}
              </span>
              <span className="tabular-nums">({formatToman(candidate.total_amount_rial)})</span>
              {severalShops && <span className="text-[10px]">{candidate.merchant_name}</span>}
              {candidate.status && (
                <span className="rounded border border-current px-1.5 text-[10px]">
                  {ORDER_STATUS_FA[candidate.status] ?? candidate.status}
                </span>
              )}
              {diff && <span className="text-[10px] font-semibold tabular-nums">{diff}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
