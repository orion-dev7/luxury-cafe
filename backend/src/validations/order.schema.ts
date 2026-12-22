import { z } from 'zod';
import { mongoId } from './auth.schema';

const orderItemInput = z.object({
  foodId: mongoId,
  quantity: z.number().int().min(1).max(99),
  notes: z.string().max(300).optional(),
});

export const createOrderSchema = z.object({
  tableId: mongoId,
  notes: z.string().max(500).optional(),
});

export const createPublicOrderSchema = z
  .object({
    branchId: mongoId.optional(),
    branchSlug: z.string().min(1).max(120).optional(),
    orderType: z.enum(['DINE_IN', 'PICKUP', 'DELIVERY']).default('DINE_IN'),
    customerName: z.string().min(1, 'Name is required').max(120),
    customerPhone: z.string().max(30).optional(),
    tableId: mongoId.optional(),
    tableNumber: z.number().int().min(1).optional(),
    deliveryAddress: z
      .object({
        line1: z.string().min(1, 'Address is required').max(300),
        landmark: z.string().max(200).optional(),
        phone: z.string().max(30).optional(),
      })
      .optional(),
    deliveryZoneName: z.string().max(100).optional(),
    items: z.array(orderItemInput).min(1, 'Add at least one item'),
    notes: z.string().max(500).optional(),
  })
  .refine((data) => Boolean(data.branchId || data.branchSlug), {
    message: 'branchId or branchSlug is required',
    path: ['branchId'],
  });

export const updateOrderStatusSchema = z.object({
  status: z.enum([
    'PAID',
    'PREPARING',
    'READY',
    'OUT_FOR_DELIVERY',
    'COMPLETED',
    'CANCELLED',
  ]),
  note: z.string().max(300).optional(),
});

export const cancelOrderSchema = z.object({
  reason: z.string().max(300).optional(),
});
