jest.mock('../utils/notification', () => ({
  createNotification: jest.fn(async () => ({ _id: 'notif-1' })),
}));

import OrderItem from '../models/OrderItem';
import Branch from '../models/Branch';
import PaymentAttempt from '../models/PaymentAttempt';
import Order, {
  CancelRequestStatus,
  OrderStatus,
  OrderType,
  PaymentStatus,
} from '../models/Order';
import { NotificationType } from '../models/Notification';
import {
  approveCancelRequest,
  cancelOrder,
  declineCancelRequest,
  requestCancelPublicOrder,
  withdrawCancelPublicOrder,
} from '../controllers/orderController';
import { createNotification } from '../utils/notification';

const createNotificationMock = createNotification as jest.Mock;

const BRANCH_ID = '64b7c9a1f2a3b4c5d6e7f801';
const ORDER_ID = '64b7c9a1f2a3b4c5d6e7f802';
const STAFF_ID = '64b7c9a1f2a3b4c5d6e7f803';

const makeOrder = (overrides: Record<string, any> = {}) => {
  const order: any = {
    _id: ORDER_ID,
    branchId: BRANCH_ID,
    orderNumber: '20260101-1234',
    publicToken: 'valid-public-token',
    orderType: OrderType.PICKUP,
    status: OrderStatus.AWAITING_PAYMENT,
    paymentStatus: PaymentStatus.UNPAID,
    customerName: 'Hana',
    subtotal: 100,
    vat: 13.04,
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

const makeRes = () => {
  const res: any = {};
  res.status = jest.fn(() => res);
  res.json = jest.fn(() => res);
  return res;
};

let findOrderSpy: jest.SpyInstance;
let findBranchSpy: jest.SpyInstance;
let findItemsSpy: jest.SpyInstance;
let findAttemptSpy: jest.SpyInstance;

const mockOrderLookup = (order: any) => {
  findOrderSpy.mockReturnValue(order);
  findBranchSpy.mockReturnValue({
    lean: jest.fn().mockResolvedValue({
      _id: BRANCH_ID,
      name: 'Bole',
      taxRate: 15,
      paymentAccounts: [],
    }),
  });
  findItemsSpy.mockReturnValue({ lean: jest.fn().mockResolvedValue([]) });
  findAttemptSpy.mockReturnValue({
    sort: jest.fn().mockReturnValue({
      lean: jest.fn().mockResolvedValue(null),
    }),
  });
};

beforeEach(() => {
  createNotificationMock.mockClear();
  findOrderSpy = jest.spyOn(Order, 'findOne');
  findBranchSpy = jest.spyOn(Branch, 'findById');
  findItemsSpy = jest.spyOn(OrderItem, 'find');
  findAttemptSpy = jest.spyOn(PaymentAttempt, 'findOne');
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('customer cancel request', () => {
  it('records the request without changing status and notifies staff', async () => {
    const order = makeOrder({ paymentStatus: PaymentStatus.SUBMITTED });
    mockOrderLookup(order);
    const req: any = {
      params: { token: 'valid-public-token' },
      body: { note: '  Ordered by mistake  ' },
    };
    const res = makeRes();

    await requestCancelPublicOrder(req, res);

    expect(order.save).toHaveBeenCalledTimes(1);
    expect(order.status).toBe(OrderStatus.AWAITING_PAYMENT);
    expect(order.cancelRequestedAt).toBeInstanceOf(Date);
    expect(order.cancelRequestNote).toBe('Ordered by mistake');
    expect(order.cancelRequestStatus).toBe(CancelRequestStatus.PENDING);
    expect(createNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        branchId: BRANCH_ID,
        type: NotificationType.ORDER_CANCEL_REQUESTED,
        data: expect.objectContaining({
          orderId: ORDER_ID,
          orderNumber: '20260101-1234',
          reason: 'Ordered by mistake',
          cancelRequestNote: 'Ordered by mistake',
          source: 'customer',
        }),
      })
    );
    expect(res.status).toHaveBeenCalledWith(200);
    const body = (res.json as jest.Mock).mock.calls[0][0];
    expect(body.success).toBe(true);
    expect(body.data.cancelRequestedAt).toBe(order.cancelRequestedAt);
    expect(body.data.cancelRequestNote).toBe('Ordered by mistake');
    expect(body.data.cancelRequestStatus).toBe(CancelRequestStatus.PENDING);
    expect(body.data.status).toBe(OrderStatus.AWAITING_PAYMENT);
  });

  it('supports an empty note and a paid order', async () => {
    const order = makeOrder({
      status: OrderStatus.PAID,
      paymentStatus: PaymentStatus.PAID,
    });
    mockOrderLookup(order);
    const res = makeRes();

    await requestCancelPublicOrder(
      { params: { token: 'valid-public-token' }, body: {} } as any,
      res
    );

    expect(order.cancelRequestedAt).toBeInstanceOf(Date);
    expect(order.cancelRequestNote).toBeUndefined();
    expect(res.status).toHaveBeenCalledWith(200);
    expect(createNotificationMock).toHaveBeenCalledTimes(1);
  });

  it('is idempotent: repeats return the order without re-notifying', async () => {
    const requestedAt = new Date('2026-01-01T11:00:00Z');
    const order = makeOrder({
      cancelRequestedAt: requestedAt,
      cancelRequestNote: 'Ordered by mistake',
    });
    mockOrderLookup(order);
    const res = makeRes();

    await requestCancelPublicOrder(
      { params: { token: 'valid-public-token' }, body: {} } as any,
      res
    );

    expect(order.save).not.toHaveBeenCalled();
    expect(createNotificationMock).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
    const body = (res.json as jest.Mock).mock.calls[0][0];
    expect(body.data.cancelRequestedAt).toBe(requestedAt);
  });

  it('rejects orders already past the cancellable stages', async () => {
    for (const status of [
      OrderStatus.PREPARING,
      OrderStatus.READY,
      OrderStatus.OUT_FOR_DELIVERY,
      OrderStatus.COMPLETED,
      OrderStatus.CANCELLED,
    ]) {
      jest.clearAllMocks();
      const order = makeOrder({ status });
      mockOrderLookup(order);
      const res = makeRes();

      await requestCancelPublicOrder(
        { params: { token: 'valid-public-token' }, body: {} } as any,
        res
      );

      expect(order.save).not.toHaveBeenCalled();
      expect(createNotificationMock).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(409);
      expect((res.json as jest.Mock).mock.calls[0][0]).toMatchObject({
        success: false,
        code: 'CANCEL_REQUEST_NOT_ALLOWED',
      });
    }
  });

  it('lazily expires an overdue unpaid order and refuses the request', async () => {
    const order = makeOrder({
      expiresAt: new Date('2026-01-01T09:00:00Z'),
    });
    mockOrderLookup(order);
    const res = makeRes();

    await requestCancelPublicOrder(
      { params: { token: 'valid-public-token' }, body: {} } as any,
      res
    );

    expect(order.status).toBe(OrderStatus.EXPIRED);
    expect(order.save).toHaveBeenCalledTimes(1);
    expect(order.cancelRequestedAt).toBeUndefined();
    expect(createNotificationMock).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(409);
  });

  it('returns 404 for an unknown token', async () => {
    findOrderSpy.mockReturnValue(null);
    const res = makeRes();

    await requestCancelPublicOrder(
      { params: { token: 'missing-token' }, body: {} } as any,
      res
    );

    expect(res.status).toHaveBeenCalledWith(404);
    expect(createNotificationMock).not.toHaveBeenCalled();
  });
});

describe('staff cancellation from a request notification', () => {
  it('can cancel an AWAITING_PAYMENT order and keeps the request audit fields', async () => {
    const requestedAt = new Date('2026-01-01T11:00:00Z');
    const order = makeOrder({
      cancelRequestedAt: requestedAt,
      cancelRequestNote: 'Ordered by mistake',
    });
    findOrderSpy.mockReturnValue(order);
    const req: any = {
      params: { id: ORDER_ID },
      body: { reason: 'Customer requested cancellation' },
      branchId: BRANCH_ID,
      user: { _id: STAFF_ID },
    };
    const res = makeRes();

    await cancelOrder(req, res);

    expect(findOrderSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        status: {
          $in: expect.arrayContaining([
            OrderStatus.AWAITING_PAYMENT,
            OrderStatus.PAID,
          ]),
        },
      })
    );
    expect(order.status).toBe(OrderStatus.CANCELLED);
    expect(order.cancelReason).toBe('Customer requested cancellation');
    expect(order.cancelRequestedAt).toBe(requestedAt);
    expect(order.statusHistory[0]).toMatchObject({
      status: OrderStatus.CANCELLED,
      note: 'Customer requested cancellation',
    });
    expect(createNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({ type: NotificationType.ORDER_CANCELLED })
    );
    expect(res.status).toHaveBeenCalledWith(200);
  });
});


