import mongoose, { Document, Schema } from 'mongoose';

export interface IOrderItemSelectedOption {
  groupId: string;
  groupName: string;
  groupNameAm?: string;
  groupNameOm?: string;
  optionId: string;
  optionName: string;
  optionNameAm?: string;
  optionNameOm?: string;
  priceDelta: number;
}

export interface IOrderItem extends Document {
  orderId: mongoose.Types.ObjectId;
  foodId: mongoose.Types.ObjectId;
  name: string;
  nameAm?: string;
  nameOm?: string;
  unitPrice: number;
  basePrice?: number;
  optionsPrice?: number;
  selectedOptions?: IOrderItemSelectedOption[];
  quantity: number;
  subtotal: number;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const selectedOptionSchema = new Schema(
  {
    groupId: { type: String, required: true },
    groupName: { type: String, required: true },
    groupNameAm: { type: String },
    groupNameOm: { type: String },
    optionId: { type: String, required: true },
    optionName: { type: String, required: true },
    optionNameAm: { type: String },
    optionNameOm: { type: String },
    priceDelta: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const orderItemSchema: Schema = new Schema(
  {
    orderId: {
      type: Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
    },
    foodId: {
      type: Schema.Types.ObjectId,
      ref: 'Food',
      required: true,
    },
    name: { type: String, required: true },
    nameAm: { type: String },
    nameOm: { type: String },
    unitPrice: { type: Number, required: true, min: 0 },
    basePrice: { type: Number, min: 0 },
    optionsPrice: { type: Number, min: 0 },
    selectedOptions: { type: [selectedOptionSchema], default: undefined },
    quantity: { type: Number, required: true, min: 1 },
    subtotal: { type: Number, required: true, min: 0 },
    notes: { type: String, trim: true, maxlength: 300 },
  },
  { timestamps: true }
);

orderItemSchema.index({ orderId: 1 });

export default mongoose.models.OrderItem ||
  mongoose.model<IOrderItem>('OrderItem', orderItemSchema);
