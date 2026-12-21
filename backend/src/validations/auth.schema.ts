import { z } from 'zod';

// Shared reusable pieces — a MongoDB ObjectId string (24 hex chars)
export const mongoId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ID format');

// ─── Auth ───────────────────────────────────────────────────────────────────

export const loginSchema = z.object({
  email: z.string().min(1, 'Email is required').email('Invalid email format'),
  password: z.string().min(1, 'Password is required'),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(6, 'New password must be at least 6 characters'),
});
