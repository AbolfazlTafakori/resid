import { AlertTriangle, ShieldAlert } from 'lucide-react';
import {
  cn,
  formatFailureHintFa,
  formatFailureReasonFa,
  isSpoofRiskReason,
} from '@/lib/format';

export function FailureReasonText({ reason }: { reason: string | null | undefined }) {
  if (!reason) return null;
  const spoofRisk = isSpoofRiskReason(reason);
  return (
    <p
      className={cn(
        'mt-1.5 text-[11px] leading-snug',
        spoofRisk ? 'font-bold text-destructive' : 'text-muted-foreground',
      )}
    >
      {spoofRisk && <ShieldAlert className="me-1 inline h-3.5 w-3.5" aria-hidden="true" />}
      {formatFailureReasonFa(reason)}
    </p>
  );
}

export function FailureNotice({ reason }: { reason: string | null | undefined }) {
  if (!reason) return null;
  const spoofRisk = isSpoofRiskReason(reason);
  const Icon = spoofRisk ? ShieldAlert : AlertTriangle;
  const hint = formatFailureHintFa(reason);
  return (
    <div
      role={spoofRisk ? 'alert' : undefined}
      className={cn(
        'flex flex-wrap items-start justify-between gap-2 rounded-xl border p-3.5 text-xs',
        spoofRisk
          ? 'border-2 border-destructive bg-destructive/10 text-destructive'
          : 'border-amber-300/80 bg-amber-50 text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200',
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-2">
        <Icon className={cn('shrink-0', spoofRisk ? 'h-5 w-5' : 'h-4 w-4')} aria-hidden="true" />
        <div className="space-y-1">
          <p>
            علت عدم تطبیق: <strong>{formatFailureReasonFa(reason)}</strong>
          </p>
          {hint && <p className="leading-relaxed">{hint}</p>}
        </div>
      </div>
      <code dir="ltr" className="rounded bg-black/5 px-1.5 py-0.5 font-mono text-[10px] dark:bg-white/10">
        {reason}
      </code>
    </div>
  );
}
