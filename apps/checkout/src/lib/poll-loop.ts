import type { PublicPaymentLink } from '@resid/shared';

export type LinkStatus = PublicPaymentLink['status'];

/** `final_check`: the countdown ran out but the server has not yet closed the link. */
export type PaymentPhase = 'live' | 'final_check' | 'review' | 'expired' | 'closed';

export type PollOutcome = 'ok' | 'error' | 'settled';

export interface PollPlan {
  initialDelayMs: number;
  /** Minimum time between two request starts; keeps a tab well under the 60 req/min poll limit. */
  minIntervalMs: number;
  waitMs?: number;
  windowMs?: number;
}

export const POLL_PLANS: Readonly<Record<Exclude<PaymentPhase, 'closed'>, PollPlan>> = {
  live: { initialDelayMs: 1800, minIntervalMs: 2000 },
  final_check: { initialDelayMs: 0, minIntervalMs: 8000, waitMs: 3000 },
  review: { initialDelayMs: 1800, minIntervalMs: 4000 },
  // A slow bank SMS can still confirm an on-time payment after the link expired.
  expired: { initialDelayMs: 10_000, minIntervalMs: 10_000, windowMs: 10 * 60_000 },
};

const ERROR_BACKOFF_MS = 5000;

export function resolvePaymentPhase(status: LinkStatus, secondsLeft: number): PaymentPhase {
  if (status === 'pending') return secondsLeft > 0 ? 'live' : 'final_check';
  if (status === 'paid_review') return 'review';
  return status === 'expired' ? 'expired' : 'closed';
}

export function isSettledStatus(status: LinkStatus): boolean {
  return status === 'paid' || status === 'cancelled' || status === 'reversed';
}

export function secondsUntil(deadlineMs: number, nowMs: number): number {
  return Math.max(0, Math.ceil((deadlineMs - nowMs) / 1000));
}

// A call, so the compiler does not assume the flag is unchanged after an await.
function isAborted(signal: AbortSignal): boolean {
  return signal.aborted;
}

export async function runPollLoop({
  plan,
  request,
  sleep,
  now,
  signal,
}: {
  plan: PollPlan;
  request: (waitMs: number | undefined) => Promise<PollOutcome>;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
  signal: AbortSignal;
}): Promise<void> {
  const stopAt = plan.windowMs === undefined ? Number.POSITIVE_INFINITY : now() + plan.windowMs;
  await sleep(plan.initialDelayMs);
  while (!isAborted(signal)) {
    const startedAt = now();
    const outcome = await request(plan.waitMs).catch((): PollOutcome => 'error');
    // The window is checked after the request so a device waking from sleep still asks once.
    if (outcome === 'settled' || isAborted(signal) || now() >= stopAt) return;
    const interval =
      outcome === 'ok' ? plan.minIntervalMs : Math.max(plan.minIntervalMs, ERROR_BACKOFF_MS);
    await sleep(Math.max(0, interval - (now() - startedAt)));
  }
}
