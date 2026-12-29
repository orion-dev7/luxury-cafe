import { Request, Response } from 'express';
import Branch from '../models/Branch';
import cloudinary from '../utils/cloudinary';
import { toRestaurantSettings } from '../utils/branchSettings';
import { isValidObjectId } from '../utils/validObjectId';
import { invalidateMenuCache } from '../services/menuCache';

const getCloudinaryPublicId = (url: string) => {
  const parts = url.split('/');
  const filename = parts[parts.length - 1];
  const publicId = filename.split('.')[0];
  return `digital-menu-system/${publicId}`;
};

// Resolve the branch this settings request is scoped to. Admin requests carry
// `req.branchId`; an OWNER without a selected branch falls back to the first
// active branch so the settings screen always has something to edit.
const resolveBranch = async (req: Request) => {
  const filter: Record<string, unknown> = { isActive: true };
  if (req.branchId) {
    filter._id = req.branchId;
  }
  return Branch.findOne(filter);
};

// @desc    Branch settings for admin
// @route   GET /api/admin/settings
// @access  Private
export const getSettings = async (req: Request, res: Response) => {
  try {
    const branch = await resolveBranch(req);
    if (!branch) {
      return res.status(404).json({ success: false, message: 'No active branch found. Create a branch first.' });
    }
    res.status(200).json({ success: true, data: toRestaurantSettings(branch) });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Update branch settings
// @route   PATCH /api/admin/settings
// @access  Private
export const updateSettings = async (req: Request, res: Response) => {
  try {
    const branch = await resolveBranch(req);
    if (!branch) {
      return res.status(404).json({ success: false, message: 'No active branch found. Create a branch first.' });
    }

    const updatableFields = [
      'name',
      'nameAm',
      'nameOm',
      'tin',
      'description',
      'phone',
      'email',
      'address',
      'websiteUrl',
      'operatingHours',
      'taxRate',
      'isOpen',
      'isAcceptingOrders',
      'bannerUrl',
      'openingHours',
      'socialLinks',
      'paymentAccounts',
      'deliveryEnabled',
      'deliveryZones',
      'deliveryHours',
      'telegramGroupId',
    ];

    for (const field of updatableFields) {
      if (req.body[field] !== undefined) {
        (branch as any)[field] = req.body[field];
      }
    }

    if (req.body.settings !== undefined && req.body.settings !== null) {
      branch.settings = { ...branch.settings, ...req.body.settings };
    }

    await branch.save();
    invalidateMenuCache(branch._id);
    res.status(200).json({ success: true, data: toRestaurantSettings(branch) });
  } catch (error) {
    console.error('Update settings error:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Upload/replace branch logo
// @route   POST /api/admin/settings/logo
// @access  Private
export const uploadLogo = async (req: Request, res: Response) => {
  try {
    const branch = await resolveBranch(req);
    if (!branch) {
      return res.status(404).json({ success: false, message: 'No active branch found. Create a branch first.' });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please upload an image file' });
    }

    if (branch.settings.logoUrl) {
      try {
        await cloudinary.uploader.destroy(getCloudinaryPublicId(branch.settings.logoUrl));
      } catch (err) {
        console.error('Error deleting old logo', err);
      }
    }

    branch.settings.logoUrl = req.file.path;
    await branch.save();
    invalidateMenuCache(branch._id);
    res.status(200).json({ success: true, data: { logoUrl: branch.settings.logoUrl } });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Delete branch logo
// @route   DELETE /api/admin/settings/logo
// @access  Private
export const deleteLogo = async (req: Request, res: Response) => {
  try {
    const branch = await resolveBranch(req);
    if (!branch) {
      return res.status(404).json({ success: false, message: 'No active branch found. Create a branch first.' });
    }
    if (!branch.settings.logoUrl) {
      return res.status(404).json({ success: false, message: 'Logo not found' });
    }

    try {
      await cloudinary.uploader.destroy(getCloudinaryPublicId(branch.settings.logoUrl));
    } catch (err) {
      console.error('Error deleting logo from Cloudinary', err);
    }

    branch.settings.logoUrl = undefined;
    await branch.save();
    invalidateMenuCache(branch._id);
    res.status(204).json({ success: true, data: null });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Upload/replace branch banner
// @route   POST /api/admin/settings/banner
// @access  Private
export const uploadBanner = async (req: Request, res: Response) => {
  try {
    const branch = await resolveBranch(req);
    if (!branch) {
      return res.status(404).json({ success: false, message: 'No active branch found. Create a branch first.' });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Please upload an image file' });
    }

    const oldUrl = branch.bannerUrl || branch.settings?.bannerUrl;
    if (oldUrl) {
      try {
        await cloudinary.uploader.destroy(getCloudinaryPublicId(oldUrl));
      } catch (err) {
        console.error('Error deleting old banner', err);
      }
    }

    branch.bannerUrl = req.file.path;
    branch.settings.bannerUrl = req.file.path;
    await branch.save();
    invalidateMenuCache(branch._id);
    res.status(200).json({ success: true, data: { bannerUrl: branch.bannerUrl } });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Delete branch banner
// @route   DELETE /api/admin/settings/banner
// @access  Private
export const deleteBanner = async (req: Request, res: Response) => {
  try {
    const branch = await resolveBranch(req);
    if (!branch) {
      return res.status(404).json({ success: false, message: 'No active branch found. Create a branch first.' });
    }

    const oldUrl = branch.bannerUrl || branch.settings?.bannerUrl;
    if (!oldUrl) {
      return res.status(404).json({ success: false, message: 'Banner not found' });
    }

    try {
      await cloudinary.uploader.destroy(getCloudinaryPublicId(oldUrl));
    } catch (err) {
      console.error('Error deleting banner from Cloudinary', err);
    }

    branch.bannerUrl = undefined;
    branch.settings.bannerUrl = undefined;
    await branch.save();
    invalidateMenuCache(branch._id);
    res.status(204).json({ success: true, data: null });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Public branch info
// @route   GET /api/menu/restaurant?branchId=|?slug=
// @access  Public
export const getPublicRestaurantInfo = async (req: Request, res: Response) => {
  try {
    const filter: Record<string, unknown> = { isActive: true };
    if (req.query.branchId && isValidObjectId(req.query.branchId)) {
      filter._id = req.query.branchId;
    } else if (typeof req.query.slug === 'string' && req.query.slug) {
      filter.slug = req.query.slug.toLowerCase();
    }

    const branch = await Branch.findOne(filter);
    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found' });
    }

    res.status(200).json({ success: true, data: toRestaurantSettings(branch) });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
