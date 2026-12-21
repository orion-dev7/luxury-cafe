import { IBranch } from '../models/Branch';

// Maps a Branch document to the restaurant settings shape the public menu
// and admin settings screens expect (frontend `RestaurantSettings`).
export const toRestaurantSettings = (branch: IBranch | any) => {
  const socialLink = (platform: string) =>
    branch.socialLinks?.find((link: any) => link.platform === platform)?.url;

  return {
    id: branch._id,
    name: branch.name,
    nameAm: branch.nameAm,
    description: branch.description,
    address: branch.address,
    phone: branch.phone,
    websiteUrl: branch.websiteUrl || socialLink('website'),
    facebookUrl: socialLink('facebook'),
    instagramUrl: socialLink('instagram'),
    operatingHours: branch.operatingHours,
    isOpen: branch.isOpen,
    taxRate: branch.taxRate ?? 0,
    bannerUrl: branch.bannerUrl || branch.settings?.bannerUrl || null,
    settings: {
      logoUrl: branch.settings?.logoUrl || null,
      primaryColor: branch.settings?.primaryColor || '#1E3A8A',
      secondaryColor: branch.settings?.secondaryColor || '#3B82F6',
      bannerUrl: branch.bannerUrl || branch.settings?.bannerUrl || null,
      printProfile: branch.settings?.printProfile || null,
    },
    openingHours: branch.openingHours || [],
    socialLinks: branch.socialLinks || [],
  };
};