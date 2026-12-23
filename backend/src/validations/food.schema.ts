import { z } from 'zod';
import { mongoId } from './auth.schema';

// ─── Create Food ────────────────────────────────────────────────────────────

export const createFoodSchema = z.object({
  name: z.string().min(1, 'Name is required').max(200),
  nameAm: z.string().max(200).optional(),
  nameOm: z.string().max(200).optional(),
  categoryId: mongoId,
  description: z.string().max(1000).optional(),
  descriptionAm: z.string().max(1000).optional(),
  descriptionOm: z.string().max(1000).optional(),
  price: z.number().min(0, 'Price must be non-negative'),
  imageUrls: z.array(z.string().url()).optional().default([]),
  sortOrder: z.number().int().min(0).optional(),
  isAvailable: z.boolean().optional().default(true),
  isSoldOut: z.boolean().optional().default(false),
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

export const toggleAvailabilitySchema = z
  .object({
    isAvailable: z.boolean().optional(),
    isSoldOut: z.boolean().optional(),
  })
  .refine((data) => data.isAvailable !== undefined || data.isSoldOut !== undefined, {
    message: 'isAvailable or isSoldOut boolean is required',
  });

// ─── Reorder foods ──────────────────────────────────────────────────────────

export const reorderFoodsSchema = z.object({
  order: z
    .array(
      z.object({
        id: mongoId,
        sortOrder: z.number().int().min(0),
      })
    )
    .min(1, 'Order array must not be empty'),
});

// ─── Query: categoryId filter ───────────────────────────────────────────────

export const foodQuerySchema = z.object({
  categoryId: mongoId.optional(),
  branchId: mongoId.optional(),
});

// ─── Params ─────────────────────────────────────────────────────────────────

export const foodIdParamSchema = z.object({
  foodId: mongoId,
});

// ─── Multipart upload body (existingImageUrls repeated per kept image) ───────

const retainedImageUrl = z.string().trim().min(1).max(1000);

export const uploadFoodImagesSchema = z.object({
  existingImageUrls: z
    .union([
      retainedImageUrl,
      z.array(retainedImageUrl).max(10, 'Too many retained images'),
    ])
    .optional(),
});
