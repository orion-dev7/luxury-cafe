import mongoose, { Document, Schema, Types } from 'mongoose';

/** Delivery channels supported by the notification outbox. */
export enum NotificationChannel {
  SSE = 'SSE',
  PUSH = 'PUSH',
  TELEGRAM_OWNER = 'TELEGRAM_OWNER',
  TELEGRAM_BRANCH = 'TELEGRAM_BRANCH',
  SMS = 'SMS',
}

export enum DeliveryStatus {
  PENDING = 'PENDING',
  SENT = 'SENT',
  FAILED = 'FAILED',
  DEAD = 'DEAD',
  SKIPPED = 'SKIPPED',
}

export interface INotificationDelivery {
  _id?: Types.ObjectId;
  channel: NotificationChannel;
  status: DeliveryStatus;
  attempts: number;
  nextAttemptAt: Date;
  leaseUntil?: Date;
  lockedBy?: string;
  lastError?: string;
  providerMessageId?: string;
  /** Target chat id / phone / endpoint summary for the admin log. */
  target?: string;
  sentAt?: Date;
  /** SMS delivery report confirmation (DLR). */
  deliveredAt?: Date;
  dlrStatus?: string;
}

export interface INotificationEvent extends Document {
  type: string;
  branchId: Types.ObjectId;
  orderId?: Types.ObjectId;
  /** `${type}:${orderId|branchId}` — prevents duplicate sends on retries. */
  dedupeKey: string;
  title: string;
  message: string;
  payload: Record<string, any>;
  /** SSE event name + data used for the dashboard stream and replay. */
  sseEvent: string;
  sseData: Record<string, any>;
  deliveries: INotificationDelivery[];
  createdAt: Date;
  updatedAt: Date;
}

const deliverySchema = new Schema<INotificationDelivery>(
  {
    channel: {
      type: String,
      enum: Object.values(NotificationChannel),
      required: true,
    },
    status: {
      type: String,
      enum: Object.values(DeliveryStatus),
      default: DeliveryStatus.PENDING,
      required: true,
    },
    attempts: { type: Number, default: 0, min: 0 },
    nextAttemptAt: { type: Date, default: Date.now },
    leaseUntil: { type: Date },
    lockedBy: { type: String },
    lastError: { type: String, maxlength: 1000 },
    providerMessageId: { type: String },
    target: { type: String },
    sentAt: { type: Date },
    deliveredAt: { type: Date },
    dlrStatus: { type: String },
  },
  { _id: true }
);

const notificationEventSchema: Schema = new Schema(
  {
    type: { type: String, required: true, index: true },
    branchId: {
      type: Schema.Types.ObjectId,
      ref: 'Branch',
      required: true,
    },
    orderId: { type: Schema.Types.ObjectId, ref: 'Order' },
    dedupeKey: { type: String, required: true, unique: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    payload: { type: Schema.Types.Mixed, default: {} },
    sseEvent: { type: String, default: 'notification' },
    sseData: { type: Schema.Types.Mixed, default: {} },
    deliveries: { type: [deliverySchema], default: [] },
  },
  { timestamps: true }
);

notificationEventSchema.index({ branchId: 1, createdAt: -1 });
notificationEventSchema.index({ 'deliveries.status': 1, 'deliveries.nextAttemptAt': 1 });
notificationEventSchema.index({ 'deliveries.providerMessageId': 1 });

export default mongoose.models.NotificationEvent ||
  mongoose.model<INotificationEvent>('NotificationEvent', notificationEventSchema);
