import mongoose, { Document, Schema } from 'mongoose';
import { VERIFY_BANKS } from '../services/verify/references';

export enum VerifyStatus {
  PENDING = 'PENDING',
  VERIFIED = 'VERIFIED',
  NOT_FOUND = 'NOT_FOUND',
  MISMATCH = 'MISMATCH',
  ERROR = 'ERROR',
}

export enum PaymentAttemptDecision {
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  REFUNDED = 'REFUNDED',
}

export enum PaymentSubmittedBy {
  CUSTOMER = 'CUSTOMER',
  ADMIN = 'ADMIN',
}

export interface ISettlementMatch {
  matched?: boolean;
  confidence?: number;
  ambiguous?: boolean;
  reason?: string;
}

export interface IPaymentAttempt extends Document {
  orderId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  bank: string;
  /** Normalized reference — used for duplicate detection. */
  reference: string;
  referenceRaw: string;
  phone?: string;
  screenshotUrl?: string;
  submittedBy: PaymentSubmittedBy;
  idempotencyKey: string;
  verifyRequestId?: string;
  verifyStatus: VerifyStatus;
  verifyHttpStatus?: number;
  reason?: string;
  verifiedAmount?: number;
  currency?: string;
  senderName?: string;
  receiverName?: string;
  settlementMatch?: ISettlementMatch;
  rawSubmit?: Record<string, unknown>;
  rawResult?: unknown;
  reviewDecision?: PaymentAttemptDecision;
  reviewedBy?: mongoose.Types.ObjectId;
  reviewedAt?: Date;
  reviewNote?: string;
  lastPolledAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const paymentAttemptSchema: Schema = new Schema(
  {
    orderId: {
      type: Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
    },
    branchId: {
      type: Schema.Types.ObjectId,
      ref: 'Branch',
      required: true,
    },
    bank: {
      type: String,
      enum: [...VERIFY_BANKS],
      required: true,
    },
    reference: { type: String, required: true, trim: true },
    referenceRaw: { type: String, required: true, trim: true, maxlength: 120 },
    phone: { type: String, trim: true, maxlength: 30 },
    screenshotUrl: { type: String },
    submittedBy: {
      type: String,
      enum: Object.values(PaymentSubmittedBy),
      default: PaymentSubmittedBy.CUSTOMER,
    },
    idempotencyKey: { type: String, required: true },
    verifyRequestId: { type: String, trim: true },
    verifyStatus: {
      type: String,
      enum: Object.values(VerifyStatus),
      default: VerifyStatus.PENDING,
    },
    verifyHttpStatus: { type: Number },
    reason: { type: String, maxlength: 500 },
    verifiedAmount: { type: Number, min: 0 },
    currency: { type: String, trim: true },
    senderName: { type: String, trim: true },
    receiverName: { type: String, trim: true },
    settlementMatch: {
      matched: Boolean,
      confidence: Number,
      ambiguous: Boolean,
      reason: String,
    },
    rawSubmit: { type: Schema.Types.Mixed },
    rawResult: { type: Schema.Types.Mixed },
    reviewDecision: {
      type: String,
      enum: Object.values(PaymentAttemptDecision),
    },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
    reviewNote: { type: String, maxlength: 300 },
    lastPolledAt: { type: Date },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

// One receipt (transaction reference) can pay exactly one order — globally,
// across every branch, day and bank. References are normalized before storage,
// so formatting variants collide as well. The record is kept permanently (no
// TTL): rejected/refunded attempts also keep their reference consumed.
paymentAttemptSchema.index(
  { reference: 1 },
  {
    unique: true,
    partialFilterExpression: { reference: { $type: 'string' } },
  }
);
paymentAttemptSchema.index({ orderId: 1, createdAt: -1 });
paymentAttemptSchema.index({ verifyStatus: 1, verifyRequestId: 1 });
paymentAttemptSchema.index(
  { idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  }
);

export default mongoose.models.PaymentAttempt ||
  mongoose.model<IPaymentAttempt>('PaymentAttempt', paymentAttemptSchema);
