import vm from 'node:vm';
import { AMOUNT_FIRST_BANK_PATTERN, GENERIC_BANK_PATTERN } from '@resid/db/bank-catalog';
import {
  BANK_DIRECTORY,
  bigIntRialToSafeNumber,
  DEFAULT_BANK_APP_PACKAGES,
  MAX_BANK_PATTERN_REGEX_LENGTH,
  MAX_SMS_PARSE_LENGTH,
  normalizeBankText,
  normalizeDigits,
  type Rial,
  toRial,
  type BankPatternFields,
  type ParsedInboundData,
} from '@resid/shared';
import { isSafePattern } from 'redos-detector';
import { readAccountNumber } from './account-number';
import { classifyTransaction, isClawback } from './transaction-classifier';

export const GENERIC_PATTERN_ID = '00000000-0000-4000-8000-000000000001';
export const AMOUNT_FIRST_PATTERN_ID = '00000000-0000-4000-8000-000000000002';
const BUILT_IN_PATTERN_VERSION = 1;

export interface BankPatternCandidate {
  id: string;
  bankCode: string;
  priority: number;
  regex: string;
  fields: BankPatternFields;
  version: number;
}

export interface BankSenderEntry {
  bankCode: string;
  sender: string;
}

export type ParseResult =
  | { ok: true; parsed: ParsedInboundData }
  | { ok: false; reason: string };

interface RegexSafetyResult {
  ok: boolean;
  reason?: string;
}

const REGEX_VALIDATED = new Set<string>();
const REGEX_VM_CONTEXT = vm.createContext({
  regexCache: new Map<string, RegExp>(),
});
const REGEX_VM_SCRIPT = new vm.Script(`
  (() => {
    let re = regexCache.get(pattern);
    if (!re) {
      if (regexCache.size > 500) regexCache.clear();
      re = new RegExp(pattern, 'du');
      regexCache.set(pattern, re);
    }
    const m = re.exec(input);
    return m ? { groups: Array.from(m), spans: Array.from(m.indices) } : null;
  })()
`);

// Warm V8 RegExp/Unicode engine inside the VM context once so first bank check avoids cold-JIT timeout.
(() => {
  (REGEX_VM_CONTEXT as Record<string, unknown>).pattern = '(?<amount>[0-9\\u06F0-\\u06F9]+)';
  (REGEX_VM_CONTEXT as Record<string, unknown>).input = 'بانک ۱۲۳';
  REGEX_VM_SCRIPT.runInContext(REGEX_VM_CONTEXT);
})();

function isQuantifierChar(ch: string | undefined): boolean {
  return ch === '+' || ch === '*';
}

function readBraceQuantifier(regex: string, idx: number): { endIdx: number; unbounded: boolean } | null {
  if (regex[idx] !== '{') return null;
  const close = regex.indexOf('}', idx + 1);
  if (close === -1) return null;
  const inner = regex.slice(idx + 1, close).trim();
  if (!/^\d+(,\d*)?$/.test(inner)) return null;
  return { endIdx: close, unbounded: inner.endsWith(',') };
}

interface GroupFrame {
  quant: boolean;
  alt: boolean;
}

function markTopQuantified(stack: GroupFrame[]): void {
  const top = stack[stack.length - 1];
  if (top) top.quant = true;
}

function markTopAlt(stack: GroupFrame[]): void {
  const top = stack[stack.length - 1];
  if (top) top.alt = true;
}

function handleClosingParen(
  regex: string,
  index: number,
  stack: GroupFrame[],
): { nested: boolean; nextIndex: number } {
  const inner = stack.pop() ?? { quant: false, alt: false };
  const brace = readBraceQuantifier(regex, index + 1);
  const outerUnbounded = isQuantifierChar(regex[index + 1]) || (brace?.unbounded ?? false);
  if ((inner.quant || inner.alt) && outerUnbounded) {
    return { nested: true, nextIndex: index };
  }
  if (inner.quant || outerUnbounded) {
    markTopQuantified(stack);
  }
  return { nested: false, nextIndex: brace ? brace.endIdx : index };
}

