import { z } from 'zod';
import { paymentAccountSchema, deliveryZoneSchema } from './branch.schema';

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

export const updateSettingsSchema = z.object({
  name: z.string().max(200).optional(),
  nameAm: z.string().max(200).optional(),
  nameOm: z.string().max(200).optional(),
  tin: z.string().max(50).optional(),
  description: z.string().max(1000).optional(),
  websiteUrl: z.string().url().optional(),
  address: z.string().max(500).optional(),
  phone: z.string().max(50).optional(),
  email: z.string().email().optional(),
  operatingHours: z.string().max(200).optional(),
  taxRate: z.number().min(0).max(100).optional(),
  isOpen: z.boolean().optional(),
  isAcceptingOrders: z.boolean().optional(),
  bannerUrl: z.string().url().optional(),
  settings: z
    .object({
      logoUrl: z.string().url().optional(),
      primaryColor: z.string().optional(),
      secondaryColor: z.string().optional(),
      bannerUrl: z.string().url().optional(),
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
  paymentAccounts: z.array(paymentAccountSchema).optional(),
  deliveryEnabled: z.boolean().optional(),
  deliveryZones: z.array(deliveryZoneSchema).optional(),
  deliveryHours: z.string().max(200).optional(),
  telegramGroupId: z.string().max(100).optional(),
});
