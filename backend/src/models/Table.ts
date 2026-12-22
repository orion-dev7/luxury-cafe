import mongoose, { Document, Schema } from 'mongoose';

export interface ITable extends Document {
  branchId: mongoose.Types.ObjectId;
  tableNumber: number;
  capacity: number;
  isActive: boolean;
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
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

tableSchema.index({ branchId: 1, tableNumber: 1 }, { unique: true });

export default mongoose.models.Table || mongoose.model<ITable>('Table', tableSchema);