interface ScanStepResult {
  advance: number;
  nested: boolean;
  inCharClass: boolean;
}

function scanPatternToken(
  regex: string,
  index: number,
  inCharClass: boolean,
  stack: GroupFrame[],
): ScanStepResult {
  const ch = regex[index];
  if (ch === '\\') return { advance: 2, nested: false, inCharClass };
  if (inCharClass) return { advance: 1, nested: false, inCharClass: ch !== ']' };
  if (ch === '[') return { advance: 1, nested: false, inCharClass: true };
  if (ch === '(') {
    stack.push({ quant: false, alt: false });
    return { advance: 1, nested: false, inCharClass: false };
  }
  if (ch === '|') {
    markTopAlt(stack);
    return { advance: 1, nested: false, inCharClass: false };
  }
  if (ch === ')') {
    const closed = handleClosingParen(regex, index, stack);
    return { advance: closed.nextIndex - index + 1, nested: closed.nested, inCharClass: false };
  }
  const brace = readBraceQuantifier(regex, index);
  if (isQuantifierChar(ch) || brace?.unbounded) {
    markTopQuantified(stack);
  }
  return { advance: brace ? brace.endIdx - index + 1 : 1, nested: false, inCharClass: false };
}

function hasNestedUnboundedQuantifiers(regex: string): boolean {
  const stack: GroupFrame[] = [{ quant: false, alt: false }];
  let inCharClass = false;
  for (let i = 0; i < regex.length; ) {
    const step = scanPatternToken(regex, i, inCharClass, stack);
    if (step.nested) return true;
    inCharClass = step.inCharClass;
    i += step.advance;
  }
  return false;
}

type RegexExecGroups = ReadonlyArray<string | undefined>;
type TextSpan = readonly [start: number, end: number];

interface RegexMatch {
  groups: RegexExecGroups;
  spans: ReadonlyArray<TextSpan | undefined>;
}

function ensureRegexCompiles(pattern: string): boolean {
  if (REGEX_VALIDATED.has(pattern)) return true;
  try {
    new RegExp(pattern, 'u');
    if (REGEX_VALIDATED.size > 500) REGEX_VALIDATED.clear();
    REGEX_VALIDATED.add(pattern);
    return true;
  } catch {
    return false;
  }
}

function execRegexBounded(
  pattern: string,
  input: string,
  timeoutMs = 80,
): { ok: true; match: RegexMatch | null } | { ok: false; reason: 'INVALID_REGEX' | 'REGEX_TIMEOUT' } {
  if (!ensureRegexCompiles(pattern)) {
    return { ok: false, reason: 'INVALID_REGEX' };
  }

  const boundedInput =
    input.length > MAX_SMS_PARSE_LENGTH ? input.slice(0, MAX_SMS_PARSE_LENGTH) : input;
  try {
    (REGEX_VM_CONTEXT as Record<string, unknown>).pattern = pattern;
    (REGEX_VM_CONTEXT as Record<string, unknown>).input = boundedInput;
    const match = REGEX_VM_SCRIPT.runInContext(REGEX_VM_CONTEXT, { timeout: timeoutMs }) as RegexMatch | null;
    return { ok: true, match };
  } catch {
    return { ok: false, reason: 'REGEX_TIMEOUT' };
  }
}

