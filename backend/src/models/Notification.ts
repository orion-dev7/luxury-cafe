import mongoose, { Document, Schema } from 'mongoose';

export enum NotificationType {
  ORDER_NEW = 'ORDER_NEW',
  ORDER_CONFIRMED = 'ORDER_CONFIRMED',
  ORDER_COMPLETED = 'ORDER_COMPLETED',
  BILL_REQUESTED = 'BILL_REQUESTED',
  SERVICE_REQUEST = 'SERVICE_REQUEST',
  VOID_REQUESTED = 'VOID_REQUESTED',
  VOID_APPROVED = 'VOID_APPROVED',
  ORDER_ASSIGNED = 'ORDER_ASSIGNED',
  LOW_STOCK = 'LOW_STOCK',
  SHIFT_REMINDER = 'SHIFT_REMINDER',
}

export interface INotification extends Document {
  organizationId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  userId?: mongoose.Types.ObjectId;
  role?: string;
  type: NotificationType;
  title: string;
  message: string;
  data?: Record<string, any>;
  isRead: boolean;
  readAt?: Date;
  createdAt: Date;
}

const notificationSchema: Schema = new Schema(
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
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: false,
    },
    role: {
      type: String,
      enum: ['OWNER', 'MANAGER', 'CASHIER', 'WAITER'],
      required: false,
    },
    type: {
      type: String,
      enum: Object.values(NotificationType),
      required: true,
    },
    title: {
      type: String,
      required: true,
    },
    message: {
      type: String,
      required: true,
    },
    data: {
      type: Schema.Types.Mixed,
      default: {},
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    readAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ role: 1, branchId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ branchId: 1, createdAt: -1 });
// Phase 29 — type-filtered reads (notification center per-type tabs)
notificationSchema.index({ role: 1, branchId: 1, type: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, type: 1, isRead: 1, createdAt: -1 });

export default mongoose.models.Notification ||
  mongoose.model<INotification>('Notification', notificationSchema);