import type { AdminOrder } from "@/types";

/** Stage thresholds (minutes) before an order is considered stalled. */
export const STAGE_THRESHOLDS_MINUTES = {
  PAID: 5,
  PREPARING: 15,
  READY: 8,
  OUT_FOR_DELIVERY: 30,
} as const;

export const NO_MOVEMENT_MINUTES = 10;
export const PAYMENT_REVIEW_THRESHOLD_MINUTES = 5;
export const PAYMENT_SUBMITTED_THRESHOLD_MINUTES = 10;

const MINUTE_MS = 60_000;

export type UrgencyLevel = "calm" | "watch" | "overdue";

export interface OrderUrgency {
  ageMs: number;
  stageAgeMs: number;
  stageStartedAt: string | null;
  thresholdMinutes: number | null;
  overdueMs: number;
  isOverdue: boolean;
  /** Active stage has had no movement for at least NO_MOVEMENT_MINUTES. */
  noMovement: boolean;
  level: UrgencyLevel;
}

type UrgencyOrder = Pick<
  AdminOrder,
  "status" | "createdAt" | "updatedAt" | "paidAt" | "statusHistory"
>;

type PaymentUrgencyOrder = Pick<
  AdminOrder,
  "paymentStatus" | "createdAt" | "latestAttempt" | "paymentAttempts"
>;

const toMs = (value: string | number | Date | null | undefined): number | null => {
  if (value === null || value === undefined) return null;
  const ms = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
};

const nowMsOf = (now: Date | number): number =>
  now instanceof Date ? now.getTime() : now;

/** Timestamp when the order entered its current status, if known. */
export function getStageStartedAt(order: UrgencyOrder): string | null {
  const history = Array.isArray(order.statusHistory) ? order.statusHistory : [];
  for (let index = history.length - 1; index >= 0; index -= 1) {
    if (history[index]?.status === order.status && history[index]?.at) {
      return history[index].at;
    }
  }
  if (order.status === "PAID" && order.paidAt) return order.paidAt;
  if (order.status === "AWAITING_PAYMENT") return order.createdAt;
  return order.updatedAt ?? order.paidAt ?? order.createdAt ?? null;
}

/** Pure urgency calculation for a paid order in the kitchen/fulfilment flow. */
export function orderUrgency(
  order: UrgencyOrder,
  now: Date | number = Date.now(),
): OrderUrgency {
  const nowMs = nowMsOf(now);
  const createdMs = toMs(order.createdAt) ?? nowMs;
  const stageStartedAt = getStageStartedAt(order);
  const stageStartMs = toMs(stageStartedAt) ?? createdMs;
  const stageAgeMs = Math.max(0, nowMs - stageStartMs);
  const thresholdMinutes =
    (STAGE_THRESHOLDS_MINUTES as Record<string, number | undefined>)[
      order.status
    ] ?? null;
  const isActive = thresholdMinutes !== null;
  const isOverdue =
    isActive && stageAgeMs > (thresholdMinutes as number) * MINUTE_MS;
  const overdueMs = isOverdue
    ? stageAgeMs - (thresholdMinutes as number) * MINUTE_MS
    : 0;
  const noMovement =
    isActive && stageAgeMs >= NO_MOVEMENT_MINUTES * MINUTE_MS;

  let level: UrgencyLevel = "calm";
  if (isOverdue) {
    level = "overdue";
  } else if (
    isActive &&
    stageAgeMs >= (thresholdMinutes as number) * 0.6 * MINUTE_MS
  ) {
    level = "watch";
  } else if (noMovement) {
    level = "watch";
  }

  return {
    ageMs: Math.max(0, nowMs - createdMs),
    stageAgeMs,
    stageStartedAt,
    thresholdMinutes,
    overdueMs,
    isOverdue,
    noMovement,
    level,
  };
}

export interface PaymentUrgency {
  /** Time since the order was created. */
  ageMs: number;
  /** Time since the latest proof was submitted (or the order was created). */
  waitingMs: number;
  thresholdMinutes: number | null;
  overdueMs: number;
  isOverdue: boolean;
  level: UrgencyLevel;
}

/** Aging for payments sitting in the manual review queue. */
export function paymentUrgency(
  order: PaymentUrgencyOrder,
  now: Date | number = Date.now(),
): PaymentUrgency {
  const nowMs = nowMsOf(now);
  const createdMs = toMs(order.createdAt) ?? nowMs;
  const latestAttempt =
    order.latestAttempt ??
    (order.paymentAttempts && order.paymentAttempts.length > 0
      ? order.paymentAttempts[0]
      : null);
  const submittedMs = toMs(latestAttempt?.createdAt) ?? createdMs;
  const waitingMs = Math.max(0, nowMs - submittedMs);
  const thresholdMinutes =
    order.paymentStatus === "NEEDS_REVIEW"
      ? PAYMENT_REVIEW_THRESHOLD_MINUTES
      : order.paymentStatus === "SUBMITTED" ||
          order.paymentStatus === "VERIFYING"
        ? PAYMENT_SUBMITTED_THRESHOLD_MINUTES
        : null;
  const isOverdue =
    thresholdMinutes !== null && waitingMs > thresholdMinutes * MINUTE_MS;
  const overdueMs = isOverdue
    ? waitingMs - (thresholdMinutes as number) * MINUTE_MS
    : 0;

  let level: UrgencyLevel = "calm";
  if (isOverdue) {
    level = "overdue";
  } else if (
    thresholdMinutes !== null &&
    waitingMs >= thresholdMinutes * 0.6 * MINUTE_MS
  ) {
    level = "watch";
  }

  return {
    ageMs: Math.max(0, nowMs - createdMs),
    waitingMs,
    thresholdMinutes,
    overdueMs,
    isOverdue,
    level,
  };
}

/** True when the order's latest proof failed Verify.ET or needs a new one. */
export function isVerifyFailure(
  order: Pick<
    AdminOrder,
    "paymentStatus" | "latestAttempt" | "paymentAttempts"
  >,
): boolean {
  if (order.paymentStatus === "FAILED" || order.paymentStatus === "NEEDS_PROOF") {
    return true;
  }
  const attempt =
    order.latestAttempt ??
    (order.paymentAttempts && order.paymentAttempts.length > 0
      ? order.paymentAttempts[0]
      : null);
  return Boolean(
    attempt &&
      ["NOT_FOUND", "MISMATCH", "ERROR"].includes(attempt.verifyStatus),
  );
}
