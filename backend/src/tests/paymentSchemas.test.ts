import {
  approvePaymentSchema,
  recordCashPaymentSchema,
  refundPaymentSchema,
  rejectPaymentSchema,
  reopenExpiredOrderSchema,
  submitPaymentSchema,
} from '../validations/payment.schema';

describe('payment validation schemas', () => {
  it('accepts a valid payment submission and trims the reference', () => {
    const parsed = submitPaymentSchema.safeParse({
      bank: 'telebirr',
      reference: '  FT24ABC123  ',
      phone: '0911234567',
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.reference).toBe('FT24ABC123');
      expect(parsed.data.bank).toBe('telebirr');
    }
  });

  it('rejects unsupported banks and invalid references', () => {
    expect(
      submitPaymentSchema.safeParse({ bank: 'zemen', reference: 'FT24ABC123' })
        .success
    ).toBe(false);
    expect(
      submitPaymentSchema.safeParse({ bank: 'cbe', reference: '---' }).success
    ).toBe(false);
    expect(
      submitPaymentSchema.safeParse({ bank: 'cbe', reference: 'ab' }).success
    ).toBe(false);
    expect(
      submitPaymentSchema.safeParse({ bank: 'cbe', reference: 'FT24ABC123' }).success
    ).toBe(true);
  });

  it('accepts a rejection without a note and caps optional audit and customer text', () => {
    expect(rejectPaymentSchema.safeParse({}).success).toBe(true);
    expect(rejectPaymentSchema.safeParse({ note: '   ' }).success).toBe(true);
    expect(rejectPaymentSchema.safeParse({ note: 'Not found' }).success).toBe(true);
    expect(
      rejectPaymentSchema.safeParse({
        note: 'Internal note',
        rejectionReason: 'Reference not found',
      }).success
    ).toBe(true);
    expect(
      rejectPaymentSchema.safeParse({ note: 'x'.repeat(301) }).success
    ).toBe(false);
    expect(
      rejectPaymentSchema.safeParse({ rejectionReason: 'x'.repeat(301) }).success
    ).toBe(false);
  });

  it('requires a reopen note and trims it', () => {
    expect(reopenExpiredOrderSchema.safeParse({}).success).toBe(false);
    expect(reopenExpiredOrderSchema.safeParse({ note: '   ' }).success).toBe(false);
    expect(
      reopenExpiredOrderSchema.safeParse({ note: 'x'.repeat(301) }).success
    ).toBe(false);
    const parsed = reopenExpiredOrderSchema.safeParse({
      note: '  Customer paid before expiry  ',
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.note).toBe('Customer paid before expiry');
    }
  });

  it('validates manual approval optional fields', () => {
    expect(approvePaymentSchema.safeParse({}).success).toBe(true);
    expect(
      approvePaymentSchema.safeParse({
        note: 'Matched bank statement',
        reference: 'FT24ABC123',
        account: 'CBE · 1000…',
        confirmMismatch: true,
      }).success
    ).toBe(true);
    expect(
      approvePaymentSchema.safeParse({ reference: 'x'.repeat(121) }).success
    ).toBe(false);
    expect(
      approvePaymentSchema.safeParse({ confirmMismatch: 'yes' }).success
    ).toBe(false);
  });

  it('requires a refund note, method, reference and optional positive amount', () => {
    expect(refundPaymentSchema.safeParse({ note: '' }).success).toBe(false);
    expect(
      refundPaymentSchema.safeParse({ note: 'Refunded in cash' }).success
    ).toBe(false);
    expect(
      refundPaymentSchema.safeParse({
        note: 'Missing reference',
        method: 'CASH',
      }).success
    ).toBe(false);
    const parsed = refundPaymentSchema.safeParse({
      note: 'Refunded to Telebirr',
      amount: 480,
      method: 'TELEBIRR',
      reference: 'RF123',
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.method).toBe('TELEBIRR');
      expect(parsed.data.reference).toBe('RF123');
    }
    expect(
      refundPaymentSchema.safeParse({
        note: 'Bad amount',
        method: 'CASH',
        reference: 'RF1',
        amount: -5,
      }).success
    ).toBe(false);
    expect(
      refundPaymentSchema.safeParse({
        note: 'Bad amount',
        method: 'CASH',
        reference: 'RF1',
        amount: 0,
      }).success
    ).toBe(false);
  });

  it('requires a cash payment reason and trims text', () => {
    expect(recordCashPaymentSchema.safeParse({}).success).toBe(false);
    expect(recordCashPaymentSchema.safeParse({ note: '   ' }).success).toBe(false);
    expect(recordCashPaymentSchema.safeParse({ amount: 0, note: 'Paid' }).success).toBe(false);
    const parsed = recordCashPaymentSchema.safeParse({
      amount: 480,
      note: '  Paid at counter  ',
      reference: '  CASH-1  ',
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.note).toBe('Paid at counter');
      expect(parsed.data.reference).toBe('CASH-1');
    }
    expect(recordCashPaymentSchema.safeParse({ note: 'Paid', amount: 0 }).success).toBe(false);
    expect(recordCashPaymentSchema.safeParse({ note: 'Paid', amount: -10 }).success).toBe(false);
    expect(
      recordCashPaymentSchema.safeParse({ note: 'x'.repeat(301) }).success
    ).toBe(false);
    expect(
      recordCashPaymentSchema.safeParse({ note: 'Paid', reference: 'x'.repeat(121) }).success
    ).toBe(false);
  });
});
