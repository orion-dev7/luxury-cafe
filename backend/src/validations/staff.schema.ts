import { z } from 'zod';
import { mongoId } from './auth.schema';

// ─── Create Staff ───────────────────────────────────────────────────────────

export const createStaffSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
  email: z.string().min(1, 'Email is required').email('Invalid email format'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  role: z.enum(['OWNER', 'MANAGER', 'CASHIER', 'WAITER']),
  branchId: mongoId.optional(),
});

// ─── Update Staff ───────────────────────────────────────────────────────────

export const updateStaffSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  email: z.string().email('Invalid email format').optional(),
  role: z.enum(['OWNER', 'MANAGER', 'CASHIER', 'WAITER']).optional(),
  branchId: mongoId.nullish(),
  password: z.string().min(6).optional(),
});
