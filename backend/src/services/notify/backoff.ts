import { DeliveryStatus } from '../../models/NotificationEvent';

/** Retry delays after failed attempts: 5s → 30s → 2m → 10m → 1h. */
export const BACKOFF_SCHEDULE_MS = [5_000, 30_000, 120_000, 600_000, 3_600_000] as const;

/** Total send attempts before dead-lettering (initial try + 5 retries). */
export const MAX_DELIVERY_ATTEMPTS = 5;

export const LEASE_DURATION_MS = 60_000;

export interface FailureOutcome {
  attempts: number;
  status: DeliveryStatus.FAILED | DeliveryStatus.DEAD;
  nextAttemptAt: Date;
}

/** Compute the next retry moment after a failed delivery attempt. */
export const computeDeliveryFailure = (
  attemptsSoFar: number,
  now: Date = new Date()
): FailureOutcome => {
  const failedAttempts = Math.max(0, Math.floor(attemptsSoFar)) + 1;
  if (failedAttempts > BACKOFF_SCHEDULE_MS.length) {
    return {
      attempts: failedAttempts,
      status: DeliveryStatus.DEAD,
      nextAttemptAt: now,
    };
  }
  const delay =
    BACKOFF_SCHEDULE_MS[
      Math.min(failedAttempts - 1, BACKOFF_SCHEDULE_MS.length - 1)
    ];
  return {
    attempts: failedAttempts,
    status: DeliveryStatus.FAILED,
    nextAttemptAt: new Date(now.getTime() + delay),
  };
};

/** A delivery is claimable if pending/retryable and its backoff + lease allow it. */
export const isDeliveryDue = (
  delivery: {
    status: string;
    nextAttemptAt?: Date | string | null;
    leaseUntil?: Date | string | null;
  },
  now: Date = new Date()
): boolean => {
  if (delivery.status !== DeliveryStatus.PENDING && delivery.status !== DeliveryStatus.FAILED) {
    return false;
  }
  const due = delivery.nextAttemptAt ? new Date(delivery.nextAttemptAt).getTime() : 0;
  if (Number.isFinite(due) && due > now.getTime()) return false;
  if (delivery.leaseUntil) {
    const lease = new Date(delivery.leaseUntil).getTime();
    if (Number.isFinite(lease) && lease > now.getTime()) return false;
  }
  return true;
};
