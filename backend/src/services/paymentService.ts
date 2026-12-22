import mongoose from 'mongoose';
import Order, { OrderStatus, PaymentStatus } from '../models/Order';
import Branch from '../models/Branch';
import PaymentAttempt, {
  PaymentAttemptDecision,
  PaymentSubmittedBy,
  VerifyStatus,
} from '../models/PaymentAttempt';
import WebhookEvent from '../models/WebhookEvent';
import { createNotification } from '../utils/notification';
import { NotificationType } from '../models/Notification';
import { broadcastToAdmin } from '../controllers/sseController';
import { isExpiredUnpaid, markOrderExpired } from './orderLifecycle';
import {
  evaluateVerifyRecords,
  extractRequestId,
  extractVerifyRecords,
  formatVerifyReason,
  type EvaluationResult,
} from './verify/evaluate';
import type {
  VerificationProvider,
  VerifyProviderOutcome,
  VerifyScreenshot,
} from './verify/provider';
import { verifyEtProvider } from './verify/verifyEt';
import {
  BANK_LABELS,
  bankToPaymentMethod,
  isVerifyBank,
  isValidReference,
  normalizePhone,
  normalizeReference,
  type VerifyBank,
} from './verify/references';

export const VERIFICATION_POLL_WINDOW_MS = 125_000;

export class PaymentServiceError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 400, code = 'PAYMENT_ERROR') {
    super(message);
    this.name = 'PaymentServiceError';
    this.status = status;
    this.code = code;
  }
}

/** Choose the branch's default receiving account (or its only account). */
export const pickSettlementAccount = (branch: any): string | undefined => {
  const accounts: any[] = Array.isArray(branch?.paymentAccounts)
    ? branch.paymentAccounts
    : [];
  const preferred =
    accounts.find((account) => account?.isDefault) ||
    (accounts.length === 1 ? accounts[0] : undefined);
  const number = preferred?.accountNumber;
  return typeof number === 'string' && number.trim() ? number.trim() : undefined;
};

const appendHistory = (order: any, status: OrderStatus, note: string, at?: Date) => {
  order.statusHistory = order.statusHistory || [];
  order.statusHistory.push({ status, at: at ?? new Date(), note });
};

const safeNotify = async (fn: () => Promise<unknown>) => {
  try {
    await fn();
  } catch (error) {
    console.error('[paymentService] notification failed:', error);
  }
};

export const notifyOrderPaid = async (order: any, note?: string) => {
  await safeNotify(async () => {
    await createNotification({
      branchId: order.branchId,
      type: NotificationType.ORDER_PAID,
      title: 'Order paid',
      message: note
        ? `Order ${order.orderNumber} was paid — ${note}`
        : `Order ${order.orderNumber} was marked paid`,
      data: { orderId: order._id, orderNumber: order.orderNumber },
    });
    broadcastToAdmin(String(order.branchId), 'order-paid', {
      orderId: order._id,
      orderNumber: order.orderNumber,
    });
  });
};

const notifyNeedsReview = async (order: any, reason?: string) => {
  await safeNotify(async () => {
    await createNotification({
      branchId: order.branchId,
      type: NotificationType.PAYMENT_NEEDS_REVIEW,
      title: 'Payment needs review',
      message: `Order ${order.orderNumber} needs payment review${reason ? ` — ${reason}` : ''}`,
      data: { orderId: order._id, orderNumber: order.orderNumber, reason },
    });
    broadcastToAdmin(String(order.branchId), 'payment-needs-review', {
      orderId: order._id,
      orderNumber: order.orderNumber,
      reason,
    });
  });
};

const notifyPaymentFailed = async (order: any, reason?: string) => {
  await safeNotify(async () => {
    await createNotification({
      branchId: order.branchId,
      type: NotificationType.PAYMENT_FAILED,
      title: 'Payment verification failed',
      message: `Payment for order ${order.orderNumber} could not be verified${reason ? ` — ${reason}` : ''}`,
      data: { orderId: order._id, orderNumber: order.orderNumber, reason },
    });
    broadcastToAdmin(String(order.branchId), 'payment-failed', {
      orderId: order._id,
      orderNumber: order.orderNumber,
      reason,
    });
  });
};

export interface ApplyEvaluationResult {
  outcome: 'PAID' | 'NEEDS_REVIEW' | 'FAILED' | 'VERIFYING';
  reason?: string;
  order: any;
  attempt: any;
}

