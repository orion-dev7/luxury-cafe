jest.mock('../utils/notification', () => ({
  createNotification: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../controllers/sseController', () => ({
  broadcastToAdmin: jest.fn(),
}));

import mongoose from 'mongoose';
import { OrderStatus, PaymentStatus } from '../models/Order';
import Branch from '../models/Branch';
import PaymentAttempt from '../models/PaymentAttempt';
import {
  PaymentServiceError,
  applyEvaluation,
  submitReference,
} from '../services/paymentService';
import type { VerificationProvider } from '../services/verify/provider';

const makeOrder = (overrides: Record<string, unknown> = {}) =>
  ({
    _id: new mongoose.Types.ObjectId(),
    branchId: new mongoose.Types.ObjectId(),
    orderNumber: 'BOLE-0001',
    status: OrderStatus.AWAITING_PAYMENT,
    paymentStatus: PaymentStatus.UNPAID,
    total: 500,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    statusHistory: [],
    save: jest.fn().mockResolvedValue(undefined),
    ...overrides,
  }) as any;

const provider = (overrides: Partial<VerificationProvider> = {}): VerificationProvider => ({
  isConfigured: () => true,
  submit: jest.fn(),
  getRequest: jest.fn(),
  ...overrides,
});

const mockBranch = (accountNumber = '0911000101') =>
  jest.spyOn(Branch, 'findById').mockReturnValue({
    lean: jest.fn().mockResolvedValue({
      _id: new mongoose.Types.ObjectId(),
      paymentAccounts: [
        { provider: 'TELEBIRR', accountNumber, isDefault: true },
      ],
    }),
  } as any);

const mockAttemptCreate = () =>
  jest.spyOn(PaymentAttempt, 'create').mockImplementation(async (doc: any) => ({
    ...doc,
    save: jest.fn().mockResolvedValue(undefined),
  }) as any);

