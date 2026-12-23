import mongoose, { Document, Schema, Types } from 'mongoose';

export const ALLERGENS = [
  'NUTS',
  'GLUTEN',
  'DAIRY',
  'EGGS',
  'SOY',
  'SESAME',
  'FISH',
  'SHELLFISH',
] as const;

export type Allergen = (typeof ALLERGENS)[number];

export interface IFoodOption {
  id: string;
  name: string;
  nameAm?: string;
  nameOm?: string;
  priceDelta: number;
  isDefault: boolean;
  isAvailable: boolean;
  sortOrder: number;
}

export interface IFoodOptionGroup {
  id: string;
  name: string;
  nameAm?: string;
  nameOm?: string;
  description?: string;
  descriptionAm?: string;
  descriptionOm?: string;
  required: boolean;
  minSelections: number;
  maxSelections: number;
  sortOrder: number;
  isActive: boolean;
  options: IFoodOption[];
}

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
  optionGroups: IFoodOptionGroup[];
  allergens: Allergen[];
  prepMinutes?: number;
  relatedFoodIds: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const optionIdDefault = () => new mongoose.Types.ObjectId().toString();

const FoodOptionSchema = new Schema(
  {
    id: { type: String, required: true, default: optionIdDefault },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    nameAm: { type: String, trim: true, maxlength: 120 },
    nameOm: { type: String, trim: true, maxlength: 120 },
    priceDelta: { type: Number, default: 0, min: 0 },
    isDefault: { type: Boolean, default: false },
    isAvailable: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
  },
  { _id: false }
);

const FoodOptionGroupSchema = new Schema(
  {
    id: { type: String, required: true, default: optionIdDefault },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    nameAm: { type: String, trim: true, maxlength: 120 },
    nameOm: { type: String, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 300 },
    descriptionAm: { type: String, trim: true, maxlength: 300 },
    descriptionOm: { type: String, trim: true, maxlength: 300 },
    required: { type: Boolean, default: false },
    minSelections: { type: Number, default: 0, min: 0 },
    maxSelections: { type: Number, default: 1, min: 1 },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
    options: { type: [FoodOptionSchema], default: [] },
  },
  { _id: false }
);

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
    optionGroups: {
      type: [FoodOptionGroupSchema],
      default: [],
    },
    allergens: {
      type: [{ type: String, enum: ALLERGENS }],
      default: [],
    },
    prepMinutes: {
      type: Number,
      min: 0,
      max: 240,
    },
    relatedFoodIds: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Food' }],
      default: [],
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
