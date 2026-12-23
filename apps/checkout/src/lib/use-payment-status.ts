'use client';

import { type PublicPaymentLink } from '@resid/shared';
import * as React from 'react';
import { normalizeBrand } from '@/lib/brand-theme';
import {
  isSettledStatus,
  type LinkStatus,
  POLL_PLANS,
  type PollOutcome,
  resolvePaymentPhase,
  runPollLoop,
  secondsUntil,
} from '@/lib/poll-loop';

interface PollPayload {
  changed?: boolean;
  status?: LinkStatus;
  paid_at?: string | null;
  expires_at?: string;
  updated_at?: string;
  total_rial?: number;
  signed_callback_url?: string | null;
}

export type CheckingState = 'idle' | 'checking' | 'waiting' | 'failed';

const MANUAL_CHECK_WAIT_MS = 2500;
/** Links rarely live longer; after a reload the bar must not look full again. */
const TYPICAL_LINK_SECONDS = 900;

/**
 * Survives in-app navigation: going Back can remount the page with an old server payload, which
 * must not give the customer more time than is really left.
 */
const knownDeadlines = new Map<string, number>();

function resolveDeadline(linkId: string, secondsLeft: number): number {
  const deadline = Math.min(
    knownDeadlines.get(linkId) ?? Number.POSITIVE_INFINITY,
    Date.now() + secondsLeft * 1000,
  );
  knownDeadlines.set(linkId, deadline);
  return deadline;
}

function sleepUntilAborted(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    signal.addEventListener('abort', finish);
  });
}

/**
 * Counts down from the server-computed remaining time, so a wrong device clock cannot
 * shorten or stretch the payment window.
 */
function useCountdown(linkId: string, initialSeconds: number, running: boolean): number {
  const [secondsLeft, setSecondsLeft] = React.useState(initialSeconds);
  const deadlineRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    deadlineRef.current ??= resolveDeadline(linkId, initialSeconds);
    if (!running) return;
    const tick = () => setSecondsLeft(secondsUntil(deadlineRef.current ?? 0, Date.now()));
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [linkId, initialSeconds, running]);

  return secondsLeft;
}

export function usePaymentStatus({
  initialLink,
  initialSecondsLeft,
  previewMode,
}: {
  initialLink: PublicPaymentLink;
  initialSecondsLeft: number | undefined;
  previewMode: boolean;
}) {
  const [link, setLink] = React.useState<PublicPaymentLink>(() => ({
    ...initialLink,
    brand: normalizeBrand(initialLink.brand),
  }));
  const [initialSeconds] = React.useState(() =>
    initialSecondsLeft !== undefined
      ? Math.max(0, initialSecondsLeft)
      : secondsUntil(Date.parse(initialLink.expires_at), Date.now()),
  );
  const [checkingState, setCheckingState] = React.useState<CheckingState>('idle');
  const cursorRef = React.useRef(initialLink.updated_at);
  const secondsLeft = useCountdown(
    initialLink.id,
    initialSeconds,
    link.status === 'pending' && !previewMode,
  );
  const phase = resolvePaymentPhase(link.status, secondsLeft);

  const requestStatus = React.useCallback(
    async (waitMs: number | undefined, signal?: AbortSignal): Promise<PollOutcome> => {
      const query = new URLSearchParams({ after: cursorRef.current });
      if (waitMs !== undefined) query.set('wait_ms', String(waitMs));
      const res = await fetch(`/api/poll/${encodeURIComponent(initialLink.id)}?${query}`, {
        cache: 'no-store',
        signal,
      });
      if (res.status === 204) return 'ok';
      if (res.status !== 200) return 'error';
      const payload = (await res.json()) as PollPayload;
      const { status } = payload;
      if (!status) return 'ok';
      cursorRef.current = payload.updated_at ?? cursorRef.current;
      setLink((prev) => ({
        ...prev,
        status,
        paid_at: payload.paid_at ?? prev.paid_at,
        updated_at: payload.updated_at ?? prev.updated_at,
        signed_callback_url: payload.signed_callback_url ?? prev.signed_callback_url,
      }));
      return isSettledStatus(status) ? 'settled' : 'ok';
    },
    [initialLink.id],
  );

  React.useEffect(() => {
    if (previewMode || phase === 'closed') return;
    const controller = new AbortController();
    void runPollLoop({
      plan: POLL_PLANS[phase],
      request: (waitMs) => requestStatus(waitMs, controller.signal),
      sleep: (ms) => sleepUntilAborted(ms, controller.signal),
      now: Date.now,
      signal: controller.signal,
    });
    return () => controller.abort();
  }, [phase, previewMode, requestStatus]);

  const checkNow = React.useCallback(async () => {
    if (previewMode) {
      setCheckingState('waiting');
      return;
    }
    setCheckingState('checking');
    const outcome = await requestStatus(MANUAL_CHECK_WAIT_MS).catch((): PollOutcome => 'error');
    // Any status other than pending replaces the payable view, so this only shows while waiting.
    setCheckingState(outcome === 'error' ? 'failed' : 'waiting');
  }, [previewMode, requestStatus]);

  /** False when the server could not cancel, e.g. because the money arrived a moment before. */
  const cancelPayment = React.useCallback(async (): Promise<boolean> => {
    if (previewMode) return false;
    const res = await fetch(`/api/cancel/${encodeURIComponent(initialLink.id)}`, {
      method: 'POST',
    }).catch(() => null);
    // Also after a refusal, so the page shows what the payment really is now.
    await requestStatus(100).catch(() => undefined);
    return res?.ok ?? false;
  }, [initialLink.id, previewMode, requestStatus]);

  const totalSeconds = Math.max(initialSeconds, TYPICAL_LINK_SECONDS);
  return { link, secondsLeft, totalSeconds, phase, checkingState, checkNow, cancelPayment };
}
