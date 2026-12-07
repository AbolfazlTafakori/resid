import vm from 'node:vm';
import {
  bigIntRialToSafeNumber,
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
      re = new RegExp(pattern, 'u');
      regexCache.set(pattern, re);
    }
    const m = re.exec(input);
    return m ? Array.from(m) : null;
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
): { ok: true; match: RegexExecGroups | null } | { ok: false; reason: 'INVALID_REGEX' | 'REGEX_TIMEOUT' } {
  if (!ensureRegexCompiles(pattern)) {
    return { ok: false, reason: 'INVALID_REGEX' };
  }

  const boundedInput =
    input.length > MAX_SMS_PARSE_LENGTH ? input.slice(0, MAX_SMS_PARSE_LENGTH) : input;
  try {
    (REGEX_VM_CONTEXT as Record<string, unknown>).pattern = pattern;
    (REGEX_VM_CONTEXT as Record<string, unknown>).input = boundedInput;
    const match = REGEX_VM_SCRIPT.runInContext(REGEX_VM_CONTEXT, { timeout: timeoutMs }) as RegexExecGroups | null;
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

function checkCreditDebitKeywords(fields: BankPatternFields, normalizedBody: string): string | null {
  const hasDebit = (fields.debitKeywords ?? []).some((kw) =>
    normalizedBody.includes(normalizeBankText(kw)),
  );
  if (hasDebit) return 'DEBIT_OR_NON_CREDIT_MESSAGE';

  const creditList = fields.creditKeywords ?? [];
  if (creditList.length > 0 && !creditList.some((kw) => normalizedBody.includes(normalizeBankText(kw)))) {
    return 'MISSING_CREDIT_KEYWORD';
  }
  return null;
}

function resolveAmountUnit(fields: BankPatternFields, execResult: RegexExecGroups): 'rial' | 'toman' {
  if (!fields.unitGroup) return fields.amountUnit;
  const rawUnit = execResult[fields.unitGroup];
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

function buildParsedResult(
  pattern: BankPatternCandidate,
  execResult: RegexExecGroups,
): ParseResult {
  const { fields } = pattern;
  const rawAmountText = execResult[fields.amountGroup]?.trim();
  if (!rawAmountText) return { ok: false, reason: 'AMOUNT_GROUP_EMPTY' };

  const numericDigits = normalizeDigits(rawAmountText).replace(/[,٬،\u200c\s_]+/g, '');
  if (!/^\d+$/.test(numericDigits)) return { ok: false, reason: 'AMOUNT_NOT_INTEGER' };

  const rawAmount: Rial = toRial(numericDigits);
  if (rawAmount <= 0n) return { ok: false, reason: 'AMOUNT_NOT_POSITIVE' };

  const effectiveUnit = resolveAmountUnit(fields, execResult);
  const amountRialBig: Rial = effectiveUnit === 'toman' ? toRial(rawAmount * 10n) : rawAmount;
  const amountRial = bigIntRialToSafeNumber(amountRialBig);
  const cardLast4 = extractCardLast4(fields, execResult);
  const reference =
    fields.refGroup !== undefined ? execResult[fields.refGroup]?.trim() : undefined;

  return {
    ok: true,
    parsed: {
      bankCode: pattern.bankCode,
      patternId: pattern.id,
      patternVersion: pattern.version,
      amountRial,
      ...(cardLast4 ? { cardLast4 } : {}),
      ...(reference ? { reference } : {}),
      rawAmountText,
      amountUnit: effectiveUnit,
    },
  };
}

export function parseSinglePattern(params: {
  pattern: BankPatternCandidate;
  normalizedBody: string;
}): ParseResult {
  const kwError = checkCreditDebitKeywords(params.pattern.fields, params.normalizedBody);
  if (kwError) {
    return { ok: false, reason: kwError };
  }

  const timeoutMs = hasNestedUnboundedQuantifiers(params.pattern.regex) ? 50 : 500;
  const execRes = execRegexBounded(params.pattern.regex, params.normalizedBody, timeoutMs);
  if (!execRes.ok) {
    return { ok: false, reason: execRes.reason };
  }
  if (!execRes.match) {
    return { ok: false, reason: 'REGEX_NO_MATCH' };
  }
  return buildParsedResult(params.pattern, execRes.match);
}

export function parseBankMessage(params: {
  body: string;
  sender?: string;
  preferredBankCode?: string;
  patterns: BankPatternCandidate[];
  senders: BankSenderEntry[];
}): ParseResult {
  const normalizedBody = normalizeBankText(params.body);

  const senderBankCodes = new Set(
    params.sender
      ? params.senders
          .filter((s) => s.sender.toLowerCase() === params.sender?.trim().toLowerCase())
          .map((s) => s.bankCode)
      : [],
  );

  const prioritized = [...params.patterns].sort((a, b) => {
    const aScore =
      (senderBankCodes.has(a.bankCode) ? 0 : 2) +
      (params.preferredBankCode && a.bankCode === params.preferredBankCode ? 0 : 1);
    const bScore =
      (senderBankCodes.has(b.bankCode) ? 0 : 2) +
      (params.preferredBankCode && b.bankCode === params.preferredBankCode ? 0 : 1);
    if (aScore !== bScore) return aScore - bScore;
    if (a.priority !== b.priority) return a.priority - b.priority;
    return b.version - a.version;
  });

  let sawDebitRejection = false;
  for (const pattern of prioritized) {
    const res = parseSinglePattern({ pattern, normalizedBody });
    if (res.ok) return res;
    if (res.reason === 'DEBIT_OR_NON_CREDIT_MESSAGE') {
      sawDebitRejection = true;
    }
  }

  return {
    ok: false,
    reason: sawDebitRejection ? 'DEBIT_OR_NON_CREDIT_MESSAGE' : 'NO_PATTERN_MATCHED',
  };
}