describe('customer cancellation lifecycle', () => {
  it('cancels an unpaid order immediately with no staff round-trip', async () => {
    const order = makeOrder();
    mockOrderLookup(order);
    const res = makeRes();

    await requestCancelPublicOrder(
      { params: { token: 'valid-public-token' }, body: { note: 'Changed mind' } } as any,
      res
    );

    expect(order.save).toHaveBeenCalledTimes(1);
    expect(order.status).toBe(OrderStatus.CANCELLED);
    expect(order.cancelledAt).toBeInstanceOf(Date);
    expect(order.cancelReason).toBe('Cancelled by customer');
    expect(order.cancelRequestStatus).toBe(CancelRequestStatus.APPROVED);
    expect(order.cancelRequestResolvedAt).toBeInstanceOf(Date);
    expect(order.statusHistory[0]).toMatchObject({
      status: OrderStatus.CANCELLED,
      code: 'CUSTOMER_CANCELLED',
    });
    expect(createNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({
        type: NotificationType.ORDER_CANCELLED,
        data: expect.objectContaining({ source: 'customer' }),
      })
    );
    expect(res.status).toHaveBeenCalledWith(200);
    const body = (res.json as jest.Mock).mock.calls[0][0];
    expect(body.data.status).toBe(OrderStatus.CANCELLED);
    expect(body.data.cancelRequestStatus).toBe(CancelRequestStatus.APPROVED);
  });

  it('also self-cancels a FAILED unpaid order immediately', async () => {
    const order = makeOrder({ paymentStatus: PaymentStatus.FAILED });
    mockOrderLookup(order);
    const res = makeRes();

    await requestCancelPublicOrder(
      { params: { token: 'valid-public-token' }, body: {} } as any,
      res
    );

    expect(order.status).toBe(OrderStatus.CANCELLED);
    expect(order.cancelRequestStatus).toBe(CancelRequestStatus.APPROVED);
  });

  it('blocks a new request after staff declined a previous one', async () => {
    const order = makeOrder({
      paymentStatus: PaymentStatus.PAID,
      status: OrderStatus.PAID,
      cancelRequestedAt: new Date('2026-01-01T11:00:00Z'),
      cancelRequestStatus: CancelRequestStatus.DECLINED,
    });
    mockOrderLookup(order);
    const res = makeRes();

    await requestCancelPublicOrder(
      { params: { token: 'valid-public-token' }, body: {} } as any,
      res
    );

    expect(order.save).not.toHaveBeenCalled();
    expect(createNotificationMock).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(409);
    expect((res.json as jest.Mock).mock.calls[0][0]).toMatchObject({
      success: false,
      code: 'CANCEL_REQUEST_DECLINED',
    });
  });

  it('withdraws a pending request and allows a fresh request later', async () => {
    const order = makeOrder({
      paymentStatus: PaymentStatus.NEEDS_REVIEW,
      cancelRequestedAt: new Date('2026-01-01T11:00:00Z'),
      cancelRequestStatus: CancelRequestStatus.PENDING,
    });
    mockOrderLookup(order);
    const res = makeRes();

    await withdrawCancelPublicOrder(
      { params: { token: 'valid-public-token' }, body: {} } as any,
      res
    );

    expect(order.save).toHaveBeenCalledTimes(1);
    expect(order.cancelRequestStatus).toBe(CancelRequestStatus.WITHDRAWN);
    expect(order.cancelRequestResolvedAt).toBeInstanceOf(Date);
    expect(res.status).toHaveBeenCalledWith(200);
    const body = (res.json as jest.Mock).mock.calls[0][0];
    expect(body.data.cancelRequestStatus).toBe(CancelRequestStatus.WITHDRAWN);
  });

  it('refuses to withdraw when no request is pending', async () => {
    const order = makeOrder();
    mockOrderLookup(order);
    const res = makeRes();

    await withdrawCancelPublicOrder(
      { params: { token: 'valid-public-token' }, body: {} } as any,
      res
    );

    expect(order.save).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(409);
    expect((res.json as jest.Mock).mock.calls[0][0]).toMatchObject({
      code: 'NO_PENDING_CANCEL_REQUEST',
    });
  });
});

