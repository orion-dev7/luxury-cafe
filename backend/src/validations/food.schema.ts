import { z } from 'zod';
import { mongoId } from './auth.schema';
import { ALLERGENS } from '../models/Food';

const foodOptionSchema = z.object({
  id: z.string().trim().min(1).max(64).optional(),
  name: z.string().trim().min(1, 'Option name is required').max(120),
  nameAm: z.string().trim().max(120).optional(),
  nameOm: z.string().trim().max(120).optional(),
  priceDelta: z.number().min(0, 'Price delta cannot be negative').max(1_000_000).optional().default(0),
  isDefault: z.boolean().optional().default(false),
  isAvailable: z.boolean().optional().default(true),
  sortOrder: z.number().int().min(0).optional().default(0),
});

const foodOptionGroupSchema = z
  .object({
    id: z.string().trim().min(1).max(64).optional(),
    name: z.string().trim().min(1, 'Group name is required').max(120),
    nameAm: z.string().trim().max(120).optional(),
    nameOm: z.string().trim().max(120).optional(),
    description: z.string().trim().max(300).optional(),
    descriptionAm: z.string().trim().max(300).optional(),
    descriptionOm: z.string().trim().max(300).optional(),
    required: z.boolean().optional().default(false),
    minSelections: z.number().int().min(0).max(20).optional().default(0),
    maxSelections: z.number().int().min(1).max(20).optional().default(1),
    sortOrder: z.number().int().min(0).optional().default(0),
    isActive: z.boolean().optional().default(true),
    options: z.array(foodOptionSchema).min(1, 'Add at least one option').max(20, 'Too many options'),
  })
  .superRefine((group, ctx) => {
    if (group.minSelections > group.maxSelections) {
      ctx.addIssue({
        code: 'custom',
        message: 'Minimum selections cannot exceed maximum selections',
        path: ['minSelections'],
      });
    }
    const ids = group.options.map((option) => option.id).filter(Boolean);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({
        code: 'custom',
        message: 'Option ids must be unique within a group',
        path: ['options'],
      });
    }
  });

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
  optionGroups: z
    .array(foodOptionGroupSchema)
    .max(8, 'Too many option groups')
    .optional()
    .default([]),
  allergens: z.array(z.enum(ALLERGENS)).max(ALLERGENS.length).optional().default([]),
  prepMinutes: z.number().int().min(0).max(240).optional(),
  relatedFoodIds: z.array(mongoId).max(4, 'Choose up to 4 paired dishes').optional().default([]),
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
