import { CancelRequestStatus, OrderStatus, PaymentStatus } from '../models/Order';

export interface CancelRequestLike {
  status?: string | null;
  paymentStatus?: string | null;
  cancelRequestedAt?: Date | string | null;
  cancelRequestStatus?: string | null;
}

/**
 * Resolve the cancellation-request state, including legacy orders that only
 * have `cancelRequestedAt` set. Legacy cancelled orders are treated as
 * approved; any other legacy request is treated as pending.
 */
export const cancelRequestStatusOf = (
  order: CancelRequestLike
): CancelRequestStatus | undefined => {
  const stored = order.cancelRequestStatus;
  if (
    stored &&
    (Object.values(CancelRequestStatus) as string[]).includes(stored)
  ) {
    return stored as CancelRequestStatus;
  }
  if (!order.cancelRequestedAt) return undefined;
  return order.status === OrderStatus.CANCELLED
    ? CancelRequestStatus.APPROVED
    : CancelRequestStatus.PENDING;
};

export const isCancelRequestPending = (order: CancelRequestLike): boolean =>
  cancelRequestStatusOf(order) === CancelRequestStatus.PENDING;

/**
 * Unpaid orders that are not awaiting any payment review can be cancelled by
 * the customer immediately — there is no money to review or refund.
 */
export const canSelfCancelImmediately = (order: CancelRequestLike): boolean =>
  order.status === OrderStatus.AWAITING_PAYMENT &&
  (order.paymentStatus === PaymentStatus.UNPAID ||
    order.paymentStatus === PaymentStatus.FAILED);

/**
 * Only orders that have not entered preparation (or closed) can be cancelled
 * online. Paid and payment-under-review orders require staff approval.
 */
export const canRequestCancellation = (order: CancelRequestLike): boolean =>
  order.status === OrderStatus.AWAITING_PAYMENT ||
  order.status === OrderStatus.PAID;
