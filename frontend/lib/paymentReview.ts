import type {
  AdminOrder,
  PaymentAccount,
  PaymentAttemptEvidence,
} from "@/types";
import { paymentUrgency } from "./orderUrgency";

export type VerifyResultCode =
  | "verified"
  | "amount_mismatch"
  | "receiver_mismatch"
  | "not_found"
  | "provider_error"
  | "pending"
  | "no_attempt";

export type VerifyResultTone =
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "neutral";

export interface VerifyResultSummary {
  code: VerifyResultCode;
  tone: VerifyResultTone;
  attempt: PaymentAttemptEvidence | null;
  expectedAmount: number;
  verifiedAmount?: number;
  amountDiff?: number;
}

type ReviewOrder = Pick<
  AdminOrder,
  "total" | "paymentStatus" | "latestAttempt" | "paymentAttempts"
>;

export function latestAttemptOf(
  order: Pick<AdminOrder, "latestAttempt" | "paymentAttempts">,
): PaymentAttemptEvidence | null {
  return (
    order.latestAttempt ??
    (order.paymentAttempts && order.paymentAttempts.length > 0
      ? order.paymentAttempts[0]
      : null)
  );
}

/** Plain-language summary of what Verify.ET (and settlement matching) said. */
export function summarizeVerifyResult(order: ReviewOrder): VerifyResultSummary {
  const attempt = latestAttemptOf(order);
  const expectedAmount = Number(order.total) || 0;
  if (!attempt) {
    return {
      code: "no_attempt",
      tone: "neutral",
      attempt: null,
      expectedAmount,
    };
  }

  const verifiedAmount =
    typeof attempt.verifiedAmount === "number" &&
    Number.isFinite(attempt.verifiedAmount)
      ? attempt.verifiedAmount
      : undefined;
  const amountDiff =
    verifiedAmount !== undefined
      ? Math.round((verifiedAmount - expectedAmount) * 100) / 100
      : undefined;

  const base = {
    attempt,
    expectedAmount,
    verifiedAmount,
    amountDiff,
  };

  if (attempt.verifyStatus === "NOT_FOUND") {
    return { ...base, code: "not_found", tone: "danger" };
  }
  if (attempt.verifyStatus === "ERROR") {
    return { ...base, code: "provider_error", tone: "danger" };
  }
  if (attempt.verifyStatus === "PENDING") {
    return { ...base, code: "pending", tone: "info" };
  }

  const amountMismatch =
    amountDiff !== undefined && Math.abs(amountDiff) >= 0.01;
  const match = attempt.settlementMatch;
  const receiverMismatch = Boolean(
    match && (!match.matched || match.ambiguous),
  );
  const reasonMentionsReceiver = /receiver|account|settlement|recipient/i.test(
    attempt.reason || "",
  );

  if (amountMismatch && attempt.verifyStatus !== "VERIFIED") {
    return { ...base, code: "amount_mismatch", tone: "warning" };
  }
  if (attempt.verifyStatus === "MISMATCH") {
    if (amountMismatch) {
      return { ...base, code: "amount_mismatch", tone: "warning" };
    }
    if (receiverMismatch || reasonMentionsReceiver) {
      return { ...base, code: "receiver_mismatch", tone: "warning" };
    }
    return { ...base, code: "amount_mismatch", tone: "warning" };
  }
  if (attempt.verifyStatus === "VERIFIED") {
    if (amountMismatch) {
      return { ...base, code: "amount_mismatch", tone: "warning" };
    }
    if (receiverMismatch) {
      return { ...base, code: "receiver_mismatch", tone: "warning" };
    }
    return { ...base, code: "verified", tone: "success" };
  }

  return { ...base, code: "pending", tone: "info" };
}

export type ApprovalGuardCode =
  | "no_attempt"
  | "not_reviewable"
  | "confirmation_required"
  | null;

export interface ApprovalGuardState {
  code: ApprovalGuardCode;
  requiresConfirmation: boolean;
  reasonCode?: VerifyResultCode;
}

type GuardOrder = Pick<
  AdminOrder,
  "total" | "paymentStatus" | "latestAttempt" | "paymentAttempts"
>;

/**
 * Mirrors the server approval guard so staff see the block before clicking.
 * Approval needs an open payment attempt; mismatched or unverified attempts
 * additionally require an explicit mismatch confirmation checkbox.
 */
