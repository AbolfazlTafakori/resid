import { BANK_CATALOG } from '@resid/db/bank-catalog';
import { describe, expect, it } from 'vitest';
import {
  type BankPatternCandidate,
  type BankSenderEntry,
  parseBankMessage,
} from '../../src/modules/bank-patterns/bank-parser';

describe('Workstream C1–C3 — 20 Iranian Banks Pattern & Normalization Coverage', () => {
  const patterns: BankPatternCandidate[] = BANK_CATALOG.map((entry, idx) => ({
    id: `00000000-0000-4000-8000-${String(idx + 1).padStart(12, '0')}`,
    bankCode: entry.bankCode,
    priority: entry.priority,
    regex: entry.regex,
    fields: entry.fields,
    version: 1,
  }));

  const senders: BankSenderEntry[] = BANK_CATALOG.flatMap((entry) =>
    entry.senders.map((sender) => ({ bankCode: entry.bankCode, sender })),
  );

  it('covers at least 18 banks and at least 3 positive SMS samples per bank', () => {
    expect(BANK_CATALOG.length).toBeGreaterThanOrEqual(18);
    for (const entry of BANK_CATALOG) {
      expect(entry.samples.length).toBeGreaterThanOrEqual(3);
    }
  });

  it.each(BANK_CATALOG)(
    'parses all credit samples (ریال/تومان, Persian/Arabic digits, separators, card_last4, ref) and blocks debit for $bankCode',
    (entry) => {
      for (const sample of entry.samples) {
        const result = parseBankMessage({
          body: sample.body,
          sender: sample.sender,
          patterns,
          senders,
        });
        expect(
          result.ok,
          `${entry.bankCode} / ${sample.label}: ${result.ok ? '' : result.reason}`,
        ).toBe(true);
        if (result.ok) {
          expect(result.parsed.bankCode).toBe(entry.bankCode);
          expect(result.parsed.amountRial).toBe(sample.expectedAmountRial);
          if (sample.expectedCardLast4) {
            expect(result.parsed.cardLast4).toBe(sample.expectedCardLast4);
          }
          if (sample.expectedRef) {
            expect(result.parsed.reference).toBe(sample.expectedRef);
          }
        }
      }

      const debitRes = parseBankMessage({
        body: entry.debitSample.body,
        sender: entry.debitSample.sender,
        preferredBankCode: entry.bankCode,
        patterns,
        senders,
      });
      expect(debitRes.ok, `${entry.bankCode} debit must NOT match`).toBe(false);
    },
  );
});
