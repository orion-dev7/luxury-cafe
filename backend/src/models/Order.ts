import mongoose, { Document, Schema } from 'mongoose';

/** Pay-first: unpaid orders are AWAITING_PAYMENT (or EXPIRED/CANCELLED) and never reach the kitchen. */
export enum OrderStatus {
  AWAITING_PAYMENT = 'AWAITING_PAYMENT',
  PAID = 'PAID',
  PREPARING = 'PREPARING',
  READY = 'READY',
  OUT_FOR_DELIVERY = 'OUT_FOR_DELIVERY',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
  EXPIRED = 'EXPIRED',
}

export enum PaymentStatus {
  UNPAID = 'UNPAID',
  SUBMITTED = 'SUBMITTED',
  VERIFYING = 'VERIFYING',
  NEEDS_REVIEW = 'NEEDS_REVIEW',
  NEEDS_PROOF = 'NEEDS_PROOF',
  PAID = 'PAID',
  FAILED = 'FAILED',
  REFUNDED = 'REFUNDED',
}

export enum OrderType {
  DINE_IN = 'DINE_IN',
  PICKUP = 'PICKUP',
  DELIVERY = 'DELIVERY',
}

export enum CancelRequestStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  DECLINED = 'DECLINED',
  WITHDRAWN = 'WITHDRAWN',
}

export interface IDeliveryAddress {
  line1: string;
  landmark?: string;
  phone?: string;
}

export interface IOrder extends Document {
  branchId: mongoose.Types.ObjectId;
  orderNumber: string;
  publicToken: string;
  /** Client-generated idempotency key; retries with the same key return the same order. */
  clientRequestId?: string;
  orderType: OrderType;
  tableId?: mongoose.Types.ObjectId;
  tableNumber?: number;
  customerName: string;
  customerPhone?: string;
  deliveryAddress?: IDeliveryAddress;
  deliveryZoneName?: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  subtotal: number;
  vat: number;
  deliveryFee: number;
  total: number;
  notes?: string;
  paymentReference?: string;
  paymentMethod?: string;
  paymentAccount?: string;
  paidAt?: Date;
  /** Amount Verify.ET/admin confirmed as received (may exceed total). */
  paidAmount?: number;
  refundedAmount?: number;
  refundMethod?: string;
  refundReference?: string;
  refundNote?: string;
  refundedAt?: Date;
  reviewNote?: string;
  /** Customer-safe explanation shown on public tracking when staff rejects a payment. */
  rejectionReason?: string;
  reviewedBy?: mongoose.Types.ObjectId;
  reviewedAt?: Date;
  expiresAt?: Date;
  /**
   * Customer cancellation request lifecycle. Unpaid orders are cancelled
   * immediately (APPROVED); paid/under-review orders wait as PENDING until
   * staff approve or decline. Customers may withdraw a PENDING request.
   */
  cancelRequestedAt?: Date;
  cancelRequestNote?: string;
  cancelRequestStatus?: CancelRequestStatus;
  cancelRequestResolvedAt?: Date;
  cancelRequestResolvedBy?: mongoose.Types.ObjectId;
  /** Optional short message from staff shown to the customer with the decision. */
  cancelRequestDecisionNote?: string;
  cancelledAt?: Date;
  cancelReason?: string;
  statusHistory: {
    status: OrderStatus;
    at: Date;
    note?: string;
    /** Machine-readable code used for customer-safe public timelines. */
    code?: string;
    by?: mongoose.Types.ObjectId;
  }[];
  createdAt: Date;
  updatedAt: Date;
}

const orderSchema: Schema = new Schema(
  {
    branchId: {
      type: Schema.Types.ObjectId,
      ref: 'Branch',
      required: true,
    },
    orderNumber: { type: String, required: true },
    publicToken: { type: String, required: true, unique: true },
    clientRequestId: { type: String, trim: true, maxlength: 100 },
    orderType: {
      type: String,
      enum: Object.values(OrderType),
      default: OrderType.DINE_IN,
      required: true,
    },
    tableId: { type: Schema.Types.ObjectId, ref: 'Table' },
    tableNumber: { type: Number },
    customerName: { type: String, required: true, trim: true, maxlength: 120 },
    customerPhone: { type: String, trim: true },
    deliveryAddress: {
      line1: { type: String, trim: true },
      landmark: { type: String, trim: true },
      phone: { type: String, trim: true },
    },
    deliveryZoneName: { type: String },
    status: {
      type: String,
      enum: Object.values(OrderStatus),
      default: OrderStatus.AWAITING_PAYMENT,
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: Object.values(PaymentStatus),
      default: PaymentStatus.UNPAID,
      required: true,
    },
    subtotal: { type: Number, default: 0, min: 0 },
    vat: { type: Number, default: 0, min: 0 },
    deliveryFee: { type: Number, default: 0, min: 0 },
    total: { type: Number, default: 0, min: 0 },
    notes: { type: String, trim: true, maxlength: 500 },
    paymentReference: { type: String, trim: true },
    paymentMethod: { type: String },
    paymentAccount: { type: String },
    paidAt: { type: Date },
    paidAmount: { type: Number, min: 0 },
    refundedAmount: { type: Number, min: 0 },
    refundMethod: { type: String, trim: true, maxlength: 40 },
    refundReference: { type: String, trim: true, maxlength: 120 },
    refundNote: { type: String, trim: true, maxlength: 300 },
    refundedAt: { type: Date },
    reviewNote: { type: String },
    rejectionReason: { type: String, trim: true, maxlength: 300 },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
    expiresAt: { type: Date },
    cancelRequestedAt: { type: Date },
    cancelRequestNote: { type: String, trim: true, maxlength: 300 },
    cancelRequestStatus: {
      type: String,
      enum: Object.values(CancelRequestStatus),
    },
    cancelRequestResolvedAt: { type: Date },
    cancelRequestResolvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    cancelRequestDecisionNote: { type: String, trim: true, maxlength: 300 },
    cancelledAt: { type: Date },
    cancelReason: { type: String },
    statusHistory: [
      {
        status: { type: String, enum: Object.values(OrderStatus) },
        at: { type: Date, default: Date.now },
        note: { type: String },
        code: { type: String, maxlength: 60 },
        by: { type: Schema.Types.ObjectId, ref: 'User' },
      },
    ],
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

orderSchema.index({ branchId: 1, status: 1, createdAt: -1 });
orderSchema.index({ branchId: 1, orderNumber: 1 }, { unique: true });
orderSchema.index({ branchId: 1, paymentStatus: 1, createdAt: -1 });
orderSchema.index({ createdAt: -1 });
orderSchema.index({ expiresAt: 1 }, { sparse: true });
// Idempotency: one order per clientRequestId within a branch (legacy/seed orders
// without the key are excluded via the partial filter).
orderSchema.index(
  { branchId: 1, clientRequestId: 1 },
  {
    unique: true,
    partialFilterExpression: { clientRequestId: { $type: 'string' } },
  }
);

orderSchema.virtual('items', {
  ref: 'OrderItem',
  localField: '_id',
  foreignField: 'orderId',
});

export default mongoose.models.Order || mongoose.model<IOrder>('Order', orderSchema);
