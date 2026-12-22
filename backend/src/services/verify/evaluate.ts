import { OrderStatus } from '../../models/Order';
import type {
  VerifyDataRecord,
  VerifySettlementMatch,
} from './provider';

export type EvaluationOutcome = 'PAID' | 'NEEDS_REVIEW' | 'FAILED' | 'VERIFYING';

export interface EvaluationContext {
  /** Server-computed order total in ETB. */
  orderTotal: number;
  orderStatus: string;
  isExpired: boolean;
  settlementAccount?: string;
}

export interface EvaluationResult {
  outcome: EvaluationOutcome;
  verifyStatus: 'VERIFIED' | 'NOT_FOUND' | 'MISMATCH' | 'ERROR' | 'PENDING';
  reason?: string;
  record?: VerifyDataRecord;
  verifiedAmount?: number;
  currency?: string;
  senderName?: string;
  receiverName?: string;
  settlementMatch?: VerifySettlementMatch;
  overpaid?: boolean;
}

const asRecord = (value: unknown): Record<string, any> | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, any>)
    : null;

/** Extract verification records from the many shapes Verify.ET can return. */
export const extractVerifyRecords = (payload: unknown): VerifyDataRecord[] => {
  const root = asRecord(payload);
  if (!root) return [];
  const data = root.data;
  if (Array.isArray(data)) return data.filter((entry): entry is VerifyDataRecord => Boolean(asRecord(entry)));
  if (Array.isArray(root.results)) {
    return root.results.filter((entry): entry is VerifyDataRecord => Boolean(asRecord(entry)));
  }
  const nested = asRecord(data);
  if (nested) {
    if (Array.isArray(nested.data)) {
      return nested.data.filter((entry): entry is VerifyDataRecord => Boolean(asRecord(entry)));
    }
    if (Array.isArray(nested.results)) {
      return nested.results.filter((entry): entry is VerifyDataRecord => Boolean(asRecord(entry)));
    }
    if (Array.isArray(nested.records)) {
      return nested.records.filter((entry): entry is VerifyDataRecord => Boolean(asRecord(entry)));
    }
    // A single record nested under data (e.g. polled request result)
    if (
      'verified' in nested ||
      'status' in nested ||
      'amount' in nested ||
      'reference' in nested
    ) {
      return [nested as VerifyDataRecord];
    }
  }
  if ('verified' in root || 'status' in root || 'amount' in root) {
    return [root as VerifyDataRecord];
  }
  return [];
};

export const extractRequestId = (payload: unknown): string | undefined => {
  const root = asRecord(payload);
  if (!root) return undefined;
  const direct = root.requestId ?? root.request_id ?? root.id;
  if (typeof direct === 'string' && direct.trim()) return direct.trim();
  const data = asRecord(root.data);
  const nested = data?.requestId ?? data?.request_id ?? data?.id;
  if (typeof nested === 'string' && nested.trim()) return nested.trim();
  const verification = asRecord(root.verification);
  const fromVerification = verification?.requestId ?? verification?.request_id;
  if (typeof fromVerification === 'string' && fromVerification.trim()) {
    return fromVerification.trim();
  }
  return undefined;
};

const STATUS_SUCCESS = new Set(['success', 'successful', 'verified', 'completed', 'complete']);
const STATUS_PENDING = new Set(['pending', 'processing', 'queued', 'in_progress', 'verifying']);

export const isRecordVerified = (record: VerifyDataRecord): boolean => {
  const status = typeof record.status === 'string' ? record.status.toLowerCase() : '';
  if (record.verified === true) return true;
  if (record.verified === false) return false;
  return STATUS_SUCCESS.has(status);
};

export const isRecordPending = (record: VerifyDataRecord): boolean => {
  const status = typeof record.status === 'string' ? record.status.toLowerCase() : '';
  return STATUS_PENDING.has(status);
};

const toNumber = (value: unknown): number | undefined => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value.replace(/,/g, ''));
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
};

const round2 = (value: number) => Math.round(value * 100) / 100;

export const formatVerifyReason = (code: string): string => {
  switch (code) {
    case 'NO_CREDITS':
      return 'Verify.ET has insufficient credits — submitted for manual review.';
    case 'RATE_LIMITED':
      return 'Verify.ET is rate limiting requests — submitted for manual review.';
    case 'CONFLICT':
      return 'Verify.ET could not match the submitted details — submitted for manual review.';
    case 'UNAVAILABLE':
      return 'Verify.ET is unavailable — submitted for manual review.';
    default:
      return 'Automatic verification failed — submitted for manual review.';
  }
};

