import { OrderStatus } from '../models/Order';
import PaymentAttempt from '../models/PaymentAttempt';
import {
  bankToPaymentMethod,
  isValidReference,
  normalizePhone,
  normalizeReference,
} from '../services/verify/references';
import {
  evaluateVerifyRecords,
  extractRequestId,
  extractVerifyRecords,
  formatVerifyReason,
} from '../services/verify/evaluate';
import {
  signVerifyEtWebhook,
  verifyVerifyEtWebhookSignature,
} from '../services/verify/webhook';
import { pickSettlementAccount } from '../services/paymentService';
import type { VerifyDataRecord } from '../services/verify/provider';

const goodRecord = (overrides: Partial<VerifyDataRecord> = {}): VerifyDataRecord => ({
  status: 'success',
  verified: true,
  amount: 500,
  currency: 'ETB',
  reference: 'FT123ABC',
  senderName: 'Test Customer',
  receiverName: 'Luxury Café Bole',
  settlementAccountMatch: {
    matched: true,
    confidence: 1,
    ambiguous: false,
  },
  ...overrides,
});

const context = (overrides: Record<string, unknown> = {}) => ({
  orderTotal: 500,
  orderStatus: OrderStatus.AWAITING_PAYMENT,
  isExpired: false,
  settlementAccount: '0911000101',
  ...overrides,
});

describe('payment reference helpers', () => {
  it('normalizes references so formatted duplicates collide', () => {
    expect(normalizeReference('ft 24-abc_123')).toBe('FT24ABC123');
    expect(normalizeReference('FT24 ABC 123')).toBe('FT24ABC123');
    expect(normalizeReference('ft-24-abc-123')).toBe('FT24ABC123');
  });

  it('validates reference length and characters', () => {
    expect(isValidReference('FT24ABC123')).toBe(true);
    expect(isValidReference('ab12')).toBe(true);
    expect(isValidReference('---')).toBe(false);
    expect(isValidReference('abc')).toBe(false);
    expect(isValidReference('a'.repeat(65))).toBe(false);
  });

  it('maps banks to payment methods', () => {
    expect(bankToPaymentMethod('telebirr')).toBe('TELEBIRR');
    expect(bankToPaymentMethod('cbe')).toBe('CBE');
    expect(bankToPaymentMethod('cbebirr')).toBe('CBE');
    expect(bankToPaymentMethod('mpesa')).toBe('MPESA');
    expect(bankToPaymentMethod('dashen')).toBe('DASHEN');
  });

  it('normalizes common Ethiopian phone formats', () => {
    expect(normalizePhone('0911234567')).toBe('+251911234567');
    expect(normalizePhone('+251 911 234 567')).toBe('+251911234567');
    expect(normalizePhone('251911234567')).toBe('+251911234567');
    expect(normalizePhone('0711234567')).toBe('+251711234567');
    expect(normalizePhone('')).toBeUndefined();
  });

  it('picks the default (or only) branch settlement account', () => {
    expect(
      pickSettlementAccount({
        paymentAccounts: [
          { accountNumber: '111', isDefault: false },
          { accountNumber: '222', isDefault: true },
        ],
      })
    ).toBe('222');
    expect(
      pickSettlementAccount({ paymentAccounts: [{ accountNumber: '333' }] })
    ).toBe('333');
    expect(
      pickSettlementAccount({
        paymentAccounts: [
          { accountNumber: '111', isDefault: false },
          { accountNumber: '222', isDefault: false },
        ],
      })
    ).toBeUndefined();
    expect(pickSettlementAccount(undefined)).toBeUndefined();
  });

  it('enforces a globally unique receipt reference across branches, days and banks', () => {
    const indexes = PaymentAttempt.schema.indexes() as Array<
      [Record<string, unknown>, Record<string, unknown>]
    >;
    const uniqueReference = indexes.find(
      ([fields, options]) =>
        fields.reference === 1 &&
        fields.branchId === undefined &&
        fields.bank === undefined &&
        options?.unique === true
    );
    expect(uniqueReference).toBeDefined();
    const branchScopedReceipt = indexes.find(
      ([fields]) => fields.branchId === 1 && fields.reference === 1
    );
    expect(branchScopedReceipt).toBeUndefined();
  });
});

