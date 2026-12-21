import { z } from 'zod';
import { mongoId } from './auth.schema';

// ─── Create Purchase ────────────────────────────────────────────────────────

export const createPurchaseSchema = z.object({
  inventoryItemId: mongoId,
  quantity: z.number().min(0.01, 'Quantity must be greater than 0'),
  cost: z.number().min(0, 'Cost must be non-negative'),
  supplier: z.string().max(200).optional(),
  date: z.coerce.date().optional(),
});