/**
 * Decide what an order's payment status should become based on the
 * server-computed order total and Verify.ET's records.
 *
 * Anti-fraud rules:
 *  - amount must be >= order total (overpayment allowed, recorded);
 *  - currency must be ETB;
 *  - the receiving account must match the branch's settlement account;
 *  - a genuine receipt for an expired order goes to manual review, never PAID.
 */
export const evaluateVerifyRecords = (
  records: VerifyDataRecord[],
  ctx: EvaluationContext
): EvaluationResult => {
  if (records.length === 0) {
    return {
      outcome: 'FAILED',
      verifyStatus: 'NOT_FOUND',
      reason: 'Transaction reference was not found or was not verified by Verify.ET.',
    };
  }

  const verifiedRecords = records.filter(isRecordVerified);
  if (verifiedRecords.length === 0) {
    if (records.some(isRecordPending)) {
      return {
        outcome: 'VERIFYING',
        verifyStatus: 'PENDING',
        reason: 'Verification is still processing.',
      };
    }
    return {
      outcome: 'FAILED',
      verifyStatus: 'NOT_FOUND',
      reason: 'Transaction reference was not found or was not verified by Verify.ET.',
      record: records[0],
    };
  }

  // Prefer the first verified record that matches the expected currency/amount
  // if Verify.ET returned multiple candidates; otherwise evaluate the first.
  const record =
    verifiedRecords.find((candidate) => {
      const amount = toNumber(candidate.amount);
      const currency = String(candidate.currency ?? '').toUpperCase();
      return currency === 'ETB' && amount !== undefined && amount >= ctx.orderTotal;
    }) ?? verifiedRecords[0];

  const verifiedAmount = toNumber(record.amount);
  const currency = record.currency ? String(record.currency).toUpperCase() : undefined;
  const settlementMatch = record.settlementAccountMatch;
  const reasons: string[] = [];

  if (!currency) {
    reasons.push('Verify.ET did not confirm the payment currency (expected ETB).');
  } else if (currency !== 'ETB') {
    reasons.push(`Currency mismatch: expected ETB but the receipt is in ${currency}.`);
  }

  let overpaid = false;
  if (verifiedAmount === undefined || verifiedAmount <= 0) {
    reasons.push('Verify.ET did not confirm a valid payment amount.');
  } else if (verifiedAmount + 0.005 < ctx.orderTotal) {
    reasons.push(
      `Underpayment: received ${round2(verifiedAmount)} ETB but the order total is ${round2(ctx.orderTotal)} ETB.`
    );
  } else if (verifiedAmount > ctx.orderTotal + 0.005) {
    overpaid = true;
  }

  if (!ctx.settlementAccount) {
    reasons.push('No default settlement account is configured for this branch.');
  } else if (!settlementMatch) {
    reasons.push('Verify.ET could not confirm which account received the payment.');
  } else if (settlementMatch.matched !== true || settlementMatch.ambiguous === true) {
    reasons.push(
      settlementMatch.reason ||
        (settlementMatch.ambiguous
          ? 'The receiving account match is ambiguous.'
          : 'The payment was not received by the branch settlement account.')
    );
  }

  const expired =
    ctx.orderStatus === OrderStatus.EXPIRED ||
    (ctx.orderStatus === OrderStatus.AWAITING_PAYMENT && ctx.isExpired);
  if (expired) {
    reasons.push('Payment was verified after the order had already expired.');
  }

  const base: EvaluationResult = {
    outcome: 'PAID',
    verifyStatus: 'VERIFIED',
    record,
    verifiedAmount,
    currency,
    senderName: typeof record.senderName === 'string' ? record.senderName : undefined,
    receiverName: typeof record.receiverName === 'string' ? record.receiverName : undefined,
    settlementMatch,
    overpaid,
  };

  if (reasons.length > 0) {
    const mismatch = reasons.some((reason) => !reason.startsWith('Payment was verified after'));
    return {
      ...base,
      outcome: 'NEEDS_REVIEW',
      verifyStatus: mismatch ? 'MISMATCH' : 'VERIFIED',
      reason: reasons.join(' '),
    };
  }

  return base;
};
