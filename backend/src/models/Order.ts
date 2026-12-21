import mongoose, { Document, Schema } from 'mongoose';

export enum OrderStatus {
  DRAFT = 'DRAFT',
  OPEN = 'OPEN',
  SUBMITTED = 'SUBMITTED',
  IN_PROGRESS = 'IN_PROGRESS',
  SERVED = 'SERVED',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

export interface IOrder extends Document {
  organizationId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  tableId?: mongoose.Types.ObjectId;
  orderType: 'DINE_IN' | 'WALK_IN';
  waiterId?: mongoose.Types.ObjectId;
  customerName?: string;
  customerPhone?: string;
  orderNumber?: string;
  trackingCode?: string;
  status: OrderStatus;
  assignedByCashier: boolean;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  paymentMethod?: string;
  paymentBreakdown?: { method: 'Cash' | 'Card' | 'Transfer'; amount: number }[];
  notes?: string;
  cashRemittanceStatus: 'NOT_APPLICABLE' | 'PENDING' | 'REMITTED';
  tipAmount: number;
  guestsCount: number;
  voidReason?: string;
  billRequested: boolean;
  statusHistory: {
    status: OrderStatus;
    timestamp: Date;
    note?: string;
  }[];
  createdAt: Date;
  updatedAt: Date;
}

const orderSchema: Schema = new Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Branch',
      required: true,
    },
    tableId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Table',
      required: false,
    },
    orderType: {
      type: String,
      enum: ['DINE_IN', 'WALK_IN'],
      default: 'DINE_IN',
    },
    waiterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    customerName: {
      type: String,
    },
    customerPhone: {
      type: String,
    },
    orderNumber: {
      type: String,
    },
    trackingCode: {
      type: String,
    },
    status: {
      type: String,
      enum: Object.values(OrderStatus),
      default: OrderStatus.OPEN,
    },
    assignedByCashier: {
      type: Boolean,
      default: false,
    },
    subtotal: {
      type: Number,
      default: 0,
    },
    discount: {
      type: Number,
      default: 0,
    },
    tax: {
      type: Number,
      default: 0,
    },
    taxRate: {
      type: Number,
      default: 0,
    },
    total: {
      type: Number,
      default: 0,
    },
    paymentMethod: {
      type: String,
      enum: ['Cash', 'Card', 'Transfer'],
    },
    paymentBreakdown: [
      {
        method: {
          type: String,
          enum: ['Cash', 'Card', 'Transfer'],
        },
        amount: { type: Number, default: 0 },
      },
    ],
    notes: {
      type: String,
    },
    cashRemittanceStatus: {
      type: String,
      enum: ['NOT_APPLICABLE', 'PENDING', 'REMITTED'],
      default: 'NOT_APPLICABLE',
    },
    tipAmount: {
      type: Number,
      default: 0,
    },
    guestsCount: {
      type: Number,
      default: 1,
    },
    voidReason: {
      type: String,
    },
    billRequested: {
      type: Boolean,
      default: false,
    },
    statusHistory: [
      {
        status: { type: String, enum: Object.values(OrderStatus) },
        timestamp: { type: Date, default: Date.now },
        note: { type: String },
      },
    ],
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Query-performance indexes (Phase 20)
orderSchema.index({ branchId: 1, status: 1, createdAt: -1 });
orderSchema.index({ waiterId: 1, status: 1 });

// Phase 29 — index audit additions
// Tracking-code lookups (public tracking + admin search)
orderSchema.index({ trackingCode: 1 });
// Waiter history by date range (sorted createdAt desc, no status filter)
orderSchema.index({ waiterId: 1, createdAt: -1 });

orderSchema.virtual('items', {
  ref: 'OrderItem',
  localField: '_id',
  foreignField: 'orderId',
});

export default mongoose.models.Order || mongoose.model<IOrder>('Order', orderSchema);
