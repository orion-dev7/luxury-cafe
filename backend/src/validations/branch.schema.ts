import { z } from 'zod';

// ─── Create Branch ──────────────────────────────────────────────────────────

const openingHourSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  openTime: z.string().optional(),
  closeTime: z.string().optional(),
  isClosed: z.boolean().optional().default(false),
});

const socialLinkSchema = z.object({
  platform: z.string().min(1, 'Platform is required'),
  url: z.string().min(1, 'URL is required'),
  isActive: z.boolean().optional().default(true),
});

export const createBranchSchema = z.object({
  name: z.string().min(1, 'Branch name is required').max(200),
  nameAm: z.string().max(200).optional(),
  description: z.string().max(1000).optional(),
  address: z.string().max(500).optional(),
  phone: z.string().max(50).optional(),
  email: z.string().email().optional(),
  websiteUrl: z.string().url().optional(),
  taxRate: z.number().min(0).max(100).optional(),
  operatingHours: z.string().max(200).optional(),
  isOpen: z.boolean().optional(),
  bannerUrl: z.string().url().optional(),
  isActive: z.boolean().optional(),
  settings: z.object({
    logoUrl: z.string().url().optional(),
    primaryColor: z.string().optional(),
    secondaryColor: z.string().optional(),
    bannerUrl: z.string().url().optional(),
  }).optional(),
  openingHours: z.array(openingHourSchema).optional(),
  socialLinks: z.array(socialLinkSchema).optional(),
});

// ─── Update Branch ──────────────────────────────────────────────────────────

export const updateBranchSchema = createBranchSchema.partial();
