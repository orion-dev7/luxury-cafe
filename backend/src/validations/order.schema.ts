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

const branchRefFields = {
  branchId: mongoId.optional(),
  branchSlug: z.string().min(1).max(120).optional(),
};

const requireBranchRef = {
  message: 'branchId or branchSlug is required',
  path: ['branchId'] as string[],
};

export const createPublicOrderSchema = z
  .object({
    ...branchRefFields,
    orderType: z.enum(['DINE_IN', 'PICKUP', 'DELIVERY']).default('DINE_IN'),
    customerName: z.string().trim().min(1, 'Name is required').max(120),
    customerPhone: z.string().trim().max(30).optional(),
    tableId: mongoId.optional(),
    tableNumber: z.number().int().min(1).optional(),
    /** Raw table QR token from /b/<slug>?t=...; resolved server-side. */
    tableToken: z.string().trim().min(8).max(500).optional(),
    deliveryAddress: z
      .object({
        line1: z.string().trim().min(1, 'Address is required').max(300),
        landmark: z.string().trim().max(200).optional(),
        phone: z.string().trim().max(30).optional(),
      })
      .optional(),
    deliveryZoneName: z.string().trim().max(100).optional(),
    items: z.array(orderItemInput).min(1, 'Add at least one item'),
    notes: z.string().max(500).optional(),
    /** Idempotency key: retries with the same key return the same order. */
    clientRequestId: z.string().trim().min(8).max(100).optional(),
  })
  .refine((data) => Boolean(data.branchId || data.branchSlug), requireBranchRef)
  .superRefine((data, ctx) => {
    if (
      data.orderType === 'DELIVERY' &&
      !data.customerPhone &&
      !data.deliveryAddress?.phone
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'A phone number is required for delivery orders',
        path: ['customerPhone'],
      });
    }
  });

export const quotePublicOrderSchema = z
  .object({
    ...branchRefFields,
    orderType: z.enum(['DINE_IN', 'PICKUP', 'DELIVERY']).default('DINE_IN'),
    deliveryZoneName: z.string().trim().max(100).optional(),
    items: z.array(orderItemInput).min(1, 'Add at least one item'),
  })
  .refine((data) => Boolean(data.branchId || data.branchSlug), requireBranchRef);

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
