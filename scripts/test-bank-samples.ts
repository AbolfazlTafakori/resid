import { BANK_CATALOG } from '@resid/db/bank-catalog';
import {
  type BankPatternCandidate,
  type BankSenderEntry,
  parseBankMessage,
} from '../apps/api/src/modules/bank-patterns/bank-parser.js';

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

function parseCliArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  return undefined;
}

const adHocBody = parseCliArg('--body');
const adHocSender = parseCliArg('--sender');

if (adHocBody) {
  const res = parseBankMessage({
    body: adHocBody,
    sender: adHocSender,
    patterns,
    senders,
  });
  console.log(JSON.stringify(res, null, 2));
  process.exit(res.ok ? 0 : 1);
}

console.log('| Bank | Name | Samples | Pass | Debit Guard | Pattern Verified? | Senders |');
console.log('| --- | --- | :---: | :---: | :---: | :---: | --- |');

let totalSamples = 0;
let totalPassed = 0;
let failures = 0;

for (const entry of BANK_CATALOG) {
  let passCount = 0;
  for (const sample of entry.samples) {
    totalSamples++;
    const res = parseBankMessage({
      body: sample.body,
      sender: sample.sender,
      patterns,
      senders,
    });
    const ok =
      res.ok &&
      res.parsed.bankCode === entry.bankCode &&
      res.parsed.amountRial === sample.expectedAmountRial &&
      (!sample.expectedCardLast4 || res.parsed.cardLast4 === sample.expectedCardLast4) &&
      (!sample.expectedRef || res.parsed.reference === sample.expectedRef);
    if (ok) {
      passCount++;
      totalPassed++;
    } else {
      failures++;
      console.error(`FAILED [${entry.bankCode}] "${sample.label}":`, res);
    }
  }

  const debitRes = parseBankMessage({
    body: entry.debitSample.body,
    sender: entry.debitSample.sender,
    preferredBankCode: entry.bankCode,
    patterns,
    senders,
  });
  const debitBlocked = !debitRes.ok;
  if (!debitBlocked) {
    failures++;
    console.error(`DEBIT NOT BLOCKED [${entry.bankCode}]`);
  }

  console.log(
    `| ${entry.bankCode} | ${entry.bankNameFa} | ${entry.samples.length} | ${passCount}/${entry.samples.length} | ${debitBlocked ? 'PASS' : 'FAIL'} | ${entry.verifiedBySample ? 'verified-by-sample' : 'assumed'} | ${entry.senderVerified ? entry.senders.join(', ') : `TODO_VERIFY (${entry.senders.join(', ')})`} |`,
  );
}

console.log(`\nTotal banks: ${BANK_CATALOG.length} | Total credit samples passed: ${totalPassed}/${totalSamples}`);
if (failures > 0) {
  process.exit(1);
}
