/**
 * Critical-path E2E smoke test.
 *
 * Drives the real Express app against a real MongoDB instance through the
 * customer + staff journey:
 *
 *   public menu → quote → create order (AWAITING_PAYMENT)
 *   → submit payment reference (Verify.ET unavailable → NEEDS_REVIEW)
 *   → payment queue → manual approve (PAID)
 *   → kitchen board → PREPARING → READY → COMPLETED
 *   → public tracking reflects every step
 *
 * Requires a reachable test database (CI runs it against the mongo:7 service).
 * Verify.ET is mocked as unconfigured so the smoke test never depends on an
 * external network call and deterministically exercises manual review.
 */
jest.mock('../services/verify/verifyEt', () => ({
  verifyEtProvider: {
    isConfigured: () => false,
    submit: jest.fn(async () => {
      throw new Error('Verify.ET must not be called by the offline smoke test');
    }),
    getRequest: jest.fn(async () => {
      throw new Error('Verify.ET must not be called by the offline smoke test');
    }),
  },
}));

jest.mock('../services/notify/push', () => ({
  isPushConfigured: jest.fn(() => false),
  getVapidPublicKey: jest.fn(() => ''),
  sendWebPush: jest.fn(async () => ({
    ok: false,
    skipped: true,
    error: 'Web Push is not configured',
  })),
}));

import request from 'supertest';
import app from '../app';
import { connect, closeDatabase, clearDatabase } from './setup';
import Branch from '../models/Branch';
import Category from '../models/Category';
import Food from '../models/Food';
import User, { UserRole } from '../models/User';
import { OrderStatus, OrderType, PaymentStatus } from '../models/Order';

// The smoke journey makes many sequential round trips. Local/CI Mongo finishes
// in a few seconds, but a remote Atlas test database can take around a minute.
jest.setTimeout(120_000);

beforeAll(async () => await connect());
afterEach(async () => await clearDatabase());
afterAll(async () => await closeDatabase());

const sessionCookieOf = (res: request.Response): string => {
  const raw = res.headers['set-cookie'] as unknown;
  const cookies = Array.isArray(raw) ? raw : raw ? [String(raw)] : [];
  const session = cookies.find((cookie) => cookie.startsWith('lc_admin_session='));
  if (!session) throw new Error('Expected admin session cookie');
  return session.split(';')[0];
};

const idOf = (record: { id?: unknown; _id?: unknown }): string =>
  String(record.id ?? record._id);

