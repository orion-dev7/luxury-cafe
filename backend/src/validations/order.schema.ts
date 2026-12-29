import { z } from 'zod';
import { mongoId } from './auth.schema';
import {
  branchScopedQuerySchema,
  opaqueTokenSchema,
  optionalDateKeySchema,
  optionalPhoneSchema,
} from './common.schema';
import { OrderStatus, OrderType, PaymentStatus } from '../models/Order';

const orderItemInput = z.object({
  foodId: mongoId,
  quantity: z.number().int().min(1).max(99),
  notes: z.string().trim().max(300, 'Item note is too long').optional(),
  /** Option ids resolved against the food's own option groups server-side. */
  selectedOptionIds: z
    .array(z.string().trim().min(1).max(64))
    .max(40, 'Too many options selected')
    .optional(),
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
    customerPhone: optionalPhoneSchema,
    tableId: mongoId.optional(),
    tableNumber: z.number().int().min(1).optional(),
    /** Raw table QR token from /b/<slug>?t=...; resolved server-side. */
    tableToken: z.string().trim().min(8).max(500).optional(),
    deliveryAddress: z
      .object({
        line1: z.string().trim().min(1, 'Address is required').max(300),
        landmark: z.string().trim().max(200).optional(),
        phone: optionalPhoneSchema,
      })
      .optional(),
    deliveryZoneName: z.string().trim().max(100).optional(),
    items: z.array(orderItemInput).min(1, 'Add at least one item').max(50),
    notes: z.string().trim().max(500, 'Note is too long').optional(),
    /** Idempotency key: retries with the same key return the same order. */
    clientRequestId: z.string().trim().min(8).max(100).optional(),
  })
  .refine((data) => Boolean(data.branchId || data.branchSlug), requireBranchRef)
  .superRefine((data, ctx) => {
    // QR dine-in orders are tied to a physical table, so a phone is optional.
    // Pickup, delivery and manually-numbered dine-in orders still need one.
    const phoneOptional = data.orderType === 'DINE_IN' && Boolean(data.tableToken);
    const hasPhone =
      Boolean(data.customerPhone) ||
      (data.orderType === 'DELIVERY' && Boolean(data.deliveryAddress?.phone));
    if (!phoneOptional && !hasPhone) {
      ctx.addIssue({
        code: 'custom',
        message:
          data.orderType === 'DELIVERY'
            ? 'A phone number is required for delivery orders'
            : 'A phone number is required for this order',
        path: ['customerPhone'],
      });
    }
  });

export const quotePublicOrderSchema = z
  .object({
    ...branchRefFields,
    orderType: z.enum(['DINE_IN', 'PICKUP', 'DELIVERY']).default('DINE_IN'),
    deliveryZoneName: z.string().trim().max(100).optional(),
    items: z.array(orderItemInput).min(1, 'Add at least one item').max(50),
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

export const cancelRequestSchema = z.object({
  note: z
    .string()
    .trim()
    .max(300, 'Note must be 300 characters or fewer')
    .optional(),
});

export const cancelRequestDecisionSchema = z.object({
  note: z
    .string()
    .trim()
    .max(300, 'Note must be 300 characters or fewer')
    .optional(),
});

/** Accessible statuses only — unpaid statuses can never be queried on the board. */
const publicOrderStatus = z.enum([
  OrderStatus.PAID,
  OrderStatus.PREPARING,
  OrderStatus.READY,
  OrderStatus.OUT_FOR_DELIVERY,
  OrderStatus.COMPLETED,
  OrderStatus.CANCELLED,
]);

export const adminOrdersQuerySchema = branchScopedQuerySchema.extend({
  page: z.coerce.number().int().min(1).max(10000).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  status: publicOrderStatus.optional(),
  paymentStatus: z.nativeEnum(PaymentStatus).optional(),
  orderType: z.nativeEnum(OrderType).optional(),
  search: z.string().trim().max(100).optional(),
  from: optionalDateKeySchema,
  to: optionalDateKeySchema,
});

export const publicOrderTokenParamSchema = z.object({
  token: opaqueTokenSchema,
});