/**
 * Persist an evaluation result onto the attempt + order and emit the matching
 * dashboard notification. Keeps the kitchen-visible invariant: an order only
 * becomes PAID here when payment is verified and every anti-fraud check passed.
 */
export const applyEvaluation = async (params: {
  order: any;
  attempt: any;
  branch?: any;
  evaluation: EvaluationResult;
  rawResult?: unknown;
  now?: Date;
}): Promise<ApplyEvaluationResult> => {
  const { order, attempt, branch } = params;
  const now = params.now ?? new Date();
  let evaluation = { ...params.evaluation };

  if (params.rawResult !== undefined) {
    attempt.rawResult = params.rawResult;
  }

  // Never let a late provider result / poller timeout downgrade an order that
  // was already resolved (e.g. approved manually while verification was pending).
  if (
    order.paymentStatus === PaymentStatus.PAID ||
    order.paymentStatus === PaymentStatus.REFUNDED
  ) {
    attempt.verifyStatus = VerifyStatus.VERIFIED;
    await attempt.save();
    return { outcome: 'PAID', reason: evaluation.reason, order, attempt };
  }

  attempt.verifyStatus = evaluation.verifyStatus as VerifyStatus;
  attempt.reason = evaluation.reason;
  if (evaluation.verifiedAmount !== undefined) attempt.verifiedAmount = evaluation.verifiedAmount;
  if (evaluation.currency !== undefined) attempt.currency = evaluation.currency;
  if (evaluation.senderName !== undefined) attempt.senderName = evaluation.senderName;
  if (evaluation.receiverName !== undefined) attempt.receiverName = evaluation.receiverName;
  if (evaluation.settlementMatch !== undefined) {
    attempt.settlementMatch = evaluation.settlementMatch;
  }

  if (evaluation.outcome === 'VERIFYING') {
    attempt.verifyStatus = VerifyStatus.PENDING;
    attempt.reason = evaluation.reason ?? 'Verification is processing.';
    order.paymentStatus = PaymentStatus.VERIFYING;
    await attempt.save();
    await order.save();
    return {
      outcome: 'VERIFYING',
      reason: attempt.reason,
      order,
      attempt,
    };
  }

  if (evaluation.outcome === 'PAID') {
    // Re-check the order at apply time (the provider call may have taken time).
    if (order.paymentStatus === PaymentStatus.PAID) {
      await attempt.save();
      return { outcome: 'PAID', reason: evaluation.reason, order, attempt };
    }

    if (
      order.status === OrderStatus.CANCELLED ||
      order.status === OrderStatus.COMPLETED
    ) {
      evaluation = {
        ...evaluation,
        outcome: 'NEEDS_REVIEW',
        verifyStatus: 'VERIFIED',
        reason: 'Payment was verified for an order that is no longer payable — review and refund if needed.',
      };
    } else if (
      order.status === OrderStatus.EXPIRED ||
      isExpiredUnpaid(order, now)
    ) {
      markOrderExpired(order, now);
      evaluation = {
        ...evaluation,
        outcome: 'NEEDS_REVIEW',
        verifyStatus: evaluation.verifyStatus,
        reason: evaluation.reason?.includes('expired')
          ? evaluation.reason
          : `${evaluation.reason ? `${evaluation.reason} ` : ''}Payment was verified after the order had already expired.`,
      };
    } else if (order.status !== OrderStatus.AWAITING_PAYMENT) {
      evaluation = {
        ...evaluation,
        outcome: 'NEEDS_REVIEW',
        verifyStatus: 'MISMATCH',
        reason: `Payment was verified while the order was in status ${order.status}.`,
      };
    }
  }

  if (evaluation.outcome === 'PAID') {
    const paidAmount = evaluation.verifiedAmount ?? order.total;
    order.status = OrderStatus.PAID;
    order.paymentStatus = PaymentStatus.PAID;
    order.paidAt = now;
    order.paidAmount = paidAmount;
    order.paymentMethod = bankToPaymentMethod(attempt.bank);
    order.paymentReference = attempt.referenceRaw || attempt.reference;
    const submittedAccount = attempt.rawSubmit?.settlementAccount;
    if (typeof submittedAccount === 'string' && submittedAccount) {
      order.paymentAccount = submittedAccount;
    } else if (branch) {
      const settlement = pickSettlementAccount(branch);
      if (settlement) order.paymentAccount = settlement;
    }
    appendHistory(
      order,
      OrderStatus.PAID,
      `Payment verified automatically via Verify.ET (${BANK_LABELS[attempt.bank as VerifyBank] ?? attempt.bank} ${attempt.reference})${
        evaluation.overpaid ? ' — overpayment recorded' : ''
      }`,
      now
    );
    await attempt.save();
    await order.save();
    await notifyOrderPaid(order);
    return { outcome: 'PAID', reason: evaluation.reason, order, attempt };
  }

  if (evaluation.outcome === 'FAILED') {
    order.paymentStatus = PaymentStatus.FAILED;
    attempt.verifyStatus = evaluation.verifyStatus as VerifyStatus;
    attempt.reason = evaluation.reason;
    appendHistory(
      order,
      order.status,
      `Payment verification failed: ${evaluation.reason ?? 'reference not found'}`,
      now
    );
    await attempt.save();
    await order.save();
    await notifyPaymentFailed(order, evaluation.reason);
    return { outcome: 'FAILED', reason: evaluation.reason, order, attempt };
  }

  // NEEDS_REVIEW
  order.paymentStatus = PaymentStatus.NEEDS_REVIEW;
  attempt.verifyStatus = evaluation.verifyStatus as VerifyStatus;
  attempt.reason = evaluation.reason;
  appendHistory(
    order,
    order.status,
    `Payment needs review: ${evaluation.reason ?? 'manual verification required'}`,
    now
  );
  await attempt.save();
  await order.save();
  await notifyNeedsReview(order, evaluation.reason);
  return { outcome: 'NEEDS_REVIEW', reason: evaluation.reason, order, attempt };
};

