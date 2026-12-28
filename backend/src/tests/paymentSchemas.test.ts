import {
  approvePaymentSchema,
  recordCashPaymentSchema,
  refundPaymentSchema,
  rejectPaymentSchema,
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

  it('accepts a rejection without a note and caps an optional note', () => {
    expect(rejectPaymentSchema.safeParse({}).success).toBe(true);
    expect(rejectPaymentSchema.safeParse({ note: '   ' }).success).toBe(true);
    expect(rejectPaymentSchema.safeParse({ note: 'Not found' }).success).toBe(true);
    expect(
      rejectPaymentSchema.safeParse({ note: 'x'.repeat(301) }).success
    ).toBe(false);
  });

  it('validates manual approval optional fields', () => {
    expect(approvePaymentSchema.safeParse({}).success).toBe(true);
    expect(
      approvePaymentSchema.safeParse({
        note: 'Matched bank statement',
        reference: 'FT24ABC123',
        account: 'CBE · 1000…',
      }).success
    ).toBe(true);
    expect(
      approvePaymentSchema.safeParse({ reference: 'x'.repeat(121) }).success
    ).toBe(false);
  });

  it('requires a refund note, optional positive amount, method and reference', () => {
    expect(refundPaymentSchema.safeParse({ note: '' }).success).toBe(false);
    expect(refundPaymentSchema.safeParse({ note: 'Refunded in cash' }).success).toBe(true);
    expect(
      refundPaymentSchema.safeParse({
        note: 'Refunded to Telebirr',
        amount: 480,
        method: 'TELEBIRR',
        reference: 'RF123',
      }).success
    ).toBe(true);
    expect(
      refundPaymentSchema.safeParse({ note: 'Bad amount', amount: -5 }).success
    ).toBe(false);
    expect(
      refundPaymentSchema.safeParse({ note: 'Bad amount', amount: 0 }).success
    ).toBe(false);
  });

  it('validates optional cash payment fields and trims text', () => {
    expect(recordCashPaymentSchema.safeParse({}).success).toBe(true);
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
    expect(recordCashPaymentSchema.safeParse({ amount: 0 }).success).toBe(false);
    expect(recordCashPaymentSchema.safeParse({ amount: -10 }).success).toBe(false);
    expect(
      recordCashPaymentSchema.safeParse({ note: 'x'.repeat(301) }).success
    ).toBe(false);
    expect(
      recordCashPaymentSchema.safeParse({ reference: 'x'.repeat(121) }).success
    ).toBe(false);
  });
});
