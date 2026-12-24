import { IBranch } from '../models/Branch';

/**
 * Map a Branch document to the settings shape the public menu and admin
 * settings screens expect (frontend `RestaurantSettings`).
 */
export const toRestaurantSettings = (branch: IBranch | any) => {
  const socialLink = (platform: string) =>
    branch.socialLinks?.find((link: any) => link.platform === platform)?.url;

  return {
    id: branch._id,
    name: branch.name,
    nameAm: branch.nameAm,
    nameOm: branch.nameOm,
    tin: branch.tin || '',
    slug: branch.slug,
    description: branch.description,
    address: branch.address,
    phone: branch.phone,
    email: branch.email,
    websiteUrl: branch.websiteUrl || socialLink('website'),
    facebookUrl: socialLink('facebook'),
    instagramUrl: socialLink('instagram'),
    youtubeUrl: socialLink('youtube'),
    tiktokUrl: socialLink('tiktok'),
    xUrl: socialLink('x') || socialLink('twitter'),
    operatingHours: branch.operatingHours,
    isOpen: branch.isOpen,
    isAcceptingOrders: branch.isAcceptingOrders,
    taxRate: branch.taxRate ?? 15,
    bannerUrl: branch.bannerUrl || branch.settings?.bannerUrl || null,
    settings: {
      logoUrl: branch.settings?.logoUrl || null,
      primaryColor: branch.settings?.primaryColor || '#8c5e24',
      secondaryColor: branch.settings?.secondaryColor || '#7a2e2e',
      bannerUrl: branch.bannerUrl || branch.settings?.bannerUrl || null,
      printProfile: branch.settings?.printProfile || null,
    },
    openingHours: branch.openingHours || [],
    socialLinks: branch.socialLinks || [],
    paymentAccounts: branch.paymentAccounts || [],
    deliveryEnabled: Boolean(branch.deliveryEnabled),
    deliveryZones: branch.deliveryZones || [],
    deliveryHours: branch.deliveryHours || '',
    telegramGroupId: branch.telegramGroupId || '',
  };
};
