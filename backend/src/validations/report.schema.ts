import { z } from 'zod';
import { branchScopedQuerySchema, optionalDateKeySchema } from './common.schema';

export const reportQuerySchema = branchScopedQuerySchema.extend({
  from: optionalDateKeySchema,
  to: optionalDateKeySchema,
});

export const reportExportParamSchema = z.object({
  type: z.enum(['orders', 'items', 'days', 'payments']),
});

export const reportExportQuerySchema = reportQuerySchema;
