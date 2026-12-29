import {
  FULL_REFUND_ONLY_CODE,
  REFUND_AMOUNT_INVALID_CODE,
  REFUND_DETAILS_REQUIRED_CODE,
  REFUND_NOTE_REQUIRED_CODE,
  evaluateRefundPolicy,
} from '../services/refundPolicy';

describe('full-refund policy', () => {
  it('requires a note, method, and reference', () => {
    expect(
      evaluateRefundPolicy({ method: 'CASH', reference: 'RF1' }, 480)
    ).toMatchObject({
      ok: false,
      code: REFUND_NOTE_REQUIRED_CODE,
    });
    expect(
      evaluateRefundPolicy(
        { note: 'Returned', method: 'CASH', reference: '   ' },
        480
      )
    ).toMatchObject({
      ok: false,
      code: REFUND_DETAILS_REQUIRED_CODE,
    });
    expect(
      evaluateRefundPolicy({ note: 'Returned', reference: 'RF1' }, 480)
    ).toMatchObject({
      ok: false,
      code: REFUND_DETAILS_REQUIRED_CODE,
    });
  });

  it('rejects a non-positive paid amount', () => {
    expect(
      evaluateRefundPolicy(
        { note: 'Returned', method: 'CASH', reference: 'RF1' },
        0
      )
    ).toMatchObject({
      ok: false,
      code: REFUND_AMOUNT_INVALID_CODE,
    });
  });

  it('accepts a full refund with or without an explicit amount', () => {
    expect(
      evaluateRefundPolicy(
        { note: '  Returned to CBE  ', method: ' CBE ', reference: ' RF9 ' },
        480
      )
    ).toEqual({
      ok: true,
      note: 'Returned to CBE',
      method: 'CBE',
      reference: 'RF9',
      amount: 480,
    });

    expect(
      evaluateRefundPolicy(
        {
          note: 'Returned',
          method: 'CASH',
          reference: 'RF1',
          amount: 480,
        },
        480
      )
    ).toMatchObject({ ok: true, amount: 480 });
  });

  it('rejects partial or over-full refund amounts', () => {
    expect(
      evaluateRefundPolicy(
        {
          note: 'Half refund',
          method: 'CASH',
          reference: 'RF1',
          amount: 240,
        },
        480
      )
    ).toMatchObject({
      ok: false,
      code: FULL_REFUND_ONLY_CODE,
    });

    expect(
      evaluateRefundPolicy(
        {
          note: 'Too much',
          method: 'CASH',
          reference: 'RF1',
          amount: 481,
        },
        480
      )
    ).toMatchObject({
      ok: false,
      code: FULL_REFUND_ONLY_CODE,
    });

    expect(
      evaluateRefundPolicy(
        {
          note: 'Not a number',
          method: 'CASH',
          reference: 'RF1',
          amount: 'abc',
        },
        480
      )
    ).toMatchObject({
      ok: false,
      code: FULL_REFUND_ONLY_CODE,
    });
  });
});
