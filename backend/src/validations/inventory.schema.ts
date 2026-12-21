import { z } from 'zod';

// ─── Create Inventory Item ──────────────────────────────────────────────────

export const createInventoryItemSchema = z.object({
  name: z.string().min(1, 'Name is required').max(200),
  currentQuantity: z.number().min(0).optional().default(0),
  minQuantity: z.number().min(0).optional().default(0),
  unit: z.string().min(1, 'Unit is required (e.g. kg, liters, pcs)').max(50),
});

// ─── Update Inventory Item ──────────────────────────────────────────────────

export const updateInventoryItemSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  currentQuantity: z.number().min(0).optional(),
  minQuantity: z.number().min(0).optional(),
  unit: z.string().min(1).max(50).optional(),
});
