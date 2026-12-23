import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IPushSubscription extends Document {
  userId: Types.ObjectId;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  userAgent?: string;
  isActive: boolean;
  failureCount: number;
  lastSeenAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const pushSubscriptionSchema: Schema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    endpoint: { type: String, required: true, unique: true },
    keys: {
      p256dh: { type: String, required: true },
      auth: { type: String, required: true },
    },
    userAgent: { type: String },
    isActive: { type: Boolean, default: true },
    failureCount: { type: Number, default: 0, min: 0 },
    lastSeenAt: { type: Date },
  },
  { timestamps: true }
);

pushSubscriptionSchema.index({ userId: 1, isActive: 1 });

export default mongoose.models.PushSubscription ||
  mongoose.model<IPushSubscription>('PushSubscription', pushSubscriptionSchema);
