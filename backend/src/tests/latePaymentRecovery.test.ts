jest.mock('../utils/notification', () => ({
  createNotification: jest.fn(async () => ({ _id: 'notif-1' })),
}));

import Order, { OrderStatus, PaymentStatus } from '../models/Order';
import OrderItem from '../models/OrderItem';
import PaymentAttempt, { PaymentAttemptDecision } from '../models/PaymentAttempt';
import { NotificationType } from '../models/Notification';
import {
  getPayments,
  getPaymentsSummary,
  refundPayment,
  reopenExpiredOrder,
} from '../controllers/paymentController';
import { createNotification } from '../utils/notification';

const createNotificationMock = createNotification as jest.Mock;

const BRANCH_ID = '64b7c9a1f2a3b4c5d6e7f821';
const ORDER_ID = '64b7c9a1f2a3b4c5d6e7f822';
const STAFF_ID = '64b7c9a1f2a3b4c5d6e7f823';

const makeOrder = (overrides: Record<string, any> = {}) => {
  const order: any = {
    _id: ORDER_ID,
    branchId: BRANCH_ID,
    orderNumber: '20260101-9001',
    publicToken: 'token-late-1',
    status: OrderStatus.EXPIRED,
    paymentStatus: PaymentStatus.NEEDS_REVIEW,
    customerName: 'Hana',
    subtotal: 100,
    vat: 0,
    deliveryFee: 0,
    total: 100,
    expiresAt: new Date('2026-01-01T09:00:00Z'),
    createdAt: new Date('2026-01-01T08:00:00Z'),
    updatedAt: new Date('2026-01-01T08:00:00Z'),
    statusHistory: [],
    save: jest.fn(async function save() {
      return order;
    }),
    toObject: jest.fn(function toObject() {
      return order;
    }),
    ...overrides,
  };
  return order;
};

const makeAttempt = (overrides: Record<string, any> = {}) => {
  const attempt: any = {
    _id: 'attempt-late-1',
    orderId: ORDER_ID,
    bank: 'telebirr',
    reference: 'FT24LATE123',
    referenceRaw: 'FT24LATE123',
    verifyStatus: 'VERIFIED',
    reviewDecision: undefined,
    save: jest.fn(async function save() {
      return attempt;
    }),
    ...overrides,
  };
  return attempt;
};

const makeRes = () => {
  const res: any = {};
  res.status = jest.fn(() => res);
  res.json = jest.fn(() => res);
  return res;
};

const makeReq = (body: Record<string, any> = { note: 'Customer paid before expiry' }) =>
  ({
    params: { orderId: ORDER_ID },
    body,
    branchId: BRANCH_ID,
    user: { _id: STAFF_ID },
  }) as any;

let findOrderSpy: jest.SpyInstance;
let findAttemptSpy: jest.SpyInstance;

const mockLookup = (order: any, attempt: any) => {
  findOrderSpy.mockReturnValue(order);
  findAttemptSpy.mockReturnValue({
    sort: jest.fn().mockResolvedValue(attempt),
  });
};

