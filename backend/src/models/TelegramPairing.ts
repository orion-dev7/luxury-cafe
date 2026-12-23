import mongoose, { Document, Schema, Types } from 'mongoose';

export enum TelegramPairingPurpose {
  OWNER = 'OWNER',
  BRANCH = 'BRANCH',
}

export interface ITelegramPairing extends Document {
  code: string;
  purpose: TelegramPairingPurpose;
  userId?: Types.ObjectId;
  branchId?: Types.ObjectId;
  telegramChatId?: string;
  expiresAt: Date;
  usedAt?: Date;
  createdAt: Date;
}

const telegramPairingSchema: Schema = new Schema(
  {
    code: { type: String, required: true, unique: true },
    purpose: {
      type: String,
      enum: Object.values(TelegramPairingPurpose),
      default: TelegramPairingPurpose.OWNER,
      required: true,
    },
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
    branchId: { type: Schema.Types.ObjectId, ref: 'Branch' },
    telegramChatId: { type: String },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date },
  },
  { timestamps: true }
);

telegramPairingSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.TelegramPairing ||
  mongoose.model<ITelegramPairing>('TelegramPairing', telegramPairingSchema);
