import { z } from 'zod';

// ─── Open Shift ─────────────────────────────────────────────────────────────

export const openShiftSchema = z.object({
  startingFloat: z.number().min(0).optional().default(0),
  notes: z.string().optional(),
});

// ─── Close Shift ────────────────────────────────────────────────────────────

export const closeShiftSchema = z.object({
  actualCash: z.number().min(0, 'Actual cash must be non-negative'),
  notes: z.string().optional(),
});

// ─── Ping Cashier ───────────────────────────────────────────────────────────

export const pingCashierSchema = z.object({
  message: z.string().optional(),
  type: z.string().optional(),
});
