import type { CancelRequestStatus } from "@/types";

export interface CancelRequestLike {
  status?: string | null;
  paymentStatus?: string | null;
  cancelRequestedAt?: string | null;
  cancelRequestStatus?: CancelRequestStatus | string | null;
}

const STATUSES: CancelRequestStatus[] = [
  "PENDING",
  "APPROVED",
  "DECLINED",
  "WITHDRAWN",
];

/**
 * Resolve the cancellation-request state, including legacy orders that only
 * have `cancelRequestedAt` set. Legacy cancelled orders are treated as
 * approved; any other legacy request is treated as pending.
 */
export function cancelRequestStatusOf(
  order: CancelRequestLike,
): CancelRequestStatus | undefined {
  const stored = order.cancelRequestStatus;
  if (stored && STATUSES.includes(stored as CancelRequestStatus)) {
    return stored as CancelRequestStatus;
  }
  if (!order.cancelRequestedAt) return undefined;
  return order.status === "CANCELLED" ? "APPROVED" : "PENDING";
}

export function isCancelRequestPending(order: CancelRequestLike): boolean {
  return cancelRequestStatusOf(order) === "PENDING";
}

/** Unpaid orders with no payment under review can self-cancel immediately. */
export function canSelfCancelImmediately(order: CancelRequestLike): boolean {
  return (
    order.status === "AWAITING_PAYMENT" &&
    (order.paymentStatus === "UNPAID" || order.paymentStatus === "FAILED")
  );
}

/** Only orders that have not entered preparation (or closed) can be cancelled online. */
export function canRequestCancellation(order: CancelRequestLike): boolean {
  return order.status === "AWAITING_PAYMENT" || order.status === "PAID";
}
