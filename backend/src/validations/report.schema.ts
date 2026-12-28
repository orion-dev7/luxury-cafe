import { z } from 'zod';
import { branchScopedQuerySchema, optionalDateKeySchema } from './common.schema';

export const reportQuerySchema = branchScopedQuerySchema.extend({
  from: optionalDateKeySchema,
  to: optionalDateKeySchema,
  /** When enabled, include the immediately preceding period's summary. */
  compare: z.enum(['true', '1']).optional(),
});

export const reportExportParamSchema = z.object({
  type: z.enum(['orders', 'items', 'days', 'hours', 'payments']),
});

export const reportExportQuerySchema = reportQuerySchema;
