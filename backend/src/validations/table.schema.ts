import { z } from 'zod';

export const createTableSchema = z.object({
  tableNumber: z.number().int().min(1, 'Table number must be at least 1'),
  label: z.string().max(80).optional(),
  capacity: z.number().int().min(1).optional().default(4),
  isActive: z.boolean().optional().default(true),
});

export const updateTableSchema = z.object({
  tableNumber: z.number().int().min(1).optional(),
  label: z.string().max(80).optional(),
  capacity: z.number().int().min(1).optional(),
  isActive: z.boolean().optional(),
});

export const createBatchTablesSchema = z.object({
  startingNumber: z.number().int().min(1).optional().default(1),
  count: z.number().int().min(1).max(100).optional().default(1),
  capacity: z.number().int().min(1).optional().default(4),
});