beforeEach(() => {
  createNotificationMock.mockClear();
  findOrderSpy = jest.spyOn(Order, 'findOne');
  findAttemptSpy = jest.spyOn(PaymentAttempt, 'findOne');
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('reopening expired orders', () => {
  it('returns an expired order to AWAITING_PAYMENT with a fresh window and audit code', async () => {
    const order = makeOrder({ paymentStatus: PaymentStatus.NEEDS_REVIEW });
    mockLookup(order, null);
    const res = makeRes();
    const before = Date.now();

    await reopenExpiredOrder(makeReq(), res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(order.status).toBe(OrderStatus.AWAITING_PAYMENT);
    expect(order.paymentStatus).toBe(PaymentStatus.NEEDS_REVIEW);
    expect(order.expiresAt.getTime()).toBeGreaterThan(before);
    expect(order.statusHistory.at(-1)).toMatchObject({
      status: OrderStatus.AWAITING_PAYMENT,
      code: 'ORDER_REOPENED',
      note: 'Order reopened: Customer paid before expiry',
      by: STAFF_ID,
    });
    expect(order.save).toHaveBeenCalledTimes(1);
    expect(createNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        type: NotificationType.SYSTEM,
        data: expect.objectContaining({
          orderId: ORDER_ID,
          note: 'Customer paid before expiry',
        }),
      })
    );
  });

  it('requires a note before reopening', async () => {
    const order = makeOrder();
    mockLookup(order, null);
    const res = makeRes();

    await reopenExpiredOrder(makeReq({ note: '   ' }), res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect((res.json as jest.Mock).mock.calls[0][0]).toMatchObject({
      success: false,
      code: 'REOPEN_NOTE_REQUIRED',
    });
    expect(order.save).not.toHaveBeenCalled();
    expect(createNotificationMock).not.toHaveBeenCalled();
  });

  it('refuses non-expired and already resolved orders', async () => {
    const active = makeOrder({
      status: OrderStatus.AWAITING_PAYMENT,
      paymentStatus: PaymentStatus.NEEDS_REVIEW,
      expiresAt: new Date('2099-01-01T00:00:00Z'),
    });
    mockLookup(active, null);
    const res = makeRes();

    await reopenExpiredOrder(makeReq(), res);
    expect(res.status).toHaveBeenCalledWith(409);
    expect((res.json as jest.Mock).mock.calls[0][0]).toMatchObject({
      code: 'ORDER_NOT_EXPIRED',
    });

    for (const overrides of [
      { status: OrderStatus.EXPIRED, paymentStatus: PaymentStatus.PAID },
      { status: OrderStatus.EXPIRED, paymentStatus: PaymentStatus.REFUNDED },
      { status: OrderStatus.CANCELLED, paymentStatus: PaymentStatus.FAILED },
      { status: OrderStatus.COMPLETED, paymentStatus: PaymentStatus.PAID },
    ]) {
      jest.clearAllMocks();
      const resolved = makeOrder(overrides);
      mockLookup(resolved, null);
      const nextRes = makeRes();
      await reopenExpiredOrder(makeReq(), nextRes);
      expect(nextRes.status).toHaveBeenCalledWith(409);
      expect((nextRes.json as jest.Mock).mock.calls[0][0]).toMatchObject({
        code: 'ORDER_ALREADY_RESOLVED',
      });
      expect(resolved.save).not.toHaveBeenCalled();
    }
  });

  it('lazily expires an overdue unpaid order before reopening it', async () => {
    const order = makeOrder({
      status: OrderStatus.AWAITING_PAYMENT,
      paymentStatus: PaymentStatus.UNPAID,
      expiresAt: new Date('2026-01-01T09:00:00Z'),
    });
    mockLookup(order, null);
    const res = makeRes();

    await reopenExpiredOrder(makeReq(), res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(order.status).toBe(OrderStatus.AWAITING_PAYMENT);
    expect(order.expiresAt.getTime()).toBeGreaterThan(Date.now());
    expect(order.statusHistory.at(-1).code).toBe('ORDER_REOPENED');
  });
});

describe('late-payment refunds', () => {
  it('refunds an expired order with a payment attempt using the full-refund policy', async () => {
    const order = makeOrder({
      paymentStatus: PaymentStatus.NEEDS_REVIEW,
      statusHistory: [
        {
          status: OrderStatus.EXPIRED,
          at: new Date('2026-01-01T09:00:00Z'),
          note: 'Payment window expired',
          code: 'PAYMENT_EXPIRED',
        },
      ],
    });
    const attempt = makeAttempt();
    mockLookup(order, attempt);
    const res = makeRes();

    await refundPayment(
      makeReq({
        note: 'Returned to Telebirr',
        method: 'TELEBIRR',
        reference: 'RF-LATE-1',
      }),
      res
    );

    expect(res.status).toHaveBeenCalledWith(200);
    expect(order.paymentStatus).toBe(PaymentStatus.REFUNDED);
    expect(order.status).toBe(OrderStatus.CANCELLED);
    expect(order.refundedAmount).toBe(100);
    expect(order.refundMethod).toBe('TELEBIRR');
    expect(order.refundReference).toBe('RF-LATE-1');
    expect(order.refundNote).toBe('Returned to Telebirr');
    expect(order.refundedAt).toBeInstanceOf(Date);
    expect(attempt.reviewDecision).toBe(PaymentAttemptDecision.REFUNDED);
    expect(attempt.reviewNote).toBe('Returned to Telebirr');
    expect(order.statusHistory.at(-1)).toMatchObject({
      status: OrderStatus.CANCELLED,
      code: 'PAYMENT_REFUNDED',
    });
    expect(createNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        type: NotificationType.ORDER_CANCELLED,
        data: expect.objectContaining({
          orderId: ORDER_ID,
          latePayment: true,
          refundedAmount: 100,
        }),
      })
    );
  });

  it('allows a late refund after an expired order has been reopened', async () => {
    const order = makeOrder({
      status: OrderStatus.AWAITING_PAYMENT,
      paymentStatus: PaymentStatus.FAILED,
      expiresAt: new Date('2099-01-01T00:00:00Z'),
      statusHistory: [
        {
          status: OrderStatus.AWAITING_PAYMENT,
          at: new Date('2026-01-01T10:00:00Z'),
          note: 'Order reopened: reviewing late proof',
          code: 'ORDER_REOPENED',
        },
      ],
    });
    const attempt = makeAttempt();
    mockLookup(order, attempt);
    const res = makeRes();

    await refundPayment(
      makeReq({
        note: 'Returned in cash',
        method: 'CASH',
        reference: 'RF-LATE-2',
      }),
      res
    );

    expect(res.status).toHaveBeenCalledWith(200);
    expect(order.paymentStatus).toBe(PaymentStatus.REFUNDED);
    expect(order.status).toBe(OrderStatus.CANCELLED);
    expect(order.refundedAmount).toBe(100);
    expect(createNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ latePayment: true }),
      })
    );
  });

  it('blocks late refunds for active orders without an expired/reopened path or without an attempt', async () => {
    const active = makeOrder({
      status: OrderStatus.AWAITING_PAYMENT,
      paymentStatus: PaymentStatus.FAILED,
      expiresAt: new Date('2099-01-01T00:00:00Z'),
    });
    mockLookup(active, makeAttempt());
    let res = makeRes();
    await refundPayment(
      makeReq({
        note: 'Returned',
        method: 'CASH',
        reference: 'RF-1',
      }),
      res
    );
    expect(res.status).toHaveBeenCalledWith(409);
    expect((res.json as jest.Mock).mock.calls[0][0]).toMatchObject({
      code: 'REFUND_NOT_ELIGIBLE',
    });
    expect(active.save).not.toHaveBeenCalled();

    jest.clearAllMocks();
    const noAttempt = makeOrder({ status: OrderStatus.EXPIRED });
    mockLookup(noAttempt, null);
    res = makeRes();
    await refundPayment(
      makeReq({
        note: 'Returned',
        method: 'CASH',
        reference: 'RF-2',
      }),
      res
    );
    expect(res.status).toHaveBeenCalledWith(409);
    expect((res.json as jest.Mock).mock.calls[0][0]).toMatchObject({
      code: 'REFUND_NOT_ELIGIBLE',
    });
    expect(noAttempt.save).not.toHaveBeenCalled();
  });

  it('rejects duplicate refunds and partial amounts on expired orders', async () => {
    const refunded = makeOrder({
      status: OrderStatus.CANCELLED,
      paymentStatus: PaymentStatus.REFUNDED,
    });
    mockLookup(refunded, makeAttempt());
    let res = makeRes();
    await refundPayment(
      makeReq({
        note: 'Again',
        method: 'CASH',
        reference: 'RF-3',
      }),
      res
    );
    expect(res.status).toHaveBeenCalledWith(409);
    expect((res.json as jest.Mock).mock.calls[0][0]).toMatchObject({
      code: 'PAYMENT_ALREADY_REFUNDED',
    });

    jest.clearAllMocks();
    const expired = makeOrder();
    mockLookup(expired, makeAttempt());
    res = makeRes();
    await refundPayment(
      makeReq({
        note: 'Half',
        method: 'CASH',
        reference: 'RF-4',
        amount: 50,
      }),
      res
    );
    expect(res.status).toHaveBeenCalledWith(400);
    expect((res.json as jest.Mock).mock.calls[0][0]).toMatchObject({
      code: 'FULL_REFUND_ONLY',
    });
    expect(expired.save).not.toHaveBeenCalled();
  });

  it('keeps the normal paid-order refund path working', async () => {
    const order = makeOrder({
      status: OrderStatus.PAID,
      paymentStatus: PaymentStatus.PAID,
      paidAmount: 480,
      total: 480,
    });
    mockLookup(order, null);
    const res = makeRes();

    await refundPayment(
      makeReq({
        note: 'Returned to CBE',
        method: 'CBE',
        reference: 'RF-PAID-1',
      }),
      res
    );

    expect(res.status).toHaveBeenCalledWith(200);
    expect(order.paymentStatus).toBe(PaymentStatus.REFUNDED);
    expect(order.status).toBe(OrderStatus.CANCELLED);
    expect(order.refundedAmount).toBe(480);
    expect(createNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ latePayment: false }),
      })
    );
  });
});

