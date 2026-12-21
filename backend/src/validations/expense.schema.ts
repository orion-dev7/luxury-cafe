import { z } from 'zod';

// ─── Create Expense ─────────────────────────────────────────────────────────

export const createExpenseSchema = z.object({
  category: z.string().min(1, 'Category is required').max(100),
  amount: z.number().min(0.01, 'Amount must be greater than 0'),
  description: z.string().max(500).optional(),
  date: z.coerce.date().optional(),
});