export interface SubmitReferenceInput {
  order: any;
  bank: string;
  reference: string;
  phone?: string;
  screenshot?: VerifyScreenshot;
  screenshotUrl?: string;
  submittedBy?: PaymentSubmittedBy;
  provider?: VerificationProvider;
  now?: Date;
}

export interface SubmitReferenceResult {
  order: any;
  attempt: any;
  outcome: ApplyEvaluationResult['outcome'];
  message?: string;
  reason?: string;
}

/**
 * Accept a customer/admin transaction reference, store a PaymentAttempt, call
 * Verify.ET (with idempotency) and advance the order payment state based on
 * the anti-fraud evaluation. Never marks an order PAID on trust alone.
 */
export const submitReference = async (
  input: SubmitReferenceInput
): Promise<SubmitReferenceResult> => {
  const { order } = input;
  const now = input.now ?? new Date();

  if (!isVerifyBank(input.bank)) {
    throw new PaymentServiceError('Choose a supported bank or wallet.', 400, 'INVALID_BANK');
  }
  const bank: VerifyBank = input.bank;
  const reference = normalizeReference(input.reference);
  if (!isValidReference(reference)) {
    throw new PaymentServiceError(
      'Enter a valid transaction reference (4–64 letters or digits).',
      400,
      'INVALID_REFERENCE'
    );
  }
  const referenceRaw = String(input.reference).trim().slice(0, 120);
  const phone = normalizePhone(input.phone);

  if (
    order.paymentStatus === PaymentStatus.PAID ||
    order.paymentStatus === PaymentStatus.REFUNDED
  ) {
    throw new PaymentServiceError('This order has already been paid.', 409, 'ALREADY_PAID');
  }
  if (
    order.status === OrderStatus.CANCELLED ||
    order.status === OrderStatus.COMPLETED ||
    ![OrderStatus.AWAITING_PAYMENT, OrderStatus.EXPIRED].includes(order.status)
  ) {
    throw new PaymentServiceError(
      'This order can no longer be paid.',
      409,
      'ORDER_NOT_PAYABLE'
    );
  }
  if (
    order.paymentStatus === PaymentStatus.SUBMITTED ||
    order.paymentStatus === PaymentStatus.VERIFYING
  ) {
    throw new PaymentServiceError(
      'A payment for this order is already being verified.',
      409,
      'PAYMENT_IN_PROGRESS'
    );
  }
  if (order.paymentStatus === PaymentStatus.NEEDS_REVIEW) {
    throw new PaymentServiceError(
      'Your payment is already waiting for branch review.',
      409,
      'PAYMENT_UNDER_REVIEW'
    );
  }

  // Transition stale unpaid orders to EXPIRED before recording the attempt; a
  // verified payment for an expired order can only go to manual review.
  if (order.status === OrderStatus.AWAITING_PAYMENT) {
    markOrderExpired(order, now);
  }

  const duplicate = await PaymentAttempt.findOne({
    branchId: order.branchId,
    bank,
    reference,
  }).lean();
  if (duplicate) {
    throw new PaymentServiceError(
      'This transaction reference has already been submitted.',
      409,
      'DUPLICATE_REFERENCE'
    );
  }

  const branch = await Branch.findById(order.branchId).lean();
  const settlementAccount = pickSettlementAccount(branch);

  let attempt: any;
  const attemptId = new mongoose.Types.ObjectId();
  try {
    attempt = await PaymentAttempt.create({
      _id: attemptId,
      orderId: order._id,
      branchId: order.branchId,
      bank,
      reference,
      referenceRaw,
      phone,
      screenshotUrl: input.screenshotUrl,
      submittedBy: input.submittedBy ?? PaymentSubmittedBy.CUSTOMER,
      idempotencyKey: `${order._id}:${attemptId}`,
      verifyStatus: VerifyStatus.PENDING,
      rawSubmit: {
        bank,
        reference,
        phone: phone ?? null,
        settlementAccount: settlementAccount ?? null,
        screenshotAttached: Boolean(input.screenshot || input.screenshotUrl),
      },
    });
  } catch (error: any) {
    if (error?.code === 11000) {
      throw new PaymentServiceError(
        'This transaction reference has already been submitted.',
        409,
        'DUPLICATE_REFERENCE'
      );
    }
    throw error;
  }

  order.paymentStatus = PaymentStatus.SUBMITTED;
  order.paymentMethod = bankToPaymentMethod(bank);
  order.paymentReference = referenceRaw;
  appendHistory(
    order,
    order.status,
    `Payment reference submitted via ${BANK_LABELS[bank]}${
      order.status === OrderStatus.EXPIRED ? ' (order already expired)' : ''
    }`,
    now
  );
  await order.save();

  const provider = input.provider ?? verifyEtProvider;

  if (!provider.isConfigured()) {
    const evaluation: EvaluationResult = {
      outcome: 'NEEDS_REVIEW',
      verifyStatus: 'ERROR',
      reason: 'Automatic verification is unavailable — submitted for manual review.',
    };
    const result = await applyEvaluation({
      order,
      attempt,
      branch,
      evaluation,
      rawResult: { skipped: true, reason: 'provider_not_configured' },
      now,
    });
    return { ...result, message: evaluation.reason };
  }

  let outcome: VerifyProviderOutcome;
  try {
    outcome = await provider.submit(
      {
        bank,
        reference,
        settlementAccount,
        phone,
        screenshot: input.screenshot,
      },
      attempt.idempotencyKey
    );
  } catch (error: any) {
    outcome = {
      kind: 'PROVIDER_ERROR',
      code: 'UNAVAILABLE',
      message: error?.message || 'Could not reach Verify.ET',
    };
  }

  if (outcome.kind === 'PENDING') {
    attempt.verifyRequestId = outcome.requestId;
    attempt.verifyStatus = VerifyStatus.PENDING;
    attempt.verifyHttpStatus = 202;
    attempt.rawResult = outcome.raw;
    attempt.reason = 'Verification is processing.';
    order.paymentStatus = PaymentStatus.VERIFYING;
    appendHistory(
      order,
      order.status,
      'Payment submitted — verification in progress',
      now
    );
    await attempt.save();
    await order.save();
    return {
      order,
      attempt,
      outcome: 'VERIFYING',
      message: 'Verification is in progress. We will update your order automatically.',
    };
  }

  if (outcome.kind === 'PROVIDER_ERROR') {
    const evaluation: EvaluationResult = {
      outcome: 'NEEDS_REVIEW',
      verifyStatus: 'ERROR',
      reason: formatVerifyReason(outcome.code),
    };
    attempt.verifyHttpStatus = outcome.httpStatus;
    const result = await applyEvaluation({
      order,
      attempt,
      branch,
      evaluation,
      rawResult: outcome.raw ?? {
        error: outcome.message,
        code: outcome.code,
        retryAfterSeconds: outcome.retryAfterSeconds,
      },
      now,
    });
    return { ...result, message: evaluation.reason };
  }

  // SYNC_RESULT
  attempt.verifyHttpStatus = outcome.httpStatus;
  const records = extractVerifyRecords(outcome.raw);
  const evaluation = evaluateVerifyRecords(records, {
    orderTotal: order.total,
    orderStatus: order.status,
    isExpired: order.status === OrderStatus.EXPIRED || isExpiredUnpaid(order, now),
    settlementAccount,
  });
  const result = await applyEvaluation({
    order,
    attempt,
    branch,
    evaluation,
    rawResult: outcome.raw,
    now,
  });
  return { ...result, message: evaluation.reason };
};

