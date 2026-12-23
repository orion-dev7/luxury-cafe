import { z } from 'zod';
import { mongoId } from './auth.schema';

// ─── Create Category ────────────────────────────────────────────────────────

export const createCategorySchema = z.object({
  name: z.string().min(1, 'Category name is required').max(100),
  nameAm: z.string().max(100).optional(),
  nameOm: z.string().max(100).optional(),
  displayOrder: z.number().int().min(0).optional(),
  isActive: z.boolean().optional().default(true),
});

// ─── Update Category ────────────────────────────────────────────────────────

export const updateCategorySchema = createCategorySchema.partial();

// ─── Reorder Categories ─────────────────────────────────────────────────────

export const reorderCategoriesSchema = z.object({
  order: z.array(z.object({
    id: mongoId,
    displayOrder: z.number().int().min(0),
  })).min(1, 'Order array must not be empty'),
});