describe('staff resolution of cancellation requests', () => {
  it('approves a pending request, cancels the order, and notifies staff', async () => {
    const order = makeOrder({
      status: OrderStatus.PAID,
      paymentStatus: PaymentStatus.PAID,
      cancelRequestedAt: new Date('2026-01-01T11:00:00Z'),
      cancelRequestNote: 'Ordered by mistake',
      cancelRequestStatus: CancelRequestStatus.PENDING,
    });
    findOrderSpy.mockReturnValue(order);
    const res = makeRes();

    await approveCancelRequest(
      {
        params: { id: ORDER_ID },
        body: { note: 'Approved, refund pending' },
        branchId: BRANCH_ID,
        user: { _id: STAFF_ID },
      } as any,
      res
    );

    expect(order.save).toHaveBeenCalledTimes(1);
    expect(order.status).toBe(OrderStatus.CANCELLED);
    expect(order.cancelRequestStatus).toBe(CancelRequestStatus.APPROVED);
    expect(order.cancelRequestResolvedAt).toBeInstanceOf(Date);
    expect(order.cancelRequestResolvedBy).toBe(STAFF_ID);
    expect(order.cancelRequestDecisionNote).toBe('Approved, refund pending');
    expect(order.cancelReason).toBe('Approved, refund pending');
    expect(order.statusHistory[0]).toMatchObject({
      status: OrderStatus.CANCELLED,
      code: 'CANCEL_REQUEST_APPROVED',
    });
    expect(createNotificationMock).toHaveBeenCalledWith(
      expect.objectContaining({ type: NotificationType.ORDER_CANCELLED })
    );
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('declines a pending request without changing the order status', async () => {
    const order = makeOrder({
      status: OrderStatus.PAID,
      paymentStatus: PaymentStatus.PAID,
      cancelRequestedAt: new Date('2026-01-01T11:00:00Z'),
      cancelRequestStatus: CancelRequestStatus.PENDING,
    });
    findOrderSpy.mockReturnValue(order);
    const res = makeRes();

    await declineCancelRequest(
      {
        params: { id: ORDER_ID },
        body: { note: 'Already in the kitchen' },
        branchId: BRANCH_ID,
        user: { _id: STAFF_ID },
      } as any,
      res
    );

    expect(order.save).toHaveBeenCalledTimes(1);
    expect(order.status).toBe(OrderStatus.PAID);
    expect(order.cancelRequestStatus).toBe(CancelRequestStatus.DECLINED);
    expect(order.cancelRequestResolvedAt).toBeInstanceOf(Date);
    expect(order.cancelRequestResolvedBy).toBe(STAFF_ID);
    expect(order.cancelRequestDecisionNote).toBe('Already in the kitchen');
    expect(createNotificationMock).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(200);
  });

  it('rejects approve/decline when there is no pending request', async () => {
    for (const handler of [approveCancelRequest, declineCancelRequest]) {
      jest.clearAllMocks();
      const order = makeOrder({ status: OrderStatus.PAID, paymentStatus: PaymentStatus.PAID });
      findOrderSpy.mockReturnValue(order);
      const res = makeRes();

      await handler(
        {
          params: { id: ORDER_ID },
          body: {},
          branchId: BRANCH_ID,
          user: { _id: STAFF_ID },
        } as any,
        res
      );

      expect(order.save).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(409);
      expect((res.json as jest.Mock).mock.calls[0][0]).toMatchObject({
        code: 'NO_PENDING_CANCEL_REQUEST',
      });
    }
  });

  it('resolves a pending request as APPROVED when staff cancels directly', async () => {
    const order = makeOrder({
      cancelRequestedAt: new Date('2026-01-01T11:00:00Z'),
      cancelRequestStatus: CancelRequestStatus.PENDING,
    });
    findOrderSpy.mockReturnValue(order);
    const res = makeRes();

    await cancelOrder(
      {
        params: { id: ORDER_ID },
        body: { reason: 'Customer requested cancellation' },
        branchId: BRANCH_ID,
        user: { _id: STAFF_ID },
      } as any,
      res
    );

    expect(order.cancelRequestStatus).toBe(CancelRequestStatus.APPROVED);
    expect(order.cancelRequestResolvedAt).toBeInstanceOf(Date);
    expect(order.cancelRequestResolvedBy).toBe(STAFF_ID);
    expect(order.statusHistory[0]).toMatchObject({
      code: 'STAFF_CANCELLED',
      note: 'Customer requested cancellation',
    });
  });
});
