import {
  APPROVAL_CONFIRMATION_REQUIRED_CODE,
  ATTEMPT_NOT_REVIEWABLE_CODE,
  NO_PAYMENT_ATTEMPT_CODE,
  evaluateApprovalGuard,
  isAttemptReviewable,
  requiresApprovalConfirmation,
} from '../services/paymentGuardrails';

describe('payment approval guardrails', () => {
  it('blocks approval when no payment attempt exists', () => {
    const error = evaluateApprovalGuard(null, 400, true);
    expect(error).toMatchObject({
      status: 409,
      code: NO_PAYMENT_ATTEMPT_CODE,
    });
  });

  it('blocks approval when the latest attempt was already decided', () => {
    for (const reviewDecision of ['REJECTED', 'APPROVED', 'REFUNDED']) {
      expect(isAttemptReviewable({ reviewDecision })).toBe(false);
      const error = evaluateApprovalGuard(
        { reviewDecision, verifyStatus: 'VERIFIED', verifiedAmount: 400 },
        400,
        true
      );
      expect(error).toMatchObject({
        status: 409,
        code: ATTEMPT_NOT_REVIEWABLE_CODE,
      });
    }
    expect(isAttemptReviewable({})).toBe(true);
  });

  it('requires confirmation for unverified, mismatched, or amount-mismatch attempts', () => {
    expect(requiresApprovalConfirmation({ verifyStatus: 'PENDING' }, 400)).toBe(true);
    expect(requiresApprovalConfirmation({ verifyStatus: 'ERROR' }, 400)).toBe(true);
    expect(requiresApprovalConfirmation({ verifyStatus: 'NOT_FOUND' }, 400)).toBe(true);
    expect(requiresApprovalConfirmation({ verifyStatus: 'MISMATCH' }, 400)).toBe(true);
    expect(
      requiresApprovalConfirmation(
        { verifyStatus: 'VERIFIED', verifiedAmount: 400, settlementMatch: { matched: false } },
        400
      )
    ).toBe(true);
    expect(
      requiresApprovalConfirmation(
        { verifyStatus: 'VERIFIED', verifiedAmount: 400, settlementMatch: { ambiguous: true } },
        400
      )
    ).toBe(true);
    expect(
      requiresApprovalConfirmation({ verifyStatus: 'VERIFIED', verifiedAmount: 399 }, 400)
    ).toBe(true);

    expect(
      requiresApprovalConfirmation(
        { verifyStatus: 'VERIFIED', verifiedAmount: 400, settlementMatch: { matched: true } },
        400
      )
    ).toBe(false);
  });

  it('allows a verified matching attempt without confirmation', () => {
    expect(
      evaluateApprovalGuard(
        { verifyStatus: 'VERIFIED', verifiedAmount: 400, settlementMatch: { matched: true } },
        400,
        false
      )
    ).toBeNull();
  });

  it('requires confirmMismatch=true before overriding an unverified attempt', () => {
    const attempt = { verifyStatus: 'ERROR' };
    expect(evaluateApprovalGuard(attempt, 400, false)).toMatchObject({
      status: 409,
      code: APPROVAL_CONFIRMATION_REQUIRED_CODE,
    });
    expect(evaluateApprovalGuard(attempt, 400, undefined)).toMatchObject({
      code: APPROVAL_CONFIRMATION_REQUIRED_CODE,
    });
    expect(evaluateApprovalGuard(attempt, 400, true)).toBeNull();
  });
});
