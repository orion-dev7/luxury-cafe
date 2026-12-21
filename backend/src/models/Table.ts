import mongoose, { Document, Schema } from 'mongoose';

export enum TableStatus {
  AVAILABLE = 'AVAILABLE',
  OCCUPIED = 'OCCUPIED',
  RESERVED = 'RESERVED',
  CLEANING = 'CLEANING',
}

export interface ITable extends Document {
  organizationId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  tableNumber: number;
  capacity: number;
  status: TableStatus;
  assignedWaiterId?: mongoose.Types.ObjectId;
  reservedForName?: string;
  reservedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const tableSchema: Schema = new Schema(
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
    tableNumber: {
      type: Number,
      required: true,
    },
    capacity: {
      type: Number,
      required: true,
      default: 4,
    },
    status: {
      type: String,
      enum: Object.values(TableStatus),
      default: TableStatus.AVAILABLE,
    },
    assignedWaiterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    reservedForName: {
      type: String,
      trim: true,
      default: undefined,
    },
    reservedAt: {
      type: Date,
      default: undefined,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
  }
);

// Ensure unique table numbers per branch
tableSchema.index({ branchId: 1, tableNumber: 1 }, { unique: true });

export default mongoose.models.Table || mongoose.model<ITable>('Table', tableSchema);
