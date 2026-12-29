import { PaymentAttemptDecision } from '../models/PaymentAttempt';

export const NO_PAYMENT_ATTEMPT_CODE = 'NO_PAYMENT_ATTEMPT';
export const ATTEMPT_NOT_REVIEWABLE_CODE = 'PAYMENT_ATTEMPT_NOT_REVIEWABLE';
export const APPROVAL_CONFIRMATION_REQUIRED_CODE =
  'APPROVAL_CONFIRMATION_REQUIRED';

export interface ApprovalGuardAttempt {
  reviewDecision?: string | null;
  verifyStatus?: string | null;
  verifiedAmount?: number | null;
  settlementMatch?: {
    matched?: boolean;
    ambiguous?: boolean;
  } | null;
}

export interface ApprovalGuardError {
  status: number;
  code: string;
  message: string;
}

const DECIDED = new Set<string>([
  PaymentAttemptDecision.APPROVED,
  PaymentAttemptDecision.REJECTED,
  PaymentAttemptDecision.REFUNDED,
]);

/**
 * An attempt can be manually approved only while it is still the open review
 * item. Already-decided proofs must not be silently re-approved; the customer
 * has to submit a fresh reference instead.
 */
export const isAttemptReviewable = (
  attempt: ApprovalGuardAttempt | null | undefined
): boolean => {
  if (!attempt) return false;
  if (attempt.reviewDecision && DECIDED.has(attempt.reviewDecision)) {
    return false;
  }
  return true;
};

/**
 * Manual approval is an explicit override of Verify.ET. Whenever the provider
 * did not confirm the payment, or the confirmed amount / receiving account
 * does not match the order, staff must tick the mismatch confirmation first.
 */
export const requiresApprovalConfirmation = (
  attempt: ApprovalGuardAttempt | null | undefined,
  expectedAmount: number
): boolean => {
  if (!attempt) return false;
  if (attempt.verifyStatus !== 'VERIFIED') return true;

  const match = attempt.settlementMatch;
  if (match && (match.matched === false || match.ambiguous === true)) {
    return true;
  }

  if (
    typeof attempt.verifiedAmount === 'number' &&
    Number.isFinite(attempt.verifiedAmount) &&
    Math.abs(attempt.verifiedAmount - expectedAmount) >= 0.01
  ) {
    return true;
  }

  return false;
};

/**
 * Server-side approval guard. Returns the error to send when approval must be
 * refused, or null when the request may proceed.
 */
export const evaluateApprovalGuard = (
  attempt: ApprovalGuardAttempt | null | undefined,
  orderTotal: number,
  confirmMismatch?: boolean
): ApprovalGuardError | null => {
  if (!attempt) {
    return {
      status: 409,
      code: NO_PAYMENT_ATTEMPT_CODE,
      message:
        'No payment attempt exists for this order. Record a cash payment with a reason instead.',
    };
  }
  if (!isAttemptReviewable(attempt)) {
    return {
      status: 409,
      code: ATTEMPT_NOT_REVIEWABLE_CODE,
      message:
        'The latest payment attempt has already been decided. Ask the customer to submit a new reference.',
    };
  }
  if (
    requiresApprovalConfirmation(attempt, orderTotal) &&
    confirmMismatch !== true
  ) {
    return {
      status: 409,
      code: APPROVAL_CONFIRMATION_REQUIRED_CODE,
      message:
        'Verify.ET did not confirm this payment or it does not match the order. Confirm the mismatch before approving.',
    };
  }
  return null;
};
