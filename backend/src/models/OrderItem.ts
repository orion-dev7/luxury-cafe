import mongoose, { Document, Schema } from 'mongoose';

export enum OrderItemStatus {
  PENDING = 'PENDING',
  PREPARING = 'PREPARING',
  READY = 'READY',
  SERVED = 'SERVED',
  VOID_REQUESTED = 'VOID_REQUESTED',
  VOIDED = 'VOIDED',
}

export interface IOrderItem extends Document {
  orderId: mongoose.Types.ObjectId;
  foodId: mongoose.Types.ObjectId;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  notes?: string;
  quickNotes?: string[];
  status: OrderItemStatus;
  createdAt: Date;
  updatedAt: Date;
}

const orderItemSchema: Schema = new Schema(
  {
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
    },
    foodId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Food',
      required: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    unitPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    subtotal: {
      type: Number,
      required: true,
    },
    notes: {
      type: String,
    },
    quickNotes: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: Object.values(OrderItemStatus),
      default: OrderItemStatus.PENDING,
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.models.OrderItem || mongoose.model<IOrderItem>('OrderItem', orderItemSchema);
