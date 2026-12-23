// The checkout app has no test runner of its own; its framework-free logic is covered here.
import { describe, expect, it } from 'vitest';
import { formatRial } from '../../checkout/src/lib/format';
import { getCheckoutStrings } from '../../checkout/src/lib/i18n';
import {
  isSettledStatus,
  POLL_PLANS,
  type PollOutcome,
  type PollPlan,
  resolvePaymentPhase,
  runPollLoop,
  secondsUntil,
} from '../../checkout/src/lib/poll-loop';

async function simulate(plan: PollPlan, outcomes: PollOutcome[], requestMs = 0) {
  let clock = 0;
  const startedAt: number[] = [];
  const controller = new AbortController();
  await runPollLoop({
    plan,
    signal: controller.signal,
    now: () => clock,
    sleep: async (ms) => {
      clock += ms;
    },
    request: async () => {
      startedAt.push(clock);
      clock += requestMs;
      const outcome = outcomes.shift();
      if (outcomes.length === 0) controller.abort();
      return outcome ?? 'ok';
    },
  });
  return startedAt;
}

describe('checkout payment phase', () => {
  it('never decides expiry locally: a finished countdown is a final check', () => {
    expect(resolvePaymentPhase('pending', 1)).toBe('live');
    expect(resolvePaymentPhase('pending', 0)).toBe('final_check');
    expect(resolvePaymentPhase('expired', 0)).toBe('expired');
    expect(resolvePaymentPhase('reversed', 500)).toBe('closed');
    expect(isSettledStatus('reversed')).toBe(true);
    expect(isSettledStatus('expired')).toBe(false);
  });

  it('counts whole seconds down to zero', () => {
    expect(secondsUntil(10_000, 500)).toBe(10);
    expect(secondsUntil(10_000, 11_000)).toBe(0);
  });
});

describe('checkout poll loop', () => {
  it('keeps asking about an expired link for ten minutes, ten seconds apart, then stops', async () => {
    const startedAt = await simulate(POLL_PLANS.expired, new Array<PollOutcome>(200).fill('ok'));
    expect(startedAt[0]).toBe(10_000);
    expect(startedAt[1]).toBe(20_000);
    expect(startedAt.at(-1)).toBe(600_000);
  });

  it('spaces immediate replies and backs off after errors', async () => {
    expect(await simulate(POLL_PLANS.live, ['ok', 'error', 'ok'])).toEqual([1800, 3800, 8800]);
  });

  it('does not add a pause after a long poll that already waited', async () => {
    expect(await simulate(POLL_PLANS.live, ['ok', 'ok'], 25_000)).toEqual([1800, 26_800]);
  });

  it('stops once the server reports a settled status', async () => {
    expect(await simulate(POLL_PLANS.live, ['settled', 'ok'])).toEqual([1800]);
  });
});

describe('checkout amount', () => {
  it('is shown only in Rial, in both languages', () => {
    expect(formatRial(3_990_900, getCheckoutStrings('fa'))).toBe('3,990,900 ریال');
    expect(formatRial(3_990_900, getCheckoutStrings('en'))).toBe('3,990,900 Rial');
  });
});
