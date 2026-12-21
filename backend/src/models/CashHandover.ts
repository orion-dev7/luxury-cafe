import mongoose, { Document, Schema } from 'mongoose';

export interface ICashHandover extends Document {
  organizationId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  shiftId: mongoose.Types.ObjectId;
  waiterId: mongoose.Types.ObjectId;
  cashierId: mongoose.Types.ObjectId;
  amount: number;
  createdAt: Date;
}

const cashHandoverSchema: Schema = new Schema(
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
    shiftId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CashShift',
      required: true,
    },
    waiterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    cashierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    amount: {
      type: Number,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.models.CashHandover || mongoose.model<ICashHandover>('CashHandover', cashHandoverSchema);
