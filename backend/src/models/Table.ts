import mongoose, { Document, Schema } from 'mongoose';

export interface ITable extends Document {
  branchId: mongoose.Types.ObjectId;
  tableNumber: number;
  label?: string;
  capacity: number;
  isActive: boolean;
  /** SHA-256 hash of the table's QR token (never expose). */
  tokenHash?: string;
  /** AES-256-GCM encrypted raw token so the admin can render the QR (never expose). */
  tokenCipher?: string;
  lastTokenRotatedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const tableSchema: Schema = new Schema(
  {
    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Branch',
      required: true,
    },
    tableNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    label: {
      type: String,
      trim: true,
      maxlength: 80,
    },
    capacity: {
      type: Number,
      required: true,
      default: 4,
      min: 1,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    tokenHash: {
      type: String,
    },
    tokenCipher: {
      type: String,
    },
    lastTokenRotatedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

tableSchema.index({ branchId: 1, tableNumber: 1 }, { unique: true });
tableSchema.index({ tokenHash: 1 }, { unique: true, sparse: true });

export default mongoose.models.Table || mongoose.model<ITable>('Table', tableSchema);