describe('paymentService.submitReference', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('blocks a reused transaction reference across branches, days and banks (normalized duplicate)', async () => {
    const order = makeOrder();
    const findOneSpy = jest.spyOn(PaymentAttempt, 'findOne').mockReturnValue({
      // Would belong to another branch/day/bank — the lookup must still find it.
      lean: jest.fn().mockResolvedValue({
        _id: 'existing',
        branchId: new mongoose.Types.ObjectId(),
        bank: 'cbe',
        reference: 'FT24ABC123',
      }),
    } as any);
    const createSpy = jest.spyOn(PaymentAttempt, 'create').mockResolvedValue({} as any);

    await expect(
      submitReference({
        order,
        bank: 'telebirr',
        reference: 'ft 24-abc 123',
        provider: provider(),
      })
    ).rejects.toMatchObject({
      code: 'DUPLICATE_REFERENCE',
      status: 409,
    });
    expect(findOneSpy).toHaveBeenCalledWith({ reference: 'FT24ABC123' });
    expect(order.save).not.toHaveBeenCalled();
    expect(createSpy).not.toHaveBeenCalled();
  });

  it('maps a concurrent duplicate-reference index error (11000) to DUPLICATE_REFERENCE', async () => {
    const order = makeOrder();
    jest.spyOn(PaymentAttempt, 'findOne').mockReturnValue({
      lean: jest.fn().mockResolvedValue(null),
    } as any);
    mockBranch();
    const duplicateError: any = new Error('E11000 duplicate key error');
    duplicateError.code = 11000;
    duplicateError.keyValue = { reference: 'FT24ABC123' };
    jest.spyOn(PaymentAttempt, 'create').mockRejectedValue(duplicateError);

    await expect(
      submitReference({
        order,
        bank: 'telebirr',
        reference: 'FT24ABC123',
        provider: provider(),
      })
    ).rejects.toMatchObject({
      code: 'DUPLICATE_REFERENCE',
      status: 409,
    });
    expect(order.save).not.toHaveBeenCalled();
  });

  it('sends an unavailable provider to NEEDS_REVIEW instead of losing the order', async () => {
    const order = makeOrder();
    jest.spyOn(PaymentAttempt, 'findOne').mockReturnValue({
      lean: jest.fn().mockResolvedValue(null),
    } as any);
    mockBranch();
    mockAttemptCreate();
    const stub = provider({
      submit: jest.fn().mockResolvedValue({
        kind: 'PROVIDER_ERROR',
        code: 'UNAVAILABLE',
        message: 'Verify.ET down',
        httpStatus: 503,
      }),
    });

    const result = await submitReference({
      order,
      bank: 'telebirr',
      reference: 'FT24ABC123',
      provider: stub,
    });

    expect(result.outcome).toBe('NEEDS_REVIEW');
    expect(order.paymentStatus).toBe(PaymentStatus.NEEDS_REVIEW);
    expect(result.attempt.verifyStatus).toBe('ERROR');
    expect(result.reason).toMatch(/unavailable/i);
    expect(stub.submit).toHaveBeenCalledWith(
      expect.objectContaining({
        bank: 'telebirr',
        reference: 'FT24ABC123',
        settlementAccount: '0911000101',
      }),
      expect.stringMatching(/^[a-f0-9]{24}:[a-f0-9]{24}$/)
    );
  });

  it('routes to NEEDS_REVIEW when Verify.ET is disabled/unconfigured', async () => {
    const order = makeOrder();
    jest.spyOn(PaymentAttempt, 'findOne').mockReturnValue({
      lean: jest.fn().mockResolvedValue(null),
    } as any);
    mockBranch();
    mockAttemptCreate();
    const submit = jest.fn();
    const stub = provider({ isConfigured: () => false, submit });

    const result = await submitReference({
      order,
      bank: 'cbe',
      reference: 'FT24ABC123',
      provider: stub,
    });

    expect(result.outcome).toBe('NEEDS_REVIEW');
    expect(order.paymentStatus).toBe(PaymentStatus.NEEDS_REVIEW);
    expect(submit).not.toHaveBeenCalled();
    expect(order.save).toHaveBeenCalled();
  });

  it('never auto-pays an expired order — a verified late receipt goes to review', async () => {
    const order = makeOrder({ status: OrderStatus.EXPIRED });
    jest.spyOn(PaymentAttempt, 'findOne').mockReturnValue({
      lean: jest.fn().mockResolvedValue(null),
    } as any);
    mockBranch();
    mockAttemptCreate();
    const stub = provider({
      submit: jest.fn().mockResolvedValue({
        kind: 'SYNC_RESULT',
        httpStatus: 200,
        raw: {
          success: true,
          data: [
            {
              status: 'success',
              verified: true,
              amount: 500,
              currency: 'ETB',
              reference: 'FT24ABC123',
              settlementAccountMatch: { matched: true, ambiguous: false },
            },
          ],
        },
      }),
    });

    const result = await submitReference({
      order,
      bank: 'telebirr',
      reference: 'FT24ABC123',
      provider: stub,
    });

    expect(result.outcome).toBe('NEEDS_REVIEW');
    expect(result.attempt.verifyStatus).toBe('VERIFIED');
    expect(result.reason).toMatch(/expired/i);
    expect(order.paymentStatus).toBe(PaymentStatus.NEEDS_REVIEW);
    expect(order.status).toBe(OrderStatus.EXPIRED);
  });

  it('auto-pays a matching receipt and records the verified amount', async () => {
    const order = makeOrder();
    jest.spyOn(PaymentAttempt, 'findOne').mockReturnValue({
      lean: jest.fn().mockResolvedValue(null),
    } as any);
    mockBranch();
    mockAttemptCreate();
    const stub = provider({
      submit: jest.fn().mockResolvedValue({
        kind: 'SYNC_RESULT',
        httpStatus: 200,
        raw: {
          success: true,
          data: [
            {
              status: 'success',
              verified: true,
              amount: 500,
              currency: 'ETB',
              senderName: 'Test Customer',
              receiverName: 'Luxury Café Bole',
              settlementAccountMatch: { matched: true, ambiguous: false, confidence: 1 },
            },
          ],
        },
      }),
    });

    const result = await submitReference({
      order,
      bank: 'telebirr',
      reference: 'FT24ABC123',
      provider: stub,
    });

    expect(result.outcome).toBe('PAID');
    expect(order.paymentStatus).toBe(PaymentStatus.PAID);
    expect(order.status).toBe(OrderStatus.PAID);
    expect(order.paidAmount).toBe(500);
    expect(order.paymentMethod).toBe('TELEBIRR');
    expect(order.paymentAccount).toBe('0911000101');
    expect(order.statusHistory.at(-1).status).toBe(OrderStatus.PAID);
  });

  it('never downgrades an order already paid while verification was pending', async () => {
    const order = makeOrder({
      status: OrderStatus.PAID,
      paymentStatus: PaymentStatus.PAID,
    });
    const attempt = {
      verifyStatus: 'PENDING',
      save: jest.fn().mockResolvedValue(undefined),
    } as any;

    const result = await applyEvaluation({
      order,
      attempt,
      evaluation: {
        outcome: 'NEEDS_REVIEW',
        verifyStatus: 'ERROR',
        reason: 'Verification timed out',
      },
    });

    expect(result.outcome).toBe('PAID');
    expect(order.paymentStatus).toBe(PaymentStatus.PAID);
    expect(attempt.verifyStatus).toBe('VERIFIED');
    expect(attempt.save).toHaveBeenCalled();
  });

  it('rejects invalid bank or reference before creating any attempt', async () => {
    const order = makeOrder();
    const createSpy = jest.spyOn(PaymentAttempt, 'create').mockResolvedValue({} as any);
    await expect(
      submitReference({
        order,
        bank: 'zemen',
        reference: 'FT24ABC123',
        provider: provider(),
      })
    ).rejects.toBeInstanceOf(PaymentServiceError);
    await expect(
      submitReference({
        order,
        bank: 'cbe',
        reference: '---',
        provider: provider(),
      })
    ).rejects.toMatchObject({ code: 'INVALID_REFERENCE' });
    expect(createSpy).not.toHaveBeenCalled();
  });

  it('allows a customer to resubmit after NEEDS_PROOF', async () => {
    const order = makeOrder({ paymentStatus: PaymentStatus.NEEDS_PROOF });
    jest.spyOn(PaymentAttempt, 'findOne').mockReturnValue({
      lean: jest.fn().mockResolvedValue(null),
    } as any);
    mockBranch();
    mockAttemptCreate();
    const stub = provider({
      submit: jest.fn().mockResolvedValue({
        kind: 'SYNC_RESULT',
        raw: {
          success: true,
          data: [
            {
              status: 'success',
              verified: true,
              amount: 500,
              currency: 'ETB',
              senderName: 'Hana',
              receiverName: 'Luxury Café Bole',
              settlementAccountMatch: { matched: true, ambiguous: false, confidence: 1 },
            },
          ],
        },
        httpStatus: 200,
      }),
    });

    const result = await submitReference({
      order,
      bank: 'telebirr',
      reference: 'FT24NEW123',
      provider: stub,
    });

    expect(result.outcome).toBe('PAID');
    expect(order.paymentStatus).toBe(PaymentStatus.PAID);
    expect(stub.submit).toHaveBeenCalled();
  });
})
