import mongoose, { Document, Schema } from 'mongoose';

export interface IQRCode extends Document {
  branchId: mongoose.Types.ObjectId;
  menuUrl: string;
  qrCodeImageUrl?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const QRCodeSchema: Schema = new Schema(
  {
    branchId: {
      type: Schema.Types.ObjectId,
      ref: 'Branch',
      required: true,
    },
    menuUrl: {
      type: String,
      required: true,
      trim: true,
    },
    qrCodeImageUrl: {
      type: String,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model<IQRCode>('QRCode', QRCodeSchema);
