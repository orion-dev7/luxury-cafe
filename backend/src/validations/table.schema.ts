import { z } from 'zod';
import { mongoId } from './auth.schema';

// ─── Create Table ───────────────────────────────────────────────────────────

export const createTableSchema = z.object({
  tableNumber: z.number().int().min(1, 'Table number must be at least 1'),
  capacity: z.number().int().min(1).optional().default(4),
});

// ─── Update Table ───────────────────────────────────────────────────────────

export const updateTableSchema = z.object({
  tableNumber: z.number().int().min(1).optional(),
  capacity: z.number().int().min(1).optional(),
  status: z.enum(['AVAILABLE', 'OCCUPIED', 'RESERVED', 'CLEANING']).optional(),
});

// ─── Batch Create Tables ────────────────────────────────────────────────────

export const createBatchTablesSchema = z.object({
  startingNumber: z.number().int().min(1).optional().default(1),
  count: z.number().int().min(1).max(100).optional().default(1),
  capacity: z.number().int().min(1).optional().default(4),
});

// ─── Update Table Status ────────────────────────────────────────────────────

export const updateTableStatusSchema = z.object({
  status: z.enum(['AVAILABLE', 'OCCUPIED', 'RESERVED', 'CLEANING']),
  reservedForName: z.string().trim().max(80).optional(),
});

// ─── Assign Waiter ──────────────────────────────────────────────────────────

export const assignWaiterSchema = z.object({
  waiterId: mongoId.nullish(),
});
