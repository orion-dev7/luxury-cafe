import { z } from 'zod';
import { mongoId } from './auth.schema';

// ─── Create Food ────────────────────────────────────────────────────────────

export const createFoodSchema = z.object({
  name: z.string().min(1, 'Name is required').max(200),
  nameAm: z.string().max(200).optional(),
  categoryId: mongoId,
  description: z.string().max(1000).optional(),
  descriptionAm: z.string().max(1000).optional(),
  price: z.number().min(0, 'Price must be non-negative'),
  imageUrls: z.array(z.string().url()).optional().default([]),
  isAvailable: z.boolean().optional().default(true),
  isPopular: z.boolean().optional().default(false),
  isChefRecommended: z.boolean().optional().default(false),
  isNewItem: z.boolean().optional().default(false),
  isVegetarian: z.boolean().optional().default(false),
  isVegan: z.boolean().optional().default(false),
  isHalal: z.boolean().optional().default(false),
  isSpicy: z.boolean().optional().default(false),
  containsNuts: z.boolean().optional().default(false),
  isGlutenFree: z.boolean().optional().default(false),
});

// ─── Update Food (all fields optional) ──────────────────────────────────────

export const updateFoodSchema = createFoodSchema.partial();

// ─── Toggle Availability ────────────────────────────────────────────────────

export const toggleAvailabilitySchema = z.object({
  isAvailable: z.boolean({ message: 'isAvailable boolean is required' }),
});

// ─── Query: categoryId filter ───────────────────────────────────────────────

export const foodQuerySchema = z.object({
  categoryId: mongoId.optional(),
});
