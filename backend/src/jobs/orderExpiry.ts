import Order, { OrderStatus, PaymentStatus } from '../models/Order';
import { EXPIRED_ORDER_NOTE } from '../services/orderLifecycle';

/** Mark every unpaid order whose payment window has elapsed as EXPIRED. */
export const expireStaleOrders = async (now: Date = new Date()): Promise<number> => {
  const result = await Order.updateMany(
    {
      status: OrderStatus.AWAITING_PAYMENT,
      paymentStatus: { $in: [PaymentStatus.UNPAID, PaymentStatus.FAILED] },
      expiresAt: { $lte: now },
    },
    {
      $set: { status: OrderStatus.EXPIRED },
      $push: {
        statusHistory: {
          status: OrderStatus.EXPIRED,
          at: now,
          note: EXPIRED_ORDER_NOTE,
          code: 'PAYMENT_EXPIRED',
        },
      },
    }
  );
  return result.modifiedCount ?? 0;
};

let timer: NodeJS.Timeout | null = null;

/** Run the expiry sweep on an interval (unref'd so tests can exit cleanly). */
export const startOrderExpiryJob = (intervalMs: number = 60_000): NodeJS.Timeout => {
  if (timer) return timer;
  timer = setInterval(() => {
    expireStaleOrders().catch((error) => {
      console.error('[jobs/orderExpiry] Sweep failed:', error);
    });
  }, intervalMs);
  timer.unref?.();
  return timer;
};

export const stopOrderExpiryJob = (): void => {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
};
