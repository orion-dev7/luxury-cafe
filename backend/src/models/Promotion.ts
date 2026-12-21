import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IPromotion extends Document {
  branchId: Types.ObjectId;
  title: string;
  titleAm?: string;
  description?: string;
  descriptionAm?: string;
  discountType?: string;
  discountValue?: number;
  startDate?: Date;
  endDate?: Date;
  isActive: boolean;
  foodId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const PromotionSchema: Schema = new Schema(
  {
    branchId: {
      type: Schema.Types.ObjectId,
      ref: 'Branch',
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    titleAm: {
      type: String,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
    },
    descriptionAm: {
      type: String,
      trim: true,
    },
    discountType: {
      type: String,
      enum: ['percentage', 'fixed', 'none'],
      default: 'none',
    },
    discountValue: {
      type: Number,
      min: 0,
    },
    startDate: {
      type: Date,
    },
    endDate: {
      type: Date,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    foodId: {
      type: Schema.Types.ObjectId,
      ref: 'Food',
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
  }
);

export default mongoose.model<IPromotion>('Promotion', PromotionSchema);
