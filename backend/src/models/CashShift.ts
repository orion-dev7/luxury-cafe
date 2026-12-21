import mongoose, { Document, Schema } from 'mongoose';

export enum CashShiftStatus {
  OPEN = 'OPEN',
  CLOSED = 'CLOSED',
}

export interface ICashShift extends Document {
  organizationId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  openedBy: mongoose.Types.ObjectId;
  closedBy?: mongoose.Types.ObjectId;
  startingFloat: number;
  cashSales: number; // Total cash payments collected during shift
  cardSales: number;
  transferSales: number;
  cashRefunds: number; // Total cash refunds during shift
  expectedCash: number; // startingFloat + cashSales - cashRefunds
  actualCash?: number; // Physical cash counted by cashier at end of shift
  overageShortage?: number; // actualCash - expectedCash
  status: CashShiftStatus;
  openedAt: Date;
  closedAt?: Date;
  notes?: string;
}

const cashShiftSchema: Schema = new Schema(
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
    openedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    closedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    startingFloat: {
      type: Number,
      required: true,
      default: 0,
    },
    cashSales: {
      type: Number,
      default: 0,
    },
    cardSales: {
      type: Number,
      default: 0,
    },
    transferSales: {
      type: Number,
      default: 0,
    },
    cashRefunds: {
      type: Number,
      default: 0,
    },
    expectedCash: {
      type: Number,
      default: 0,
    },
    actualCash: {
      type: Number,
    },
    overageShortage: {
      type: Number,
    },
    status: {
      type: String,
      enum: Object.values(CashShiftStatus),
      default: CashShiftStatus.OPEN,
    },
    openedAt: {
      type: Date,
      default: Date.now,
    },
    closedAt: {
      type: Date,
    },
    notes: {
      type: String,
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.models.CashShift || mongoose.model<ICashShift>('CashShift', cashShiftSchema);
