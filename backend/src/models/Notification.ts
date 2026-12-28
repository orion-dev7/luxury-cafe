import mongoose, { Document, Schema } from 'mongoose';

export enum NotificationType {
  ORDER_PAID = 'ORDER_PAID',
  PAYMENT_NEEDS_REVIEW = 'PAYMENT_NEEDS_REVIEW',
  PAYMENT_FAILED = 'PAYMENT_FAILED',
  ORDER_PREPARING = 'ORDER_PREPARING',
  ORDER_READY = 'ORDER_READY',
  ORDER_OUT_FOR_DELIVERY = 'ORDER_OUT_FOR_DELIVERY',
  ORDER_DELIVERED = 'ORDER_DELIVERED',
  ORDER_CANCEL_REQUESTED = 'ORDER_CANCEL_REQUESTED',
  ORDER_CANCELLED = 'ORDER_CANCELLED',
  DAILY_SUMMARY = 'DAILY_SUMMARY',
  SYSTEM = 'SYSTEM',
}

export interface INotification extends Document {
  branchId: mongoose.Types.ObjectId;
  /** When set, the notification is for this user only; otherwise branch-wide. */
  userId?: mongoose.Types.ObjectId;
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
    branchId: {
      type: Schema.Types.ObjectId,
      ref: 'Branch',
      required: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: false,
    },
    type: {
      type: String,
      enum: Object.values(NotificationType),
      required: true,
    },
    title: { type: String, required: true },
    message: { type: String, required: true },
    data: { type: Schema.Types.Mixed, default: {} },
    isRead: { type: Boolean, default: false },
    readAt: { type: Date },
  },
  { timestamps: true }
);

notificationSchema.index({ branchId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });

export default mongoose.models.Notification ||
  mongoose.model<INotification>('Notification', notificationSchema);
