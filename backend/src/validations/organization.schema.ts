import { z } from 'zod';

// ─── Create Organization ────────────────────────────────────────────────────

export const createOrganizationSchema = z.object({
  name: z.string().min(1, 'Organization name is required').max(200),
  email: z.string().email().optional(),
  phone: z.string().max(50).optional(),
  website: z.string().url().optional(),
  currency: z.string().max(10).optional().default('ETB'),
});

// ─── Update Organization ────────────────────────────────────────────────────

export const updateOrganizationSchema = createOrganizationSchema.partial();
