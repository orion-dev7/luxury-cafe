import { z } from 'zod';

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

export const paymentAccountSchema = z.object({
  provider: z.enum(['TELEBIRR', 'CBE', 'OTHER']),
  accountName: z.string().min(1).max(150),
  accountNumber: z.string().min(1).max(60),
  isDefault: z.boolean().optional().default(false),
  instructions: z.string().max(500).optional(),
});

export const deliveryZoneSchema = z.object({
  name: z.string().min(1).max(100),
  fee: z.number().min(0),
  minOrder: z.number().min(0).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

const optionalEmailSchema = z.union([
  z.literal(''),
  z.string().trim().email('Enter a valid email address'),
]);

const optionalUrlSchema = z.union([
  z.literal(''),
  z.string().trim().url('Enter a valid URL'),
]);

export const createBranchSchema = z.object({
  name: z.string().min(1, 'Branch name is required').max(200),
  nameAm: z.string().max(200).optional(),
  nameOm: z.string().max(200).optional(),
  tin: z.string().max(50).optional(),
  slug: z.string().min(1).max(120).optional(),
  description: z.string().max(1000).optional(),
  address: z.string().max(500).optional(),
  phone: z.string().max(50).optional(),
  email: optionalEmailSchema.optional(),
  websiteUrl: optionalUrlSchema.optional(),
  taxRate: z.number().min(0).max(100).optional(),
  operatingHours: z.string().max(200).optional(),
  isOpen: z.boolean().optional(),
  isAcceptingOrders: z.boolean().optional(),
  bannerUrl: optionalUrlSchema.optional(),
  isActive: z.boolean().optional(),
  settings: z
    .object({
      logoUrl: optionalUrlSchema.optional(),
      primaryColor: z.string().optional(),
      secondaryColor: z.string().optional(),
      bannerUrl: optionalUrlSchema.optional(),
      printProfile: z
        .object({
          paperWidth: z.number().int().optional(),
          headerText: z.string().max(200).optional(),
          footerText: z.string().max(300).optional(),
          showLogo: z.boolean().optional(),
          itemNameLanguage: z.enum(['en', 'am', 'om']).optional(),
        })
        .optional(),
    })
    .optional(),
  openingHours: z.array(openingHourSchema).optional(),
  socialLinks: z.array(socialLinkSchema).optional(),
  paymentAccounts: z.array(paymentAccountSchema).optional().default([]),
  deliveryEnabled: z.boolean().optional().default(false),
  deliveryZones: z.array(deliveryZoneSchema).optional().default([]),
  deliveryHours: z.string().max(200).optional(),
  telegramGroupId: z.string().max(100).optional(),
});

export const updateBranchSchema = createBranchSchema.partial();

export const copyMenuSchema = z.object({
  sourceBranchId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid source branch id'),
  replaceExisting: z.boolean().optional().default(false),
});