describe('verification evaluation', () => {
  it('pays a matching verified receipt', () => {
    const result = evaluateVerifyRecords([goodRecord()], context());
    expect(result.outcome).toBe('PAID');
    expect(result.verifyStatus).toBe('VERIFIED');
    expect(result.verifiedAmount).toBe(500);
    expect(result.overpaid).toBe(false);
  });

  it('allows and records overpayment', () => {
    const result = evaluateVerifyRecords([goodRecord({ amount: 520 })], context());
    expect(result.outcome).toBe('PAID');
    expect(result.overpaid).toBe(true);
    expect(result.verifiedAmount).toBe(520);
  });

  it('sends underpayment to manual review', () => {
    const result = evaluateVerifyRecords([goodRecord({ amount: 450 })], context());
    expect(result.outcome).toBe('NEEDS_REVIEW');
    expect(result.verifyStatus).toBe('MISMATCH');
    expect(result.reason).toMatch(/Underpayment/i);
  });

  it('rejects a receipt paid to a different account', () => {
    const result = evaluateVerifyRecords(
      [
        goodRecord({
          settlementAccountMatch: {
            matched: false,
            ambiguous: false,
            reason: 'Payment landed in a different wallet',
          },
        }),
      ],
      context()
    );
    expect(result.outcome).toBe('NEEDS_REVIEW');
    expect(result.verifyStatus).toBe('MISMATCH');
    expect(result.reason).toMatch(/different wallet/i);
  });

  it('sends an ambiguous receiver match to manual review', () => {
    const result = evaluateVerifyRecords(
      [
        goodRecord({
          settlementAccountMatch: { matched: true, ambiguous: true },
        }),
      ],
      context()
    );
    expect(result.outcome).toBe('NEEDS_REVIEW');
    expect(result.verifyStatus).toBe('MISMATCH');
  });

  it('sends missing settlement configuration to manual review', () => {
    const result = evaluateVerifyRecords([goodRecord()], context({ settlementAccount: undefined }));
    expect(result.outcome).toBe('NEEDS_REVIEW');
    expect(result.reason).toMatch(/settlement account/i);
  });

  it('rejects non-ETB currencies', () => {
    const result = evaluateVerifyRecords([goodRecord({ currency: 'USD' })], context());
    expect(result.outcome).toBe('NEEDS_REVIEW');
    expect(result.verifyStatus).toBe('MISMATCH');
    expect(result.reason).toMatch(/Currency mismatch/i);
  });

  it('never auto-pays an expired order; routes to review instead', () => {
    for (const ctx of [
      context({ orderStatus: OrderStatus.EXPIRED }),
      context({ isExpired: true }),
    ]) {
      const result = evaluateVerifyRecords([goodRecord()], ctx);
      expect(result.outcome).toBe('NEEDS_REVIEW');
      expect(result.verifyStatus).toBe('VERIFIED');
      expect(result.reason).toMatch(/expired/i);
    }
  });

  it('fails a not-found or unverified receipt so the customer can retry', () => {
    expect(evaluateVerifyRecords([], context())).toMatchObject({
      outcome: 'FAILED',
      verifyStatus: 'NOT_FOUND',
    });
    expect(
      evaluateVerifyRecords([goodRecord({ verified: false, status: 'failed' })], context())
    ).toMatchObject({
      outcome: 'FAILED',
      verifyStatus: 'NOT_FOUND',
    });
  });

  it('keeps processing receipts in VERIFYING', () => {
    const result = evaluateVerifyRecords(
      [{ status: 'pending', verified: false }],
      context()
    );
    expect(result.outcome).toBe('VERIFYING');
    expect(result.verifyStatus).toBe('PENDING');
  });

  it('requires a positive verified amount', () => {
    const result = evaluateVerifyRecords([goodRecord({ amount: undefined })], context());
    expect(result.outcome).toBe('NEEDS_REVIEW');
    expect(result.verifyStatus).toBe('MISMATCH');
  });

  it('extracts records and request ids from nested Verify.ET payloads', () => {
    expect(
      extractVerifyRecords({ success: true, data: [goodRecord()] })
    ).toHaveLength(1);
    expect(
      extractVerifyRecords({ data: { results: [goodRecord()] } })
    ).toHaveLength(1);
    expect(
      extractVerifyRecords({ data: { verified: true, amount: 500 } })
    ).toHaveLength(1);
    expect(extractVerifyRecords({ success: false })).toHaveLength(0);

    expect(extractRequestId({ requestId: 'req-1' })).toBe('req-1');
    expect(extractRequestId({ data: { requestId: 'req-2' } })).toBe('req-2');
    expect(extractRequestId({ verification: { request_id: 'req-3' } })).toBe('req-3');
    expect(extractRequestId({})).toBeUndefined();
  });

  it('maps provider outages to review reasons', () => {
    expect(formatVerifyReason('NO_CREDITS')).toMatch(/credits/i);
    expect(formatVerifyReason('RATE_LIMITED')).toMatch(/rate limiting/i);
    expect(formatVerifyReason('UNAVAILABLE')).toMatch(/unavailable/i);
    expect(formatVerifyReason('CONFLICT')).toMatch(/match/i);
    expect(formatVerifyReason('SOMETHING_ELSE')).toMatch(/manual review/i);
  });
});

describe('Verify.ET webhook signature', () => {
  const secret = 'whsec_test_secret';
  const timestamp = '1735000000';
  const now = Number(timestamp) * 1000;
  const body = JSON.stringify({ event: 'verification.completed', data: { requestId: 'req-1' } });

  it('accepts a valid hex signature', () => {
    const signature = signVerifyEtWebhook(timestamp, body, secret, 'hex');
    expect(
      verifyVerifyEtWebhookSignature({ timestamp, signature, rawBody: body, secret, now })
    ).toBe(true);
  });

  it('accepts a base64 signature with sha256 prefix', () => {
    const signature = `sha256=${signVerifyEtWebhook(timestamp, body, secret, 'base64')}`;
    expect(
      verifyVerifyEtWebhookSignature({ timestamp, signature, rawBody: body, secret, now })
    ).toBe(true);
  });

  it('rejects tampered bodies, wrong secrets and missing headers', () => {
    const signature = signVerifyEtWebhook(timestamp, body, secret, 'hex');
    expect(
      verifyVerifyEtWebhookSignature({
        timestamp,
        signature,
        rawBody: `${body} `,
        secret,
        now,
      })
    ).toBe(false);
    expect(
      verifyVerifyEtWebhookSignature({
        timestamp,
        signature,
        rawBody: body,
        secret: 'whsec_wrong',
        now,
      })
    ).toBe(false);
    expect(
      verifyVerifyEtWebhookSignature({
        timestamp: undefined,
        signature,
        rawBody: body,
        secret,
        now,
      })
    ).toBe(false);
  });

  it('rejects stale timestamps outside the tolerance window', () => {
    const signature = signVerifyEtWebhook(timestamp, body, secret, 'hex');
    expect(
      verifyVerifyEtWebhookSignature({
        timestamp,
        signature,
        rawBody: body,
        secret,
        now: now + 20 * 60 * 1000,
      })
    ).toBe(false);
  });
});
