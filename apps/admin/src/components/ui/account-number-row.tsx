'use client';

import { Check, Pencil } from 'lucide-react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { normalizeInputDigits } from '@/lib/format';

export const ACCOUNT_NUMBER_HINT =
  'همان شماره‌ای که جلوی «حساب» در پیامک بانک می‌آید؛ واریز هر حساب با آن جدا می‌شود.';

export function cleanAccountNumber(input: string): string {
  return normalizeInputDigits(input).replace(/\D/g, '');
}

export function AccountNumberRow({
  accountNumber,
  onSave,
  readOnly = false,
}: {
  accountNumber: string | null;
  onSave: (accountNumber: string | null) => Promise<unknown>;
  readOnly?: boolean;
}) {
  const [draft, setDraft] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  async function save(value: string) {
    setSaving(true);
    try {
      await onSave(cleanAccountNumber(value) || null);
      setDraft(null);
    } catch {
      // The caller's mutation has already shown the error; keep the draft for another try.
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/35 px-2.5 py-2">
      <span className="shrink-0 text-[11px] font-medium text-muted-foreground">شماره حساب</span>
      {draft === null ? (
        <div className="flex min-w-0 items-center gap-1">
          <span dir="ltr" className="truncate font-mono text-[11px] font-medium text-foreground">
            {accountNumber ?? 'ثبت نشده'}
          </span>
          {!readOnly && (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-6 w-6 shrink-0"
              aria-label="ویرایش شماره حساب"
              title={ACCOUNT_NUMBER_HINT}
              onClick={() => setDraft(accountNumber ?? '')}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          )}
        </div>
      ) : (
        <form
          className="flex min-w-0 items-center gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            void save(draft);
          }}
        >
          <Input
            autoFocus
            dir="ltr"
            inputMode="numeric"
            aria-label="شماره حساب"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="h-7 min-w-0 font-mono text-[11px]"
          />
          <Button type="submit" size="icon" variant="ghost" className="h-7 w-7 shrink-0" disabled={saving} aria-label="ذخیره شماره حساب">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </form>
      )}
    </div>
  );
}
