import { TRANSACTION_KIND_CODES, TRANSACTION_KINDS } from '@resid/shared';
import { ChevronDown } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { TRANSACTION_POLICY_BADGE, TRANSACTION_POLICY_FA } from '@/lib/format';

export function TransactionKindsTable() {
  return (
    <Card className="mt-6">
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-xl p-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span>انواع تراکنش و قانون تأیید</span>
          <ChevronDown
            className="h-4 w-4 text-muted-foreground transition group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="px-4 pb-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>نوع</TableHead>
                <TableHead>توضیح</TableHead>
                <TableHead>قانون تأیید</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {TRANSACTION_KIND_CODES.map((code) => {
                const spec = TRANSACTION_KINDS[code];
                return (
                  <TableRow key={code}>
                    <TableCell className="text-xs font-semibold">{spec.labelFa}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {spec.descriptionFa}
                    </TableCell>
                    <TableCell>
                      <Badge variant={TRANSACTION_POLICY_BADGE[spec.policy]}>
                        {TRANSACTION_POLICY_FA[spec.policy]}
                      </Badge>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </details>
    </Card>
  );
}