function isRedosDetectorSafe(regex: string): boolean {
  try {
    const normalized = regex.replace(/\(\?<[A-Za-z_$][A-Za-z0-9_$]*>/g, '(');
    const detector = isSafePattern(`^(?:${normalized})`, {
      maxScore: 500,
      maxSteps: 10_000,
      timeout: 120,
    });
    if (detector.safe) return true;
    return detector.error === 'timedOut';
  } catch {
    return true;
  }
}

export function validatePatternSafety(regex: string): RegexSafetyResult {
  if (regex.length === 0 || regex.length > MAX_BANK_PATTERN_REGEX_LENGTH) {
    return { ok: false, reason: `Regex must be 1..${MAX_BANK_PATTERN_REGEX_LENGTH} chars` };
  }
  try {
    new RegExp(regex, 'u');
  } catch (err: unknown) {
    return { ok: false, reason: err instanceof Error ? err.message : 'Regex compilation failed' };
  }
  if (hasNestedUnboundedQuantifiers(regex)) {
    return { ok: false, reason: 'Nested unbounded quantifiers detected (ReDoS risk)' };
  }
  if (!isRedosDetectorSafe(regex)) {
    return { ok: false, reason: 'Catastrophic backtracking (ReDoS) pattern detected' };
  }
  const probes = ['a'.repeat(32) + '!', '0'.repeat(32) + '!', ' '.repeat(32) + '!'];
  for (const probe of probes) {
    const res = execRegexBounded(regex, probe, 500);
    if (!res.ok) {
      return { ok: false, reason: 'Pattern exceeded ReDoS execution time budget during validation' };
    }
  }
  return { ok: true };
}

/** Stored regexes older than the current catalog miss a unit written after a sign: "100,000+ تومان". */
const UNIT_AFTER_SIGN = /^[ \t]*[+-][ \t]*(ریال|تومان|تومن)/u;

function resolveAmountUnit(
  fields: BankPatternFields,
  match: RegexMatch,
  textAfterAmount: string,
): 'rial' | 'toman' {
  if (!fields.unitGroup) return fields.amountUnit;
  const rawUnit = match.groups[fields.unitGroup] ?? UNIT_AFTER_SIGN.exec(textAfterAmount)?.[1];
  const token = rawUnit ? normalizeBankText(rawUnit.trim()) : undefined;
  if (token === 'تومان' || token === 'تومن') return 'toman';
  if (token === 'ریال') return 'rial';
  return fields.amountUnit;
}

function extractCardLast4(fields: BankPatternFields, execResult: RegexExecGroups): string | undefined {
  if (fields.cardLast4Group === undefined) return undefined;
  const raw = execResult[fields.cardLast4Group]?.trim();
  if (!raw) return undefined;
  const digits = normalizeDigits(raw).replace(/\D/g, '').slice(-4);
  return digits.length === 4 ? digits : undefined;
}

const DATE_CONTINUES = /^[/:.-]\d/;
const DATE_PRECEDES = /\d[/:.-]$/;
const MAX_DATE_PART_DIGITS = 4;
const BALANCE_CAPTION =
  /(?:مانده|موجودی)(?:[ \t\u200C]*(?:حساب|کارت|سپرده|بستانکار|قابل[ \t\u200C]*برداشت))*[\s:+-]*$/u;
const BALANCE_CAPTION_REACH = 60;

/** Guards stored regexes that captured a date/time part or the balance instead of the amount. */
function checkAmountPosition(input: string, [start, end]: TextSpan): string | null {
  const captured = input.slice(start, end);
  const before = input.slice(Math.max(0, start - BALANCE_CAPTION_REACH), start);
  const isShort = captured.replace(/\D/g, '').length <= MAX_DATE_PART_DIGITS;
  if (isShort && (DATE_CONTINUES.test(input.slice(end)) || DATE_PRECEDES.test(before))) {
    return 'AMOUNT_LOOKS_LIKE_DATE';
  }
  return BALANCE_CAPTION.test(before) ? 'AMOUNT_GROUP_EMPTY' : null;
}

/**
 * Fail-closed on ambiguous spacing: a bare space/tab may only join valid 3-digit thousand groups
 * (e.g. "۱۵ ۰۳۲"). Anything else risks merging two unrelated numbers into one inflated amount
 * ("10 143000"), so it goes to manual review instead of being guessed.
 */
function hasAmbiguousSpacing(rawAmountText: string): boolean {
  if (!/[ \t]/.test(rawAmountText)) return false;
  const [first, ...rest] = normalizeDigits(rawAmountText)
    .replace(/[,٬،]/g, '')
    .trim()
    .split(/[ \t]+/);
  return !/^\d{1,3}$/.test(first ?? '') || !rest.every((group) => /^\d{3}$/.test(group));
}

/**
 * A captured unit that is neither ریال nor تومان/تومن means the 10x scaling cannot be trusted, so
 * the bank default must not silently apply.
 */
function hasUnknownUnit(fields: BankPatternFields, execResult: RegexExecGroups): boolean {
  if (!fields.unitGroup) return false;
  const token = execResult[fields.unitGroup]?.trim();
  return !!token && !['ریال', 'تومان', 'تومن'].includes(normalizeBankText(token));
}

type AmountResult =
  | { ok: true; amountRial: number; rawAmountText: string; amountUnit: 'rial' | 'toman' }
  | { ok: false; reason: string };

function readAmount(fields: BankPatternFields, match: RegexMatch, input: string): AmountResult {
  const rawAmountText = match.groups[fields.amountGroup]?.trim();
  const amountSpan = match.spans[fields.amountGroup];
  if (!rawAmountText || !amountSpan) return { ok: false, reason: 'AMOUNT_GROUP_EMPTY' };
  const positionError = checkAmountPosition(input, amountSpan);
  if (positionError) return { ok: false, reason: positionError };
  if (hasAmbiguousSpacing(rawAmountText)) return { ok: false, reason: 'AMBIGUOUS_AMOUNT_SPACING' };

  const numericDigits = normalizeDigits(rawAmountText).replace(/[,٬،\u200c\s_]+/g, '');
  if (!/^\d+$/.test(numericDigits)) return { ok: false, reason: 'AMOUNT_NOT_INTEGER' };
  const rawAmount: Rial = toRial(numericDigits);
  if (rawAmount <= 0n) return { ok: false, reason: 'AMOUNT_NOT_POSITIVE' };
  if (hasUnknownUnit(fields, match.groups)) return { ok: false, reason: 'AMBIGUOUS_AMOUNT_UNIT' };

  const amountUnit = resolveAmountUnit(fields, match, input.slice(amountSpan[1]));
  const amountRialBig: Rial = amountUnit === 'toman' ? toRial(rawAmount * 10n) : rawAmount;
  return { ok: true, amountRial: bigIntRialToSafeNumber(amountRialBig), rawAmountText, amountUnit };
}

function buildParsedResult(
  pattern: BankPatternCandidate,
  match: RegexMatch,
  input: string,
): ParseResult {
  const { fields } = pattern;
  const amount = readAmount(fields, match, input);
  if (!amount.ok) return amount;

  const cardLast4 = extractCardLast4(fields, match.groups);
  const accountNumber = readAccountNumber(input);
  const reference =
    fields.refGroup !== undefined ? match.groups[fields.refGroup]?.trim() : undefined;

  return {
    ok: true,
    parsed: {
      bankCode: pattern.bankCode,
      patternId: pattern.id,
      patternVersion: pattern.version,
      amountRial: amount.amountRial,
      ...(cardLast4 ? { cardLast4 } : {}),
      ...(accountNumber ? { accountNumber } : {}),
      ...(reference ? { reference } : {}),
      rawAmountText: amount.rawAmountText,
      amountUnit: amount.amountUnit,
    },
  };
}

/**
 * True when the message carries a reversal/failure/cancellation marker. Used by the ingest layer
 * to detect a bounce of an ALREADY-paid order (deposit that is clawed back moments later).
 * Pending or blocked money is deliberately excluded: nothing has been taken back yet.
 */
export function isReversalMessage(body: string): boolean {
  return isClawback(normalizeBankText(body));
}

interface PatternQuery {
  body: string;
  sender?: string;
  /** Android package that posted the notification; absent for SMS. */
  packageName?: string;
  preferredBankCode?: string;
  patterns: BankPatternCandidate[];
  senders: BankSenderEntry[];
}

function findSenderBankCodes(sender: string | undefined, senders: BankSenderEntry[]): Set<string> {
  const wanted = sender?.trim().toLowerCase();
  if (!wanted) return new Set();
  return new Set(
    senders.filter((entry) => entry.sender.toLowerCase() === wanted).map((entry) => entry.bankCode),
  );
}

function findAppBankCode(packageName: string | undefined): string | undefined {
  if (!packageName) return undefined;
  return (
    BANK_DIRECTORY.find((bank) => bank.androidPackage === packageName)?.bankCode ??
    DEFAULT_BANK_APP_PACKAGES.find((app) => app.packageName === packageName)?.bankCode
  );
}

/** Banks this message can come from, judged by who delivered it rather than by its text. */
function findOriginBankCodes(query: PatternQuery): Set<string> {
  const appBankCode = findAppBankCode(query.packageName);
  return appBankCode ? new Set([appBankCode]) : findSenderBankCodes(query.sender, query.senders);
}

function prioritizePatterns(
  query: PatternQuery,
  senderBankCodes: ReadonlySet<string>,
): BankPatternCandidate[] {
  const score = (pattern: BankPatternCandidate): number =>
    (senderBankCodes.has(pattern.bankCode) ? 0 : 2) +
    (query.preferredBankCode && pattern.bankCode === query.preferredBankCode ? 0 : 1);
  return [...query.patterns].sort(
    (a, b) => score(a) - score(b) || a.priority - b.priority || b.version - a.version,
  );
}

/**
 * A sender registered to exactly one bank is better evidence of the bank than a pattern of another
 * bank that matched through a header-less or shared header.
 */
function attributeBank(matchedBankCode: string, senderBankCodes: ReadonlySet<string>): string {
  const [only] = senderBankCodes;
  return senderBankCodes.size === 1 && only ? only : matchedBankCode;
}

function builtInPatternsFor(
  senderBankCodes: ReadonlySet<string>,
  preferredBankCode: string | undefined,
): BankPatternCandidate[] {
  const [first] = senderBankCodes;
  const preferred =
    preferredBankCode && senderBankCodes.has(preferredBankCode) ? preferredBankCode : undefined;
  const bankCode = preferred ?? (senderBankCodes.size === 1 ? first : undefined);
  if (!bankCode) return [];
  const shared = {
    bankCode,
    priority: Number.MAX_SAFE_INTEGER,
    version: BUILT_IN_PATTERN_VERSION,
  };
  return [
    { ...shared, id: GENERIC_PATTERN_ID, ...GENERIC_BANK_PATTERN },
    { ...shared, id: AMOUNT_FIRST_PATTERN_ID, ...AMOUNT_FIRST_BANK_PATTERN },
  ];
}

function regexTimeoutMs(regex: string): number {
  return hasNestedUnboundedQuantifiers(regex) ? 50 : 500;
}

function matchPattern(pattern: BankPatternCandidate, normalizedBody: string): ParseResult {
  const execRes = execRegexBounded(
    pattern.regex,
    normalizedBody,
    regexTimeoutMs(pattern.regex),
  );
  if (!execRes.ok) return { ok: false, reason: execRes.reason };
  if (!execRes.match) return { ok: false, reason: 'REGEX_NO_MATCH' };
  return buildParsedResult(pattern, execRes.match, normalizedBody);
}

export type ReversalResult =
  | {
      ok: true;
      amountRial: number;
      cardLast4?: string;
      accountNumber?: string;
      bankCode: string;
    }
  | { ok: false };

/**
 * Extracts the amount (and card last-4 when present) from a reversal/failure message by running
 * the bank patterns WITHOUT the credit/debit gate, so a "واریز ناموفق/برگشت مبلغ X" can be linked
 * back to the paid order it reverses. Returns ok:false when the body is not a reversal or no
 * pattern yields a trustworthy amount.
 */
export function extractReversalDetails(params: PatternQuery): ReversalResult {
  if (!isReversalMessage(params.body)) return { ok: false };
  const normalizedBody = normalizeBankText(params.body);
  const senderBankCodes = findOriginBankCodes(params);
  const candidates = prioritizePatterns(params, senderBankCodes);
  const builtIn = builtInPatternsFor(senderBankCodes, params.preferredBankCode);

  for (const pattern of [...candidates, ...builtIn]) {
    const built = matchPattern(pattern, normalizedBody);
    if (built.ok) {
      return {
        ok: true,
        amountRial: built.parsed.amountRial,
        bankCode: attributeBank(built.parsed.bankCode, senderBankCodes),
        ...(built.parsed.cardLast4 ? { cardLast4: built.parsed.cardLast4 } : {}),
        ...(built.parsed.accountNumber ? { accountNumber: built.parsed.accountNumber } : {}),
      };
    }
  }
  return { ok: false };
}

export function parseSinglePattern(params: {
  pattern: BankPatternCandidate;
  normalizedBody: string;
}): ParseResult {
  const { kind, reason } = classifyTransaction(params.normalizedBody, params.pattern.fields);
  if (reason) return { ok: false, reason };

  const result = matchPattern(params.pattern, params.normalizedBody);
  return result.ok ? { ok: true, parsed: { ...result.parsed, transactionKind: kind } } : result;
}

/**
 * Which rejection to report when nothing parses: a genuine "do not credit" reason must never be
 * masked by a parsing problem. Unranked reasons collapse into NO_PATTERN_MATCHED.
 */
const REASON_PRIORITY: Readonly<Record<string, number>> = {
  REVERSAL_OR_FAILED_MESSAGE: 6,
  OTP_MESSAGE: 5,
  PENDING_OR_BLOCKED_MESSAGE: 4,
  DEBIT_OR_NON_CREDIT_MESSAGE: 3,
  AMBIGUOUS_AMOUNT_SPACING: 2,
  AMBIGUOUS_AMOUNT_UNIT: 2,
  AMOUNT_LOOKS_LIKE_DATE: 1,
};

function rankReason(reason: string): number {
  return REASON_PRIORITY[reason] ?? 0;
}

export function parseBankMessage(params: PatternQuery): ParseResult {
  const normalizedBody = normalizeBankText(params.body);
  const senderBankCodes = findOriginBankCodes(params);

  let rejectionReason: string | null = null;
  let bestRank = 0;
  for (const pattern of prioritizePatterns(params, senderBankCodes)) {
    const res = parseSinglePattern({ pattern, normalizedBody });
    if (res.ok) {
      const bankCode = attributeBank(res.parsed.bankCode, senderBankCodes);
      return { ok: true, parsed: { ...res.parsed, bankCode } };
    }
    if (rankReason(res.reason) > bestRank) {
      bestRank = rankReason(res.reason);
      rejectionReason = res.reason;
    }
  }
  // Stored regexes older than the current catalog stop at a leading date; the built-in ones skip it.
  const builtInMayHelp = !rejectionReason || rejectionReason === 'AMOUNT_LOOKS_LIKE_DATE';
  const builtIn = builtInMayHelp
    ? builtInPatternsFor(senderBankCodes, params.preferredBankCode)
    : [];
  for (const pattern of builtIn) {
    const res = parseSinglePattern({ pattern, normalizedBody });
    if (res.ok || rankReason(res.reason) > 0) return res;
  }
  return { ok: false, reason: rejectionReason ?? 'NO_PATTERN_MATCHED' };
}