/**
 * Find the PaymentAttempt a webhook payload refers to, then evaluate its
 * verification result. Returns processed=false when no matching attempt exists.
 */
export const processWebhookPayload = async (
  payload: unknown,
  options: { provider?: VerificationProvider; now?: Date } = {}
): Promise<{ processed: boolean; outcome?: string }> => {
  const now = options.now ?? new Date();
  const provider = options.provider ?? verifyEtProvider;
  const requestId = extractRequestId(payload);
  let attempt: any = null;

  if (requestId) {
    attempt = await PaymentAttempt.findOne({ verifyRequestId: requestId });
  }

  let records = extractVerifyRecords(payload);

  if (!attempt && records.length > 0) {
    for (const record of records) {
      const rawRef =
        record.reference ?? record.transactionNumber ?? record.receiptNumber;
      if (typeof rawRef === 'string' && rawRef.trim()) {
        attempt = await PaymentAttempt.findOne({
          reference: normalizeReference(rawRef),
        });
        if (attempt) break;
      }
    }
  }

  if (!attempt) return { processed: false };
  if (
    attempt.reviewDecision === PaymentAttemptDecision.APPROVED ||
    attempt.reviewDecision === PaymentAttemptDecision.REJECTED ||
    attempt.reviewDecision === PaymentAttemptDecision.REFUNDED
  ) {
    return { processed: true, outcome: 'ALREADY_DECIDED' };
  }

  const order = await Order.findById(attempt.orderId);
  if (!order) return { processed: false };
  if (order.paymentStatus === PaymentStatus.PAID || order.paymentStatus === PaymentStatus.REFUNDED) {
    return { processed: true, outcome: order.paymentStatus };
  }

  let rawResult: unknown = payload;
  if (records.length === 0 && requestId) {
    // Some webhook payloads only signal completion; fetch the result.
    let fetched: VerifyProviderOutcome;
    try {
      fetched = await provider.getRequest(requestId);
    } catch (error: any) {
      fetched = {
        kind: 'PROVIDER_ERROR',
        code: 'UNAVAILABLE',
        message: error?.message || 'Could not reach Verify.ET',
      };
    }
    if (fetched.kind === 'SYNC_RESULT') {
      rawResult = fetched.raw;
      records = extractVerifyRecords(fetched.raw);
    } else if (fetched.kind === 'PENDING') {
      attempt.verifyStatus = VerifyStatus.PENDING;
      await attempt.save();
      return { processed: true, outcome: 'VERIFYING' };
    } else if (fetched.kind === 'PROVIDER_ERROR') {
      const result = await applyEvaluation({
        order,
        attempt,
        branch: await Branch.findById(order.branchId).lean(),
        evaluation: {
          outcome: 'NEEDS_REVIEW',
          verifyStatus: 'ERROR',
          reason: formatVerifyReason(fetched.code),
        },
        rawResult: fetched.raw ?? { error: fetched.message, code: fetched.code },
        now,
      });
      return { processed: true, outcome: result.outcome };
    }
  }

  if (requestId && !attempt.verifyRequestId) {
    attempt.verifyRequestId = requestId;
  }

  const branch = await Branch.findById(order.branchId).lean();
  const settlementAccount = pickSettlementAccount(branch);
  const evaluation = evaluateVerifyRecords(records, {
    orderTotal: order.total,
    orderStatus: order.status,
    isExpired: order.status === OrderStatus.EXPIRED || isExpiredUnpaid(order, now),
    settlementAccount,
  });

  if (evaluation.outcome === 'VERIFYING') {
    attempt.verifyStatus = VerifyStatus.PENDING;
    attempt.rawResult = rawResult;
    await attempt.save();
    return { processed: true, outcome: 'VERIFYING' };
  }

  const result = await applyEvaluation({
    order,
    attempt,
    branch,
    evaluation,
    rawResult,
    now,
  });
  return { processed: true, outcome: result.outcome };
};

