import mongoose, { Document, Schema } from 'mongoose';

export interface IOrderItem extends Document {
  orderId: mongoose.Types.ObjectId;
  foodId: mongoose.Types.ObjectId;
  name: string;
  nameAm?: string;
  nameOm?: string;
  unitPrice: number;
  quantity: number;
  subtotal: number;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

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
    quantity: { type: Number, required: true, min: 1 },
    subtotal: { type: Number, required: true, min: 0 },
    notes: { type: String, trim: true, maxlength: 300 },
  },
  { timestamps: true }
);

orderItemSchema.index({ orderId: 1 });

export default mongoose.models.OrderItem ||
  mongoose.model<IOrderItem>('OrderItem', orderItemSchema);
