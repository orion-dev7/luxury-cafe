import { OrderStatus, PaymentStatus } from '../models/Order';

export const EXPIRED_ORDER_NOTE = 'Payment window expired';

export interface ExpirableOrderLike {
  status: string;
  paymentStatus: string;
  expiresAt?: Date | string | null;
}

/**
 * True when an order is still waiting for its first payment past its payment
 * window. Orders with a submitted/verifying/needs-review payment are left
 * alone so a late transfer claim can still be reviewed (Phase 4).
 */
export const isExpiredUnpaid = (
  order: ExpirableOrderLike,
  now: Date = new Date()
): boolean => {
  if (order.status !== OrderStatus.AWAITING_PAYMENT) return false;
  if (
    order.paymentStatus !== PaymentStatus.UNPAID &&
    order.paymentStatus !== PaymentStatus.FAILED
  ) {
    return false;
  }
  if (!order.expiresAt) return false;
  const expiry = new Date(order.expiresAt).getTime();
  if (!Number.isFinite(expiry)) return false;
  return expiry <= now.getTime();
};

/**
 * Mutates a Mongoose order document to EXPIRED when its payment window has
 * elapsed. Returns true when the document was changed (caller saves it).
 */
export const markOrderExpired = (
  order: any,
  now: Date = new Date()
): boolean => {
  if (!isExpiredUnpaid(order, now)) return false;
  order.status = OrderStatus.EXPIRED;
  order.statusHistory = order.statusHistory || [];
  order.statusHistory.push({
    status: OrderStatus.EXPIRED,
    at: now,
    note: EXPIRED_ORDER_NOTE,
    code: 'PAYMENT_EXPIRED',
  });
  return true;
};
