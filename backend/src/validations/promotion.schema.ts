import { z } from 'zod';
import { mongoId } from './auth.schema';

// ─── Create Promotion ───────────────────────────────────────────────────────

export const createPromotionSchema = z.object({
  title: z.string().min(1, 'Title is required').max(200),
  titleAm: z.string().max(200).optional(),
  description: z.string().max(1000).optional(),
  descriptionAm: z.string().max(1000).optional(),
  discountType: z.enum(['percentage', 'fixed', 'none']).optional().default('none'),
  discountValue: z.number().min(0).optional(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  isActive: z.boolean().optional().default(true),
  foodId: mongoId.optional(),
});

// ─── Update Promotion ───────────────────────────────────────────────────────

export const updatePromotionSchema = createPromotionSchema.partial();
