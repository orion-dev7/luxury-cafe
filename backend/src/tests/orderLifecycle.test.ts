import { OrderStatus, PaymentStatus } from '../models/Order';
import {
  EXPIRED_ORDER_NOTE,
  isExpiredUnpaid,
  markOrderExpired,
} from '../services/orderLifecycle';

const NOW = new Date('2026-01-01T12:00:00.000Z');
const BEFORE = new Date('2026-01-01T11:59:59.000Z');
const AFTER = new Date('2026-01-01T12:00:01.000Z');

const makeOrder = (overrides: Record<string, unknown> = {}) => ({
  status: OrderStatus.AWAITING_PAYMENT,
  paymentStatus: PaymentStatus.UNPAID,
  expiresAt: new Date('2026-01-01T12:00:00.000Z'),
  statusHistory: [] as any[],
  ...overrides,
});

describe('order lifecycle expiry', () => {
  it('does not expire an unpaid order before its payment window closes', () => {
    expect(isExpiredUnpaid(makeOrder({ expiresAt: AFTER }), NOW)).toBe(false);
    expect(isExpiredUnpaid(makeOrder({ expiresAt: NOW }), BEFORE)).toBe(false);
  });

  it('expires unpaid and failed orders once the window has elapsed', () => {
    expect(isExpiredUnpaid(makeOrder({ expiresAt: NOW }), NOW)).toBe(true);
    expect(isExpiredUnpaid(makeOrder({ expiresAt: BEFORE }), NOW)).toBe(true);
    expect(
      isExpiredUnpaid(
        makeOrder({ paymentStatus: PaymentStatus.FAILED, expiresAt: BEFORE }),
        NOW
      )
    ).toBe(true);
  });

  it('never expires orders with a submitted, verifying or reviewable payment', () => {
    for (const status of [
      PaymentStatus.SUBMITTED,
      PaymentStatus.VERIFYING,
      PaymentStatus.NEEDS_REVIEW,
      PaymentStatus.PAID,
      PaymentStatus.REFUNDED,
    ]) {
      expect(
        isExpiredUnpaid(makeOrder({ paymentStatus: status, expiresAt: BEFORE }), NOW)
      ).toBe(false);
    }
  });

  it('only considers AWAITING_PAYMENT orders for expiry', () => {
    for (const status of [
      OrderStatus.PAID,
      OrderStatus.PREPARING,
      OrderStatus.READY,
      OrderStatus.COMPLETED,
      OrderStatus.CANCELLED,
      OrderStatus.EXPIRED,
    ]) {
      expect(isExpiredUnpaid(makeOrder({ status, expiresAt: BEFORE }), NOW)).toBe(false);
    }
  });

  it('ignores orders without a valid expiry date', () => {
    expect(isExpiredUnpaid(makeOrder({ expiresAt: undefined }), NOW)).toBe(false);
    expect(isExpiredUnpaid(makeOrder({ expiresAt: 'not-a-date' }), NOW)).toBe(false);
  });

  it('markOrderExpired mutates only due orders and records history', () => {
    const due: any = makeOrder({ expiresAt: BEFORE });
    expect(markOrderExpired(due, NOW)).toBe(true);
    expect(due.status).toBe(OrderStatus.EXPIRED);
    expect(due.statusHistory).toHaveLength(1);
    expect(due.statusHistory[0]).toMatchObject({
      status: OrderStatus.EXPIRED,
      at: NOW,
      note: EXPIRED_ORDER_NOTE,
    });

    const fresh: any = makeOrder({ expiresAt: AFTER });
    expect(markOrderExpired(fresh, NOW)).toBe(false);
    expect(fresh.status).toBe(OrderStatus.AWAITING_PAYMENT);
    expect(fresh.statusHistory).toHaveLength(0);
  });
});
