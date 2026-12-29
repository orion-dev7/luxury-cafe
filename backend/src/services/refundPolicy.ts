export const REFUND_NOTE_REQUIRED_CODE = 'REFUND_NOTE_REQUIRED';
export const REFUND_DETAILS_REQUIRED_CODE = 'REFUND_DETAILS_REQUIRED';
export const REFUND_AMOUNT_INVALID_CODE = 'REFUND_AMOUNT_INVALID';
export const FULL_REFUND_ONLY_CODE = 'FULL_REFUND_ONLY';

export interface RefundPolicyInput {
  note?: unknown;
  method?: unknown;
  reference?: unknown;
  amount?: unknown;
}

export type RefundPolicyResult =
  | {
      ok: true;
      note: string;
      method: string;
      reference: string;
      amount: number;
    }
  | {
      ok: false;
      status: number;
      code: string;
      message: string;
    };

const text = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

const round2 = (value: number): number => Math.round(value * 100) / 100;

/**
 * Launch policy: refunds are all-or-nothing. The refunded amount must equal the
 * full paid amount, and staff must record the note, method, and reference so
 * the manual return is auditable.
 */
export const evaluateRefundPolicy = (
  input: RefundPolicyInput,
  paidAmountInput: number
): RefundPolicyResult => {
  const note = text(input.note, 300);
  const method = text(input.method, 40);
  const reference = text(input.reference, 120);

  if (!note) {
    return {
      ok: false,
      status: 400,
      code: REFUND_NOTE_REQUIRED_CODE,
      message: 'A refund note is required',
    };
  }
  if (!method || !reference) {
    return {
      ok: false,
      status: 400,
      code: REFUND_DETAILS_REQUIRED_CODE,
      message: 'A refund requires a method and reference',
    };
  }

  const paidAmount = round2(
    Number.isFinite(paidAmountInput) ? paidAmountInput : 0
  );
  if (paidAmount <= 0) {
    return {
      ok: false,
      status: 400,
      code: REFUND_AMOUNT_INVALID_CODE,
      message: 'The paid amount must be greater than 0',
    };
  }

  if (
    input.amount !== undefined &&
    input.amount !== null &&
    input.amount !== ''
  ) {
    const requested = Number(input.amount);
    if (!Number.isFinite(requested) || Math.abs(requested - paidAmount) > 0.005) {
      return {
        ok: false,
        status: 400,
        code: FULL_REFUND_ONLY_CODE,
        message: `Refunds must return the full paid amount (${paidAmount} ETB). Partial refunds are not supported.`,
      };
    }
  }

  return { ok: true, note, method, reference, amount: paidAmount };
};
