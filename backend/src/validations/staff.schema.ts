import { z } from 'zod';
import { mongoId } from './auth.schema';

export const createStaffSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
  email: z.string().min(1, 'Email is required').email('Invalid email format'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  role: z.enum(['OWNER', 'ADMIN']).default('ADMIN'),
  branchIds: z.array(mongoId).optional().default([]),
  /** Legacy single-branch alias accepted by the controller. */
  branchId: mongoId.optional(),
});

export const updateStaffSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  email: z.string().email('Invalid email format').optional(),
  role: z.enum(['OWNER', 'ADMIN']).optional(),
  branchIds: z.array(mongoId).optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(8, 'Password must be at least 8 characters').optional(),
});