describe('Critical-path E2E smoke', () => {
  it('runs menu → order → payment submit → manual approve → kitchen board → tracking', async () => {
    // ── Seed a minimal branch, menu, and branch admin ─────────────────────
    const branch = await Branch.create({
      name: 'Luxury Café — Smoke',
      slug: 'smoke-bole',
      taxRate: 15,
      isOpen: true,
      isAcceptingOrders: true,
      isActive: true,
      paymentAccounts: [
        {
          provider: 'TELEBIRR',
          accountName: 'Luxury Café Smoke',
          accountNumber: '0911000101',
          isDefault: true,
          instructions: 'Send the exact total, then submit the transaction reference.',
        },
      ],
    });
    const branchId = String(branch._id);

    const category = await Category.create({
      branchId: branch._id,
      name: 'Main Dishes',
      displayOrder: 0,
      isActive: true,
    });
    await Food.create({
      branchId: branch._id,
      categoryId: category._id,
      name: 'Doro Wat',
      price: 420,
      isAvailable: true,
      isSoldOut: false,
    });

    await User.create({
      name: 'Smoke Branch Admin',
      email: 'smoke-admin@example.com',
      passwordHash: 'SmokePass123!',
      role: UserRole.ADMIN,
      branchIds: [branch._id],
    });

    // ── 1. Customer menu is public and exposes the branch's dishes ────────
    const branchesRes = await request(app).get('/api/menu/branches');
    expect(branchesRes.statusCode).toBe(200);
    expect(branchesRes.body.data.map((b: any) => b.slug)).toContain('smoke-bole');

    const menuRes = await request(app).get('/api/menu?slug=smoke-bole');
    expect(menuRes.statusCode).toBe(200);
    const menuFood = menuRes.body.data.foods.find((f: any) => f.name === 'Doro Wat');
    expect(menuFood).toBeDefined();
    expect(menuFood.price).toBe(420);
    const foodId = idOf(menuFood);

    // ── 2. Server-priced quote matches the menu price ─────────────────────
    const quoteRes = await request(app).post('/api/public/orders/quote').send({
      branchSlug: 'smoke-bole',
      orderType: OrderType.PICKUP,
      items: [{ foodId, quantity: 2 }],
    });
    expect(quoteRes.statusCode).toBe(200);
    expect(quoteRes.body.data.total).toBe(840);
    expect(quoteRes.body.data.subtotal).toBe(840);
    expect(quoteRes.body.data.itemCount).toBe(2);

    // ── 3. Create a pay-first order (AWAITING_PAYMENT, never on board yet) ─
    const createRes = await request(app).post('/api/public/orders').send({
      branchSlug: 'smoke-bole',
      orderType: OrderType.PICKUP,
      customerName: 'Smoke Tester',
      customerPhone: '0911223344',
      items: [{ foodId, quantity: 2 }],
      notes: 'Critical-path smoke test',
      clientRequestId: 'smoke-request-0001',
    });
    expect(createRes.statusCode).toBe(201);
    const created = createRes.body.data;
    expect(created.status).toBe(OrderStatus.AWAITING_PAYMENT);
    expect(created.paymentStatus).toBe(PaymentStatus.UNPAID);
    expect(created.total).toBe(840);
    expect(created.items).toHaveLength(1);
    expect(created.branch.paymentAccounts[0].accountNumber).toBe('0911000101');

    const orderId = String(created.id);
    const publicToken = String(created.publicToken);

    // ── 4. Staff login uses the HttpOnly session cookie ───────────────────
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'smoke-admin@example.com', password: 'SmokePass123!' });
    expect(loginRes.statusCode).toBe(200);
    const cookie = sessionCookieOf(loginRes);

    const boardBeforePay = await request(app)
      .get('/api/admin/orders')
      .set('Cookie', cookie)
      .set('x-branch-id', branchId);
    expect(boardBeforePay.statusCode).toBe(200);
    expect(boardBeforePay.body.data.orders.map(idOf)).not.toContain(orderId);

    // Approval without a payment attempt is blocked — cash is the audited
    // exception path for no-attempt payments.
    const noAttemptApprove = await request(app)
      .post(`/api/admin/payments/${orderId}/approve`)
      .set('Cookie', cookie)
      .set('x-branch-id', branchId)
      .send({});
    expect(noAttemptApprove.statusCode).toBe(409);
    expect(noAttemptApprove.body.code).toBe('NO_PAYMENT_ATTEMPT');

    // ── 5. Customer submits a payment reference ───────────────────────────
    const payRes = await request(app)
      .post(`/api/public/orders/${publicToken}/payment`)
      .send({
        bank: 'telebirr',
        reference: 'SMOKE-REF-9001',
        phone: '0911223344',
      });
    expect(payRes.statusCode).toBe(200);
    expect(payRes.body.data.status).toBe(OrderStatus.AWAITING_PAYMENT);
    expect(payRes.body.data.paymentStatus).toBe(PaymentStatus.NEEDS_REVIEW);
    expect(payRes.body.data.latestPaymentAttempt).toMatchObject({
      bank: 'telebirr',
      reference: 'SMOKE-REF-9001',
      verifyStatus: 'ERROR',
    });

    // Still unpaid: never exposed on the kitchen board.
    const boardStillUnpaid = await request(app)
      .get('/api/admin/orders')
      .set('Cookie', cookie)
      .set('x-branch-id', branchId);
    expect(boardStillUnpaid.body.data.orders.map(idOf)).not.toContain(orderId);

    // ── 6. Payment appears in the review queue ────────────────────────────
    const queueRes = await request(app)
      .get('/api/admin/payments')
      .set('Cookie', cookie)
      .set('x-branch-id', branchId);
    expect(queueRes.statusCode).toBe(200);
    const queued = queueRes.body.data.queue.find(
      (order: any) => idOf(order) === orderId
    );
    expect(queued).toBeDefined();
    expect(queued.latestAttempt.referenceRaw).toBe('SMOKE-REF-9001');

    // ── 7. Staff manually approves the payment ────────────────────────────
    const approveRes = await request(app)
      .post(`/api/admin/payments/${orderId}/approve`)
      .set('Cookie', cookie)
      .set('x-branch-id', branchId)
      .send({ note: 'Smoke test manual approval', confirmMismatch: true });
    expect(approveRes.statusCode).toBe(200);
    expect(approveRes.body.data.status).toBe(OrderStatus.PAID);
    expect(approveRes.body.data.paymentStatus).toBe(PaymentStatus.PAID);
    expect(approveRes.body.data.paymentReference).toBe('SMOKE-REF-9001');
    expect(approveRes.body.data.paymentMethod).toBe('TELEBIRR');

    // ── 8. Paid order appears on the kitchen board ────────────────────────
    const boardAfterPay = await request(app)
      .get('/api/admin/orders')
      .set('Cookie', cookie)
      .set('x-branch-id', branchId);
    expect(boardAfterPay.statusCode).toBe(200);
    const boardOrder = boardAfterPay.body.data.orders.find(
      (order: any) => idOf(order) === orderId
    );
    expect(boardOrder).toBeDefined();
    expect(boardOrder.status).toBe(OrderStatus.PAID);
    expect(boardOrder.items).toHaveLength(1);

    // ── 9. Kitchen moves the order through preparation → ready → completed ─
    const setStatus = async (status: OrderStatus) => {
      const res = await request(app)
        .patch(`/api/admin/orders/${orderId}/status`)
        .set('Cookie', cookie)
        .set('x-branch-id', branchId)
        .send({ status, note: `Smoke test: ${status}` });
      expect(res.statusCode).toBe(200);
      expect(res.body.data.status).toBe(status);
    };

    await setStatus(OrderStatus.PREPARING);
    const trackingPreparing = await request(app).get(
      `/api/public/orders/${publicToken}`
    );
    expect(trackingPreparing.statusCode).toBe(200);
    expect(trackingPreparing.body.data.status).toBe(OrderStatus.PREPARING);
    expect(trackingPreparing.body.data.paymentStatus).toBe(PaymentStatus.PAID);
    expect(
      trackingPreparing.body.data.statusHistory.map((entry: any) => entry.status)
    ).toEqual(
      expect.arrayContaining([
        OrderStatus.AWAITING_PAYMENT,
        OrderStatus.PAID,
        OrderStatus.PREPARING,
      ])
    );

    await setStatus(OrderStatus.READY);
    const trackingReady = await request(app).get(
      `/api/public/orders/${publicToken}`
    );
    expect(trackingReady.statusCode).toBe(200);
    expect(trackingReady.body.data.status).toBe(OrderStatus.READY);

    await setStatus(OrderStatus.COMPLETED);
    const trackingDone = await request(app).get(
      `/api/public/orders/${publicToken}`
    );
    expect(trackingDone.statusCode).toBe(200);
    expect(trackingDone.body.data.status).toBe(OrderStatus.COMPLETED);
    expect(trackingDone.body.data.paymentStatus).toBe(PaymentStatus.PAID);
    expect(trackingDone.body.data.paymentReference).toBe('SMOKE-REF-9001');
    expect(
      trackingDone.body.data.statusHistory.map((entry: any) => entry.status)
    ).toEqual(
      expect.arrayContaining([
        OrderStatus.PREPARING,
        OrderStatus.READY,
        OrderStatus.COMPLETED,
      ])
    );

    // ── 10. Customer cancellation lifecycle ───────────────────────────────
    // Unpaid orders with no payment under review self-cancel immediately.
    const cancelCreate = await request(app).post('/api/public/orders').send({
      branchSlug: 'smoke-bole',
      orderType: OrderType.PICKUP,
      customerName: 'Smoke Canceller',
      customerPhone: '0911223355',
      items: [{ foodId, quantity: 1 }],
      clientRequestId: 'smoke-request-0002',
    });
    expect(cancelCreate.statusCode).toBe(201);
    const cancelToken = String(cancelCreate.body.data.publicToken);
    expect(cancelCreate.body.data.status).toBe(OrderStatus.AWAITING_PAYMENT);

    const cancelReq = await request(app)
      .post(`/api/public/orders/${cancelToken}/cancel-request`)
      .send({ note: 'Ordered by mistake' });
    expect(cancelReq.statusCode).toBe(200);
    expect(cancelReq.body.data.status).toBe(OrderStatus.CANCELLED);
    expect(cancelReq.body.data.cancelRequestStatus).toBe('APPROVED');
    expect(cancelReq.body.data.cancelRequestedAt).toBeTruthy();
    expect(cancelReq.body.data.cancelRequestNote).toBe('Ordered by mistake');

    const cancelTracking = await request(app).get(
      `/api/public/orders/${cancelToken}`
    );
    expect(cancelTracking.statusCode).toBe(200);
    expect(cancelTracking.body.data.status).toBe(OrderStatus.CANCELLED);
    expect(cancelTracking.body.data.cancelRequestStatus).toBe('APPROVED');
    expect(cancelTracking.body.data.cancelRequestNote).toBe('Ordered by mistake');

    // Under-review orders need staff resolution: pending → withdraw → pending
    // → decline, and a declined request blocks a repeat.
    const reviewCancelCreate = await request(app).post('/api/public/orders').send({
      branchSlug: 'smoke-bole',
      orderType: OrderType.PICKUP,
      customerName: 'Smoke Reviewer Cancel',
      customerPhone: '0911223356',
      items: [{ foodId, quantity: 1 }],
      clientRequestId: 'smoke-request-0002b',
    });
    const reviewCancelId = String(reviewCancelCreate.body.data.id);
    const reviewCancelToken = String(reviewCancelCreate.body.data.publicToken);
    const reviewCancelPay = await request(app)
      .post(`/api/public/orders/${reviewCancelToken}/payment`)
      .send({ bank: 'telebirr', reference: 'SMOKE-CANCEL-9003', phone: '0911223356' });
    expect(reviewCancelPay.statusCode).toBe(200);
    expect(reviewCancelPay.body.data.paymentStatus).toBe(PaymentStatus.NEEDS_REVIEW);

    const pendingReq = await request(app)
      .post(`/api/public/orders/${reviewCancelToken}/cancel-request`)
      .send({ note: 'Please cancel my order' });
    expect(pendingReq.statusCode).toBe(200);
    expect(pendingReq.body.data.status).toBe(OrderStatus.AWAITING_PAYMENT);
    expect(pendingReq.body.data.cancelRequestStatus).toBe('PENDING');

    const repeatReq = await request(app)
      .post(`/api/public/orders/${reviewCancelToken}/cancel-request`)
      .send({});
    expect(repeatReq.statusCode).toBe(200);
    expect(repeatReq.body.data.cancelRequestStatus).toBe('PENDING');
    expect(repeatReq.body.data.cancelRequestedAt).toBe(
      pendingReq.body.data.cancelRequestedAt
    );

    const withdrawRes = await request(app)
      .post(`/api/public/orders/${reviewCancelToken}/cancel-request/withdraw`)
      .send({});
    expect(withdrawRes.statusCode).toBe(200);
    expect(withdrawRes.body.data.cancelRequestStatus).toBe('WITHDRAWN');

    const reReq = await request(app)
      .post(`/api/public/orders/${reviewCancelToken}/cancel-request`)
      .send({ note: 'Actually please cancel' });
    expect(reReq.statusCode).toBe(200);
    expect(reReq.body.data.cancelRequestStatus).toBe('PENDING');

    const declineRes = await request(app)
      .post(`/api/admin/orders/${reviewCancelId}/cancel-request/decline`)
      .set('Cookie', cookie)
      .set('x-branch-id', branchId)
      .send({ note: 'Payment is already being verified' });
    expect(declineRes.statusCode).toBe(200);
    expect(declineRes.body.data.status).toBe(OrderStatus.AWAITING_PAYMENT);
    expect(declineRes.body.data.cancelRequestStatus).toBe('DECLINED');
    expect(declineRes.body.data.cancelRequestDecisionNote).toBe(
      'Payment is already being verified'
    );

    const trackingDeclined = await request(app).get(
      `/api/public/orders/${reviewCancelToken}`
    );
    expect(trackingDeclined.body.data.cancelRequestStatus).toBe('DECLINED');
    expect(trackingDeclined.body.data.cancelRequestDecisionNote).toBe(
      'Payment is already being verified'
    );

    const blockedRepeat = await request(app)
      .post(`/api/public/orders/${reviewCancelToken}/cancel-request`)
      .send({});
    expect(blockedRepeat.statusCode).toBe(409);
    expect(blockedRepeat.body.code).toBe('CANCEL_REQUEST_DECLINED');

    // Staff can approve a pending under-review request directly.
    const approveCancelCreate = await request(app).post('/api/public/orders').send({
      branchSlug: 'smoke-bole',
      orderType: OrderType.PICKUP,
      customerName: 'Smoke Approve Cancel',
      customerPhone: '0911223357',
      items: [{ foodId, quantity: 1 }],
      clientRequestId: 'smoke-request-0002c',
    });
    const approveCancelId = String(approveCancelCreate.body.data.id);
    const approveCancelToken = String(approveCancelCreate.body.data.publicToken);
    await request(app)
      .post(`/api/public/orders/${approveCancelToken}/payment`)
      .send({ bank: 'telebirr', reference: 'SMOKE-CANCEL-9004', phone: '0911223357' });
    const approvePending = await request(app)
      .post(`/api/public/orders/${approveCancelToken}/cancel-request`)
      .send({ note: 'No longer needed' });
    expect(approvePending.body.data.cancelRequestStatus).toBe('PENDING');

    const approveCancelRes = await request(app)
      .post(`/api/admin/orders/${approveCancelId}/cancel-request/approve`)
      .set('Cookie', cookie)
      .set('x-branch-id', branchId)
      .send({ note: 'Cancelled as requested' });
    expect(approveCancelRes.statusCode).toBe(200);
    expect(approveCancelRes.body.data.status).toBe(OrderStatus.CANCELLED);
    expect(approveCancelRes.body.data.cancelRequestStatus).toBe('APPROVED');
    expect(approveCancelRes.body.data.cancelRequestDecisionNote).toBe(
      'Cancelled as requested'
    );

    // ── 11. One-click payment rejection (no reason required) ──────────────
    const rejectCreate = await request(app).post('/api/public/orders').send({
      branchSlug: 'smoke-bole',
      orderType: OrderType.PICKUP,
      customerName: 'Smoke Rejectee',
      customerPhone: '0911223366',
      items: [{ foodId, quantity: 1 }],
      clientRequestId: 'smoke-request-0003',
    });
    expect(rejectCreate.statusCode).toBe(201);
    const rejectOrderId = String(rejectCreate.body.data.id);
    const rejectToken = String(rejectCreate.body.data.publicToken);

    const rejectPay = await request(app)
      .post(`/api/public/orders/${rejectToken}/payment`)
      .send({
        bank: 'telebirr',
        reference: 'SMOKE-REJECT-9002',
        phone: '0911223366',
      });
    expect(rejectPay.statusCode).toBe(200);
    expect(rejectPay.body.data.paymentStatus).toBe(PaymentStatus.NEEDS_REVIEW);

    const rejectRes = await request(app)
      .post(`/api/admin/payments/${rejectOrderId}/reject`)
      .set('Cookie', cookie)
      .set('x-branch-id', branchId)
      .send({});
    expect(rejectRes.statusCode).toBe(200);
    expect(rejectRes.body.data.paymentStatus).toBe(PaymentStatus.FAILED);
    expect(rejectRes.body.data.status).toBe(OrderStatus.AWAITING_PAYMENT);
    expect(rejectRes.body.data.reviewNote).toBeUndefined();
    expect(
      rejectRes.body.data.statusHistory.some(
        (entry: any) =>
          entry.note === 'Payment rejected' && entry.code === 'PAYMENT_REJECTED'
      )
    ).toBe(true);

    const queueAfterReject = await request(app)
      .get('/api/admin/payments')
      .set('Cookie', cookie)
      .set('x-branch-id', branchId);
    expect(queueAfterReject.statusCode).toBe(200);
    expect(
      queueAfterReject.body.data.queue.map((order: any) => idOf(order))
    ).not.toContain(rejectOrderId);

    // The summary badge endpoint must aggregate the same scoped lists.
    const summaryAfterReject = await request(app)
      .get('/api/admin/payments/summary')
      .set('Cookie', cookie)
      .set('x-branch-id', branchId);
    expect(summaryAfterReject.statusCode).toBe(200);
    expect(summaryAfterReject.body.data.queueCount).toBe(
      queueAfterReject.body.data.queue.length
    );
    expect(summaryAfterReject.body.data.awaitingCount).toBe(
      queueAfterReject.body.data.awaiting.length
    );
    expect(summaryAfterReject.body.data.awaitingCount).toBeGreaterThanOrEqual(1);

    // One-click rejection is idempotent: a second click must not duplicate
    // the audit entry.
    const secondReject = await request(app)
      .post(`/api/admin/payments/${rejectOrderId}/reject`)
      .set('Cookie', cookie)
      .set('x-branch-id', branchId)
      .send({});
    expect(secondReject.statusCode).toBe(200);
    expect(
      secondReject.body.data.statusHistory.filter(
        (entry: any) => entry.note === 'Payment rejected'
      )
    ).toHaveLength(1);

    const rejectTracking = await request(app).get(
      `/api/public/orders/${rejectToken}`
    );
    expect(rejectTracking.statusCode).toBe(200);
    expect(rejectTracking.body.data.paymentStatus).toBe(PaymentStatus.FAILED);
    expect(rejectTracking.body.data.status).toBe(OrderStatus.AWAITING_PAYMENT);
    expect(rejectTracking.body.data.paymentRejected).toBe(true);
    expect(rejectTracking.body.data.rejectionReason).toBeUndefined();
    expect(
      rejectTracking.body.data.statusHistory.some(
        (entry: any) => entry.code === 'PAYMENT_REJECTED'
      )
    ).toBe(true);
    for (const entry of rejectTracking.body.data.statusHistory) {
      expect(entry).not.toHaveProperty('note');
      expect(entry).not.toHaveProperty('by');
    }
    expect(JSON.stringify(rejectTracking.body.data)).not.toContain('Payment rejected');
  });
});
