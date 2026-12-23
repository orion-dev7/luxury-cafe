import mongoose, { Document, Schema } from 'mongoose';

export interface ICategory extends Document {
  branchId: mongoose.Types.ObjectId;
  name: string;
  nameAm?: string;
  nameOm?: string;
  displayOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const CategorySchema: Schema = new Schema(
  {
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
    nameAm: {
      type: String,
      trim: true,
    },
    nameOm: {
      type: String,
      trim: true,
    },
    displayOrder: {
      type: Number,
      required: true,
      default: 0,
    },
    isActive: {
      type: Boolean,
      required: true,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

CategorySchema.index({ branchId: 1, displayOrder: 1, name: 1 });
CategorySchema.index({ branchId: 1, isActive: 1, displayOrder: 1 });

export default mongoose.model<ICategory>('Category', CategorySchema);
