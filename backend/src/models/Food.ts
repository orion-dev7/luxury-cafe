import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IFood extends Document {
  branchId: Types.ObjectId;
  categoryId: Types.ObjectId;
  name: string;
  nameAm?: string;
  nameOm?: string;
  description?: string;
  descriptionAm?: string;
  descriptionOm?: string;
  price: number;
  imageUrls: string[];
  sortOrder: number;
  isAvailable: boolean;
  isSoldOut: boolean;
  isPopular: boolean;
  isChefRecommended: boolean;
  isNewItem: boolean; // mapped from isNew to avoid mongoose keyword conflicts
  isVegetarian: boolean;
  isVegan: boolean;
  isHalal: boolean;
  isSpicy: boolean;
  containsNuts: boolean;
  isGlutenFree: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const FoodSchema: Schema = new Schema(
  {
    branchId: {
      type: Schema.Types.ObjectId,
      ref: 'Branch',
      required: true,
    },
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: 'Category',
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
    description: {
      type: String,
      trim: true,
    },
    descriptionAm: {
      type: String,
      trim: true,
    },
    descriptionOm: {
      type: String,
      trim: true,
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    imageUrls: {
      type: [String],
      default: [],
    },
    sortOrder: {
      type: Number,
      default: 0,
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
    isSoldOut: {
      type: Boolean,
      default: false,
    },
    isPopular: {
      type: Boolean,
      default: false,
    },
    isChefRecommended: {
      type: Boolean,
      default: false,
    },
    isNewItem: {
      type: Boolean,
      default: false,
    },
    isVegetarian: {
      type: Boolean,
      default: false,
    },
    isVegan: {
      type: Boolean,
      default: false,
    },
    isHalal: {
      type: Boolean,
      default: false,
    },
    isSpicy: {
      type: Boolean,
      default: false,
    },
    containsNuts: {
      type: Boolean,
      default: false,
    },
    isGlutenFree: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

// Phase 20 query-performance indexes
FoodSchema.index({ branchId: 1, categoryId: 1, sortOrder: 1 });
FoodSchema.index({ branchId: 1, isAvailable: 1, categoryId: 1 });
FoodSchema.index({ branchId: 1, categoryId: 1 });

export default mongoose.model<IFood>('Food', FoodSchema);
