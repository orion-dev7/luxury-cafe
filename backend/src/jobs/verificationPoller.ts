import PaymentAttempt, { VerifyStatus } from '../models/PaymentAttempt';
import { processPendingVerification } from '../services/paymentService';
import { verifyEtProvider } from '../services/verify/verifyEt';
import type { VerificationProvider } from '../services/verify/provider';

export const VERIFICATION_POLL_INTERVAL_MS = 2_000;

/**
 * Poll every VERIFYING attempt once. Safe to run on a short interval: each
 * provider request is bounded by the adapter timeout and overlapping sweeps
 * are skipped by the job guard.
 */
export const pollPendingVerifications = async (
  now: Date = new Date(),
  provider: VerificationProvider = verifyEtProvider
): Promise<number> => {
  const pending = await PaymentAttempt.find({
    verifyStatus: VerifyStatus.PENDING,
    verifyRequestId: { $exists: true, $nin: ['', null] },
    reviewDecision: { $exists: false },
  })
    .sort({ createdAt: 1 })
    .limit(25);

  for (const attempt of pending) {
    try {
      await processPendingVerification(attempt, now, provider);
    } catch (error) {
      console.error(
        `[jobs/verificationPoller] Failed to poll attempt ${attempt._id}:`,
        error
      );
    }
  }

  return pending.length;
};

let timer: NodeJS.Timeout | null = null;
let polling = false;

/** Start the 2s verification poller (unref'd so tests can exit cleanly). */
export const startVerificationPoller = (
  intervalMs: number = VERIFICATION_POLL_INTERVAL_MS
): NodeJS.Timeout => {
  if (timer) return timer;
  timer = setInterval(() => {
    if (polling) return;
    polling = true;
    pollPendingVerifications()
      .catch((error) => {
        console.error('[jobs/verificationPoller] Sweep failed:', error);
      })
      .finally(() => {
        polling = false;
      });
  }, intervalMs);
  timer.unref?.();
  return timer;
};

export const stopVerificationPoller = (): void => {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
  polling = false;
};
