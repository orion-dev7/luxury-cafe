import { z } from 'zod';
import { normalizePhone } from '../services/verify/references';
import { isValidDateKey } from '../utils/time';
import { mongoId } from './auth.schema';

/**
 * Phone numbers are normalized to +251[79]XXXXXXXX where possible. Blank
 * values collapse to undefined so optional fields behave like "not provided".
 */
export const optionalPhoneSchema = z
  .string()
  .trim()
  .max(30, 'Phone number is too long')
  .optional()
  .transform((value) => normalizePhone(value));

/** Local calendar date key (YYYY-MM-DD) in the restaurant timezone. */
export const dateKeySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD')
  .refine((value) => isValidDateKey(value), 'Invalid date');

/** Treat an empty query string (`?from=`) as omitted. */
export const optionalDateKeySchema = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  dateKeySchema.optional()
);

/** URL-safe opaque token (order public token, table token, SSE ticket). */
export const opaqueTokenSchema = z
  .string()
  .trim()
  .min(8, 'Invalid token')
  .max(500, 'Invalid token')
  .regex(/^[A-Za-z0-9_-]+$/, 'Invalid token');

/** Optional trimmed query/body string where blank values mean \"not provided\". */
export const optionalTrimmedString = (max = 200) =>
  z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.string().trim().max(max).optional()
  );

/** Optional Mongo ObjectId where blank query values mean \"not provided\". */
export const optionalMongoId = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  mongoId.optional()
);

/** Build a params schema for a single MongoDB ObjectId path parameter. */
export const idParamSchema = (field: string) => z.object({ [field]: mongoId });

/** Admin list endpoints accept an optional branchId for scope resolution. */
export const branchScopedQuerySchema = z.object({
  branchId: mongoId.optional(),
});
