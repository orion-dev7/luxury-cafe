import { Request, Response } from 'express';
import Branch from '../models/Branch';
import cloudinary from '../utils/cloudinary';
import { toRestaurantSettings } from '../utils/branchSettings';
import { isValidObjectId } from '../utils/validObjectId';

const getCloudinaryPublicId = (url: string) => {
  const parts = url.split('/');
  const filename = parts[parts.length - 1];
  const publicId = filename.split('.')[0];
  return `digital-menu-system/${publicId}`;
};

// Helper: Resolve the Branch that the request is scoped to.
// Admin requests carry `req.branchId` (set by scopeToOrgAndBranch middleware).
// If none is scoped (e.g. Owner on "All Branches"), fall back to the first active branch.
const resolveBranch = async (req: Request) => {
  const filter: any = { isActive: true };
  if (req.branchId) {
    filter._id = req.branchId;
  }
  return Branch.findOne(filter);
};

// @desc    Get branch settings for admin
// @route   GET /api/admin/settings
// @access  Private
export const getSettings = async (req: Request, res: Response) => {
  try {
    const branch = await resolveBranch(req);
    if (!branch) {
      return res.status(404).json({ success: false, message: 'No active branch found. Create a branch first.' });
    }
    res.status(200).json({ success: true, data: toRestaurantSettings(branch) });
  } catch (error) {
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

    // We update fields if they exist in the payload
    const updatableFields = [
      'name',
      'nameAm',
      'description',
      'phone',
      'email',
      'address',
      'websiteUrl',
      'operatingHours',
      'taxRate',
      'isOpen',
      'bannerUrl',
      'openingHours',
      'socialLinks',
    ];

    updatableFields.forEach(field => {
      if (req.body[field] !== undefined) {
        (branch as any)[field] = req.body[field];
      }
    });

    // Nested settings merge — keeps logo/colors/banner/print profile intact
    // when only a subset is sent (e.g. a print-profile-only update).
    if (req.body.settings !== undefined && req.body.settings !== null) {
      branch.settings = { ...branch.settings, ...req.body.settings };
    }

    await branch.save();
    res.status(200).json({ success: true, data: toRestaurantSettings(branch) });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Upload or replace branch logo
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

    // Delete old logo if it exists
    if (branch.settings.logoUrl) {
      try {
        const publicId = getCloudinaryPublicId(branch.settings.logoUrl);
        await cloudinary.uploader.destroy(publicId);
      } catch (err) {
        console.error('Error deleting old logo', err);
      }
    }

    branch.settings.logoUrl = req.file.path; // Cloudinary URL
    await branch.save();

    res.status(200).json({ success: true, data: { logoUrl: branch.settings.logoUrl } });
  } catch (error) {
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
      const publicId = getCloudinaryPublicId(branch.settings.logoUrl);
      await cloudinary.uploader.destroy(publicId);
    } catch (err) {
      console.error('Error deleting logo from Cloudinary', err);
    }

    branch.settings.logoUrl = undefined;
    await branch.save();

    res.status(204).json({ success: true, data: null });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Upload or replace branch banner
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

    // Delete old banner if it exists
    if (branch.bannerUrl || branch.settings?.bannerUrl) {
      const oldUrl = branch.bannerUrl || branch.settings?.bannerUrl;
      try {
        const publicId = getCloudinaryPublicId(oldUrl as string);
        await cloudinary.uploader.destroy(publicId);
      } catch (err) {
        console.error('Error deleting old banner', err);
      }
    }

    branch.bannerUrl = req.file.path; // Cloudinary URL
    branch.settings.bannerUrl = req.file.path;
    await branch.save();

    res.status(200).json({ success: true, data: { bannerUrl: branch.bannerUrl } });
  } catch (error) {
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

    if (!branch.bannerUrl && !branch.settings?.bannerUrl) {
      return res.status(404).json({ success: false, message: 'Banner not found' });
    }

    try {
      const oldUrl = branch.bannerUrl || branch.settings?.bannerUrl;
      const publicId = getCloudinaryPublicId(oldUrl as string);
      await cloudinary.uploader.destroy(publicId);
    } catch (err) {
      console.error('Error deleting banner from Cloudinary', err);
    }

    branch.bannerUrl = undefined;
    branch.settings.bannerUrl = undefined;
    await branch.save();

    res.status(204).json({ success: true, data: null });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get branch info for public menu
// @route   GET /api/menu/restaurant?branchId=...
// @access  Public
export const getPublicRestaurantInfo = async (req: Request, res: Response) => {
  try {
    const filter: any = { isActive: true };
    if (req.query.branchId && isValidObjectId(req.query.branchId)) {
      filter._id = req.query.branchId;
    }

    const branch = await Branch.findOne(filter);
    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found' });
    }

    res.status(200).json({ success: true, data: toRestaurantSettings(branch) });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};