export const markWebhookEventProcessed = async (
  eventId: string,
  error?: string
): Promise<void> => {
  await WebhookEvent.updateOne(
    { eventId },
    { $set: { processedAt: new Date(), ...(error ? { error: error.slice(0, 500) } : {}) } }
  );
};

/**
 * Poll one VERIFYING attempt via GET /api/verify/:requestId. Times out to
 * NEEDS_REVIEW after ~125s so the customer is never stuck in VERIFYING.
 */
export const processPendingVerification = async (
  attempt: any,
  now: Date = new Date(),
  provider: VerificationProvider = verifyEtProvider
): Promise<string> => {
  if (attempt.verifyStatus !== VerifyStatus.PENDING || !attempt.verifyRequestId) {
    return 'SKIPPED';
  }
  if (attempt.reviewDecision) {
    return 'SKIPPED';
  }

  const age = now.getTime() - new Date(attempt.createdAt).getTime();
  if (Number.isFinite(age) && age > VERIFICATION_POLL_WINDOW_MS) {
    const order = await Order.findById(attempt.orderId);
    if (!order) return 'MISSING';
    if (
      order.paymentStatus === PaymentStatus.PAID ||
      order.paymentStatus === PaymentStatus.REFUNDED
    ) {
      attempt.verifyStatus = VerifyStatus.VERIFIED;
      await attempt.save();
      return order.paymentStatus;
    }
    const branch = await Branch.findById(order.branchId).lean();
    const result = await applyEvaluation({
      order,
      attempt,
      branch,
      evaluation: {
        outcome: 'NEEDS_REVIEW',
        verifyStatus: 'ERROR',
        reason:
          'Verification timed out after 125 seconds — submitted for manual review.',
      },
      rawResult: attempt.rawResult ?? { timeout: true },
      now,
    });
    return result.outcome;
  }

  let outcome: VerifyProviderOutcome;
  try {
    outcome = await provider.getRequest(attempt.verifyRequestId);
  } catch (error: any) {
    outcome = {
      kind: 'PROVIDER_ERROR',
      code: 'UNAVAILABLE',
      message: error?.message || 'Could not reach Verify.ET',
    };
  }

  attempt.lastPolledAt = now;

  if (outcome.kind === 'PENDING') {
    attempt.verifyStatus = VerifyStatus.PENDING;
    if (outcome.raw !== undefined) attempt.rawResult = outcome.raw;
    await attempt.save();
    return 'VERIFYING';
  }

  const order = await Order.findById(attempt.orderId);
  if (!order) {
    await attempt.save();
    return 'MISSING';
  }
  if (order.paymentStatus === PaymentStatus.PAID || order.paymentStatus === PaymentStatus.REFUNDED) {
    attempt.verifyStatus = VerifyStatus.VERIFIED;
    await attempt.save();
    return order.paymentStatus;
  }

  const branch = await Branch.findById(order.branchId).lean();

  if (outcome.kind === 'PROVIDER_ERROR') {
    if (outcome.code === 'UNAVAILABLE' || outcome.code === 'RATE_LIMITED') {
      // Transient outage: keep polling until the timeout window, unless the
      // attempt has already outlived the poll window.
      if (Number.isFinite(age) && age > VERIFICATION_POLL_WINDOW_MS) {
        const result = await applyEvaluation({
          order,
          attempt,
          branch,
          evaluation: {
            outcome: 'NEEDS_REVIEW',
            verifyStatus: 'ERROR',
            reason: formatVerifyReason(outcome.code),
          },
          rawResult: outcome.raw ?? { error: outcome.message },
          now,
        });
        return result.outcome;
      }
      if (outcome.raw !== undefined) attempt.rawResult = outcome.raw;
      await attempt.save();
      return 'VERIFYING';
    }
    const result = await applyEvaluation({
      order,
      attempt,
      branch,
      evaluation: {
        outcome: 'NEEDS_REVIEW',
        verifyStatus: 'ERROR',
        reason: formatVerifyReason(outcome.code),
      },
      rawResult: outcome.raw ?? { error: outcome.message, code: outcome.code },
      now,
    });
    return result.outcome;
  }

  const records = extractVerifyRecords(outcome.raw);
  const settlementAccount = pickSettlementAccount(branch);
  const evaluation = evaluateVerifyRecords(records, {
    orderTotal: order.total,
    orderStatus: order.status,
    isExpired: order.status === OrderStatus.EXPIRED || isExpiredUnpaid(order, now),
    settlementAccount,
  });

  if (evaluation.outcome === 'VERIFYING') {
    attempt.verifyStatus = VerifyStatus.PENDING;
    attempt.rawResult = outcome.raw;
    await attempt.save();
    return 'VERIFYING';
  }

  const result = await applyEvaluation({
    order,
    attempt,
    branch,
    evaluation,
    rawResult: outcome.raw,
    now,
  });
  return result.outcome;
};
