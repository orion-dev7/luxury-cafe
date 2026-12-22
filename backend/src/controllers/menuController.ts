import { Request, Response } from 'express';
import mongoose from 'mongoose';
import Category from '../models/Category';
import Food from '../models/Food';
import Branch from '../models/Branch';
import { toRestaurantSettings } from '../utils/branchSettings';
import { enrichFoodsForMenu } from '../utils/menuEnrichment';
import { env } from '../config/env';

interface MenuCacheEntry {
  at: number;
  payload: Record<string, unknown>;
}

const menuCache = new Map<string, MenuCacheEntry>();
const MENU_CACHE_TTL_MS = env.MENU_CACHE_TTL_MS;
const MENU_CACHE_MAX_AGE = Math.max(1, Math.floor(MENU_CACHE_TTL_MS / 1000));

// @desc    List active branches for the public branch picker
// @route   GET /api/menu/branches
// @access  Public
export const getPublicBranches = async (_req: Request, res: Response) => {
  try {
    const branches = await Branch.find({ isActive: true })
      .select('name nameAm slug address phone bannerUrl settings.logoUrl settings.bannerUrl isOpen isAcceptingOrders deliveryEnabled')
      .sort({ createdAt: 1 })
      .lean();

    res.status(200).json({
      success: true,
      data: branches.map((branch: any) => ({
        id: branch._id,
        name: branch.name,
        nameAm: branch.nameAm,
        slug: branch.slug,
        address: branch.address,
        phone: branch.phone,
        bannerUrl: branch.bannerUrl || branch.settings?.bannerUrl,
        logoUrl: branch.settings?.logoUrl,
        isOpen: branch.isOpen,
        isAcceptingOrders: branch.isAcceptingOrders,
        deliveryEnabled: branch.deliveryEnabled,
      })),
    });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Complete public menu for one branch
// @route   GET /api/menu?branchId=|?slug=
// @access  Public
export const getCompleteMenu = async (req: Request, res: Response) => {
  try {
    const branchId = typeof req.query.branchId === 'string' ? req.query.branchId : '';
    const slug = typeof req.query.slug === 'string' ? req.query.slug : '';

    const branchFilter: Record<string, unknown> = { isActive: true };
    if (branchId && mongoose.Types.ObjectId.isValid(branchId)) {
      branchFilter._id = branchId;
    } else if (slug) {
      branchFilter.slug = slug.toLowerCase();
    }

    const cacheKey = branchId || slug || 'default';
    const cached = menuCache.get(cacheKey);
    const now = Date.now();

    if (cached && now - cached.at < MENU_CACHE_TTL_MS) {
      res.setHeader('Cache-Control', `public, max-age=${MENU_CACHE_MAX_AGE}`);
      return res.status(200).json(cached.payload);
    }

    const branch = await Branch.findOne(branchFilter).lean();
    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found' });
    }

    const categories = await Category.find({ isActive: true, branchId: branch._id })
      .sort({ displayOrder: 1, name: 1 })
      .lean();

    const categoryIds = categories.map((c: any) => c._id);
    const foods = enrichFoodsForMenu(
      await Food.find({ categoryId: { $in: categoryIds }, branchId: branch._id }).lean()
    );

    const categoriesWithFoods = categories.map((category: any) => ({
      id: category._id,
      name: category.name,
      nameAm: category.nameAm,
      displayOrder: category.displayOrder,
      foods: foods.filter(
        (food: any) => String(food.categoryId) === String(category._id)
      ),
    }));

    const payload: Record<string, unknown> = {
      success: true,
      data: {
        restaurant: toRestaurantSettings(branch),
        categories: categoriesWithFoods,
        foods,
      },
    };

    menuCache.set(cacheKey, { at: now, payload });
    res.setHeader('Cache-Control', `public, max-age=${MENU_CACHE_MAX_AGE}`);
    res.status(200).json(payload);
  } catch (error) {
    console.error('Error fetching complete menu:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
