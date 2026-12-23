import mongoose, { Document, Schema } from 'mongoose';

export interface IWebhookEvent extends Document {
  provider: string;
  eventId: string;
  eventType?: string;
  payload?: unknown;
  receivedAt: Date;
  processedAt?: Date;
  error?: string;
}

const webhookEventSchema: Schema = new Schema(
  {
    provider: { type: String, required: true, default: 'verify-et' },
    eventId: { type: String, required: true, unique: true, trim: true },
    eventType: { type: String, trim: true },
    payload: { type: Schema.Types.Mixed },
    receivedAt: { type: Date, default: Date.now },
    processedAt: { type: Date },
    error: { type: String, maxlength: 500 },
  },
  { timestamps: true }
);

webhookEventSchema.index({ provider: 1, eventId: 1 }, { unique: true });
webhookEventSchema.index({ receivedAt: -1 });

export default mongoose.models.WebhookEvent ||
  mongoose.model<IWebhookEvent>('WebhookEvent', webhookEventSchema);
