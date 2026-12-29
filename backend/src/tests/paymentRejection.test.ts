jest.mock('../utils/notification', () => ({
  createNotification: jest.fn(async () => ({ _id: 'notif-1' })),
}));

import Order, { OrderStatus, PaymentStatus } from '../models/Order';
import PaymentAttempt, { PaymentAttemptDecision } from '../models/PaymentAttempt';
import { NotificationType } from '../models/Notification';
import { rejectPayment } from '../controllers/paymentController';
import { serializePublicOrder } from '../services/orderView';
import { createNotification } from '../utils/notification';

const createNotificationMock = createNotification as jest.Mock;

const BRANCH_ID = '64b7c9a1f2a3b4c5d6e7f811';
const ORDER_ID = '64b7c9a1f2a3b4c5d6e7f812';
const STAFF_ID = '64b7c9a1f2a3b4c5d6e7f813';

const makeOrder = (overrides: Record<string, any> = {}) => {
  const order: any = {
    _id: ORDER_ID,
    branchId: BRANCH_ID,
    orderNumber: '20260101-4321',
    publicToken: 'token-1',
    status: OrderStatus.AWAITING_PAYMENT,
    paymentStatus: PaymentStatus.NEEDS_REVIEW,
    customerName: 'Hana',
    subtotal: 100,
    vat: 0,
    deliveryFee: 0,
    total: 100,
    createdAt: new Date('2026-01-01T10:00:00Z'),
    updatedAt: new Date('2026-01-01T10:00:00Z'),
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
    _id: 'attempt-1',
    orderId: ORDER_ID,
    bank: 'telebirr',
    reference: 'FT24ABC123',
    referenceRaw: 'FT24ABC123',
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

describe('customer-safe payment rejection', () => {
  it('keeps the internal audit note separate from the customer-safe reason', async () => {
    const order = makeOrder();
    const attempt = makeAttempt();
    mockLookup(order, attempt);
    const res = makeRes();

    await rejectPayment(
      {
        params: { orderId: ORDER_ID },
        body: {
          note: 'Suspicious screenshot — do not tell customer',
          rejectionReason: 'The transfer reference could not be confirmed.',
        },
        branchId: BRANCH_ID,
        user: { _id: STAFF_ID },
      } as any,
      res
    );

    expect(res.status).toHaveBeenCalledWith(200);
    expect(order.paymentStatus).toBe(PaymentStatus.FAILED);
    expect(order.reviewNote).toBe('Suspicious screenshot — do not tell customer');
    expect(order.rejectionReason).toBe(
      'The transfer reference could not be confirmed.'
    );
    expect(attempt.reviewDecision).toBe(PaymentAttemptDecision.REJECTED);
    expect(attempt.reviewNote).toBe('Suspicious screenshot — do not tell customer');
    expect(order.statusHistory.at(-1)).toMatchObject({
      status: OrderStatus.AWAITING_PAYMENT,
      code: 'PAYMENT_REJECTED',
      note: 'Payment rejected: Suspicious screenshot — do not tell customer',
    });
    expect(createNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        type: NotificationType.PAYMENT_FAILED,
        data: expect.objectContaining({
          note: 'Suspicious screenshot — do not tell customer',
        }),
      })
    );

    const publicPayload = serializePublicOrder(
      order,
      [],
      { _id: BRANCH_ID, name: 'Bole', paymentAccounts: [] },
      attempt
    );
    expect(publicPayload.paymentRejected).toBe(true);
    expect(publicPayload.rejectionReason).toBe(
      'The transfer reference could not be confirmed.'
    );
    expect(publicPayload.statusHistory).toEqual([
      {
        status: OrderStatus.AWAITING_PAYMENT,
        at: order.statusHistory[0].at,
        code: 'PAYMENT_REJECTED',
      },
    ]);
    const serialized = JSON.stringify(publicPayload);
    expect(serialized).not.toContain('Suspicious screenshot');
    expect(serialized).not.toContain(STAFF_ID);
  });

  it('clears the previous customer reason when a fresh reference is submitted', async () => {
    const order = makeOrder({
      paymentStatus: PaymentStatus.FAILED,
      rejectionReason: 'Old reason',
    });
    const attempt = makeAttempt({ reviewDecision: PaymentAttemptDecision.REJECTED });
    mockLookup(order, attempt);
    order.rejectionReason = undefined;
    order.paymentStatus = PaymentStatus.SUBMITTED;

    const publicPayload = serializePublicOrder(
      order,
      [],
      { _id: BRANCH_ID, name: 'Bole', paymentAccounts: [] },
      { ...attempt, reviewDecision: undefined }
    );
    expect(publicPayload.paymentRejected).toBe(false);
    expect(publicPayload.rejectionReason).toBeUndefined();
  });

  it('is idempotent on repeated one-click rejection', async () => {
    const order = makeOrder({ paymentStatus: PaymentStatus.FAILED });
    const attempt = makeAttempt({ reviewDecision: PaymentAttemptDecision.REJECTED });
    order.statusHistory = [
      {
        status: OrderStatus.AWAITING_PAYMENT,
        at: new Date(),
        note: 'Payment rejected',
        code: 'PAYMENT_REJECTED',
      },
    ];
    mockLookup(order, attempt);
    const res = makeRes();

    await rejectPayment(
      {
        params: { orderId: ORDER_ID },
        body: {},
        branchId: BRANCH_ID,
        user: { _id: STAFF_ID },
      } as any,
      res
    );

    expect(res.status).toHaveBeenCalledWith(200);
    expect(order.save).not.toHaveBeenCalled();
    expect(order.statusHistory).toHaveLength(1);
    expect(createNotificationMock).not.toHaveBeenCalled();
  });
});
