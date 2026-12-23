import { z } from 'zod';
import { mongoId } from './auth.schema';
import {
  opaqueTokenSchema,
  optionalMongoId,
  optionalTrimmedString,
} from './common.schema';

const availabilityQuery = z.preprocess(
  (value) => (value === '' ? undefined : value),
  z.enum(['true', 'false']).optional()
);

/** `GET /api/menu?branchId=...` or `?slug=...` */
export const publicMenuQuerySchema = z.object({
  branchId: optionalMongoId,
  slug: optionalTrimmedString(120),
});

/** `GET /api/menu/restaurant?branchId=...` or `?slug=...` */
export const publicRestaurantQuerySchema = publicMenuQuerySchema;

/** `GET /api/menu/categories?branchId=...` */
export const publicBranchQuerySchema = z.object({
  branchId: optionalMongoId,
});

/** `GET /api/menu/table?slug=...&t=...` */
export const publicTableQuerySchema = z.object({
  slug: z.string().trim().min(1, 'Branch is required').max(120),
  t: opaqueTokenSchema,
});

/** `GET /api/menu/foods?branchId=&categoryId=&search=&availability=` */
export const publicFoodsQuerySchema = z.object({
  branchId: optionalMongoId,
  categoryId: optionalMongoId,
  search: optionalTrimmedString(100),
  availability: availabilityQuery,
});

/** `GET /api/menu/foods/:foodId` */
export const publicFoodDetailParamSchema = z.object({
  foodId: mongoId,
});

export const publicFoodDetailQuerySchema = z.object({
  branchId: optionalMongoId,
});
