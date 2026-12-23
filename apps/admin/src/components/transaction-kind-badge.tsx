import { findTransactionKind } from '@resid/shared';
import { Badge } from '@/components/ui/badge';
import { TRANSACTION_POLICY_BADGE, TRANSACTION_POLICY_FA } from '@/lib/format';

/** Renders nothing for messages parsed before kinds were recorded. */
export function TransactionKindBadge({
  kind,
  className,
}: {
  kind: string | undefined;
  className?: string;
}) {
  const spec = findTransactionKind(kind);
  if (!spec) return null;
  return (
    <Badge
      variant={TRANSACTION_POLICY_BADGE[spec.policy]}
      title={TRANSACTION_POLICY_FA[spec.policy]}
      className={className}
    >
      {spec.labelFa}
    </Badge>
  );
}
