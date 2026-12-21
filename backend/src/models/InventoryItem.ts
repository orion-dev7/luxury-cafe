import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IInventoryItem extends Document {
  organizationId: Types.ObjectId;
  branchId: Types.ObjectId;
  name: string;
  currentQuantity: number;
  minQuantity: number;
  unit: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const InventoryItemSchema: Schema = new Schema(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
    },
    branchId: {
      type: Schema.Types.ObjectId,
      ref: 'Branch',
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    currentQuantity: {
      type: Number,
      required: true,
      default: 0,
    },
    minQuantity: {
      type: Number,
      required: true,
      default: 0,
    },
    unit: {
      type: String,
      required: true,
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    }
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Phase 20 — compound index for the low-stock/branch alert query
InventoryItemSchema.index({ branchId: 1, currentQuantity: 1 });

export default mongoose.model<IInventoryItem>('InventoryItem', InventoryItemSchema);