describe('expired awaiting queue visibility', () => {
  const mockFindChain = () => {
    const lean = jest.fn(async () => []);
    const limit = jest.fn(() => ({ lean }));
    const sort = jest.fn(() => ({ limit }));
    return { sort };
  };

  it('includes expired FAILED and NEEDS_PROOF orders in the payment queue and summary', async () => {
    jest.restoreAllMocks();
    createNotificationMock.mockClear();

    const orderFind = jest
      .spyOn(Order, 'find')
      .mockReturnValue(mockFindChain() as any);
    const itemFind = jest.spyOn(OrderItem, 'find').mockReturnValue({
      lean: jest.fn(async () => []),
    } as any);
    const res = makeRes();

    await getPayments({ branchId: BRANCH_ID } as any, res);

    expect(res.status).toHaveBeenCalledWith(200);
    const awaitingQuery = orderFind.mock.calls[1][0] as any;
    const expiredClause = awaitingQuery.$or.find(
      (clause: any) => clause.status === OrderStatus.EXPIRED
    );
    expect(expiredClause.paymentStatus.$in).toEqual(
      expect.arrayContaining([
        PaymentStatus.UNPAID,
        PaymentStatus.FAILED,
        PaymentStatus.NEEDS_PROOF,
      ])
    );

    const countSpy = jest
      .spyOn(Order, 'countDocuments')
      .mockResolvedValue(0 as never);
    const summaryRes = makeRes();
    await getPaymentsSummary({ branchId: BRANCH_ID } as any, summaryRes);
    expect(summaryRes.status).toHaveBeenCalledWith(200);
    const summaryAwaitingQuery = countSpy.mock.calls[2][0] as any;
    const summaryExpiredClause = summaryAwaitingQuery.$or.find(
      (clause: any) => clause.status === OrderStatus.EXPIRED
    );
    expect(summaryExpiredClause.paymentStatus.$in).toEqual(
      expect.arrayContaining([
        PaymentStatus.UNPAID,
        PaymentStatus.FAILED,
        PaymentStatus.NEEDS_PROOF,
      ])
    );
    itemFind.mockRestore();
  });
});
