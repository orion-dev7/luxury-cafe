import { z } from 'zod';
import { mongoId } from './auth.schema';

// ─── Order Item Schemas ─────────────────────────────────────────────────────

const orderItemInput = z.object({
  foodId: mongoId,
  quantity: z.number().int().min(1, 'Quantity must be at least 1'),
  notes: z.string().optional(),
});

// ─── Create Order (Waiter/Admin) ────────────────────────────────────────────

export const createOrderSchema = z.object({
  tableId: mongoId,
  notes: z.string().optional(),
});

// ─── Create Walk-In Order (Cashier POS) ─────────────────────────────────────

export const createWalkInOrderSchema = z.object({
  items: z.array(orderItemInput).min(1, 'At least one item is required'),
  customerName: z.string().optional(),
  paymentMethod: z.enum(['Cash', 'Card', 'Transfer']),
  discount: z.number().min(0).default(0).optional(),
  tipAmount: z.number().min(0).default(0).optional(),
  waiterId: mongoId.nullable().optional(),
  tableId: mongoId.nullable().optional(),
});

// ─── Add Item to Order ──────────────────────────────────────────────────────

export const addOrderItemSchema = z.object({
  foodId: mongoId,
  quantity: z.number().int().min(1, 'Quantity must be at least 1'),
  notes: z.string().optional(),
});

// ─── Update Order Item ──────────────────────────────────────────────────────

export const updateOrderItemSchema = z.object({
  quantity: z.number().int().min(1).optional(),
  notes: z.string().optional(),
});

// ─── Complete Order ─────────────────────────────────────────────────────────

export const completeOrderSchema = z.object({
  discount: z.number().min(0).default(0).optional(),
  paymentMethod: z.enum(['Cash', 'Card', 'Transfer']).optional(),
  collectedByWaiter: z.boolean().optional(),
  tipAmount: z.number().min(0).default(0).optional(),
  guestsCount: z.number().int().min(1).default(1).optional(),
  splitPayments: z.array(
    z.object({
      method: z.enum(['Cash', 'Card', 'Transfer']),
      amount: z.number().min(0),
    }),
  ).optional(),
});

// ─── Cancel Order ───────────────────────────────────────────────────────────

export const cancelOrderSchema = z.object({
  voidReason: z.string().optional(),
});

// ─── Split Order ────────────────────────────────────────────────────────────

export const splitOrderSchema = z.object({
  mode: z.enum(['amount', 'item']),
  splitAmount: z.number().min(0.01).optional(),
  items: z.record(z.string(), z.number().int().min(0)).optional(),
});

// ─── Create Public Order (Customer QR) ──────────────────────────────────────

export const createPublicOrderSchema = z.object({
  tableNumber: z.number().int().min(1),
  customerName: z.string().min(1, 'Customer name is required'),
  phoneNumber: z.string().optional(),
  items: z.array(z.object({
    foodId: mongoId,
    quantity: z.number().int().min(1),
  })).min(1, 'At least one item is required'),
});

// ─── Submit Draft Order (Customer QR) ───────────────────────────────────────

export const submitDraftOrderSchema = z.object({
  tableNumber: z.number().int().min(1),
  branchId: mongoId.optional(),
  customerName: z.string().optional(),
  phoneNumber: z.string().optional(),
  items: z.array(z.object({
    foodId: mongoId,
    quantity: z.number().int().min(1),
  })).min(1, 'At least one item is required'),
});

// ─── Submit Order Feedback ──────────────────────────────────────────────────

export const submitFeedbackSchema = z.object({
  rating: z.number().int().min(1).max(5, 'Rating must be between 1 and 5'),
  comment: z.string().max(1000).optional(),
});