export function approvalGuardOf(order: GuardOrder): ApprovalGuardState {
  const attempt = latestAttemptOf(order);
  if (!attempt) {
    return { code: "no_attempt", requiresConfirmation: false };
  }
  if (
    attempt.reviewDecision &&
    ["APPROVED", "REJECTED", "REFUNDED"].includes(attempt.reviewDecision)
  ) {
    return { code: "not_reviewable", requiresConfirmation: false };
  }
  const summary = summarizeVerifyResult(order);
  const requiresConfirmation = summary.code !== "verified";
  return {
    code: requiresConfirmation ? "confirmation_required" : null,
    requiresConfirmation,
    reasonCode: summary.code,
  };
}

export type DecisionKind =
  | "approved"
  | "rejected"
  | "refunded"
  | "cash"
  | "none";

export interface DecisionAudit {
  decision: DecisionKind;
  decidedAt?: string;
  decidedBy?: string;
  note?: string;
  cashRecorded: boolean;
}

type AuditOrder = Pick<
  AdminOrder,
  | "paymentStatus"
  | "paymentMethod"
  | "paidAmount"
  | "refundedAmount"
  | "reviewedBy"
  | "reviewedByName"
  | "reviewedAt"
  | "reviewNote"
  | "refundedAt"
  | "refundNote"
  | "statusHistory"
  | "latestAttempt"
  | "paymentAttempts"
>;

/** Decision trail for the payment audit block (who/when/cash). */
export function buildDecisionAudit(order: AuditOrder): DecisionAudit {
  const attempt = latestAttemptOf(order);
  const history = Array.isArray(order.statusHistory) ? order.statusHistory : [];
  const historyNote = history
    .map((entry) => entry.note || "")
    .reverse()
    .find((note) =>
      /payment approved|payment rejected|cash payment recorded|refunded/i.test(
        note,
      ),
    );
  const cashRecorded =
    order.paymentMethod === "CASH" ||
    /cash payment recorded/i.test(order.reviewNote || "") ||
    /cash payment recorded/i.test(historyNote || "");

  const rejectedNote =
    /payment rejected/i.test(order.reviewNote || "") ||
    /payment rejected/i.test(historyNote || "");

  let decision: DecisionKind = "none";
  if (cashRecorded) decision = "cash";
  else if (
    order.paymentStatus === "REFUNDED" ||
    order.refundedAmount !== undefined ||
    attempt?.reviewDecision === "REFUNDED"
  ) {
    decision = "refunded";
  } else if (order.paymentStatus === "NEEDS_PROOF") {
    // Requesting new proof reuses the REJECTED attempt decision internally,
    // but it is not a final payment rejection.
    decision = "none";
  } else if (attempt?.reviewDecision === "REJECTED" || rejectedNote) {
    decision = "rejected";
  } else if (
    order.paymentStatus === "PAID" ||
    attempt?.reviewDecision === "APPROVED"
  ) {
    decision = "approved";
  }

  return {
    decision,
    decidedAt:
      order.reviewedAt ?? attempt?.reviewedAt ?? order.refundedAt,
    decidedBy:
      order.reviewedByName ??
      attempt?.reviewedByName ??
      order.reviewedBy ??
      attempt?.reviewedBy,
    note:
      order.reviewNote ??
      attempt?.reviewNote ??
      order.refundNote ??
      historyNote,
    cashRecorded,
  };
}

/**
 * True when staff explicitly rejected the submitted payment (as opposed to
 * Verify.ET simply failing to find the reference). Used to make the rejected
 * state visible in lists and to hide the repeat "Reject payment" action.
 */
export function isPaymentRejected(order: AuditOrder): boolean {
  if (
    order.paymentStatus === "PAID" ||
    order.paymentStatus === "REFUNDED" ||
    order.paymentStatus === "NEEDS_PROOF"
  ) {
    return false;
  }
  return buildDecisionAudit(order).decision === "rejected";
}

/** Branch default receiving account (falls back to the first configured one). */
export function pickExpectedAccount(
  accounts: PaymentAccount[] | undefined,
): PaymentAccount | null {
  if (!accounts || accounts.length === 0) return null;
  return accounts.find((account) => account.isDefault) ?? accounts[0];
}

const paymentLevelRank = (level: "calm" | "watch" | "overdue") =>
  level === "overdue" ? 0 : level === "watch" ? 1 : 2;

/** Payment review queue sorted so overdue payments are reviewed first. */
export function sortPaymentQueue(
  orders: AdminOrder[],
  now: Date | number = Date.now(),
): AdminOrder[] {
  const decorated = orders.map((order) => ({
    order,
    urgency: paymentUrgency(order, now),
  }));
  decorated.sort((a, b) => {
    const rank =
      paymentLevelRank(a.urgency.level) - paymentLevelRank(b.urgency.level);
    if (rank !== 0) return rank;
    return b.urgency.waitingMs - a.urgency.waitingMs;
  });
  return decorated.map((entry) => entry.order);
}
