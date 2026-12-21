import { Request, Response } from 'express';
import mongoose from 'mongoose';
import Category from '../models/Category';
import Food from '../models/Food';
import Branch from '../models/Branch';
import { toRestaurantSettings } from '../utils/branchSettings';
import { enrichFoodsForMenu } from '../utils/menuEnrichment';
import { env } from '../config/env';

// In-memory TTL cache for the public menu. The menu is branch-scoped and only
// changes through admin CRUD, so a short TTL absorbs traffic spikes without
// any query fan-out. Cache rotates naturally on expiry (no manual invalidation).
interface MenuCacheEntry {
  at: number;
  payload: Record<string, unknown>;
}

const menuCache = new Map<string, MenuCacheEntry>();
const MENU_CACHE_TTL_MS = env.MENU_CACHE_TTL_MS;
const MENU_CACHE_MAX_AGE = Math.max(1, Math.floor(MENU_CACHE_TTL_MS / 1000));

// @desc    Get complete public menu
// @route   GET /api/menu?branchId=...
// @access  Public
export const getCompleteMenu = async (req: Request, res: Response) => {
  try {
    // 1. Resolve the branch (public menu is always branch-specific)
    const branchId = req.query.branchId as string;

    const cacheKey = branchId && mongoose.Types.ObjectId.isValid(branchId) ? branchId : 'default';
    const cached = menuCache.get(cacheKey);
    const now = Date.now();

    if (cached && now - cached.at < MENU_CACHE_TTL_MS && cached.payload.success === true) {
      res.setHeader('Cache-Control', `public, max-age=${MENU_CACHE_MAX_AGE}`);
      return res.status(200).json(cached.payload);
    }

    const branchFilter: any = { isActive: true };
    if (branchId && mongoose.Types.ObjectId.isValid(branchId)) {
      branchFilter._id = branchId;
    }

    const branch = await Branch.findOne(branchFilter).lean();

    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found' });
    }

    // 2. Fetch active categories scoped to this branch
    const categories = await Category.find({
      isActive: true,
      branchId: branch._id,
    })
      .sort({ displayOrder: 1 })
      .lean();

    // 3. Fetch foods that belong to those categories within this branch
    const categoryIds = categories.map((c: any) => c._id);
    const foods = enrichFoodsForMenu(
      await Food.find({
        categoryId: { $in: categoryIds },
        branchId: branch._id,
      }).lean()
    );

    // 4. Assemble nested structure
    const categoriesWithFoods = categories.map((category: any) => {
      return {
        id: category._id,
        name: category.name,
        nameAm: category.nameAm,
        displayOrder: category.displayOrder,
        foods: foods
          .filter((f: any) => f.categoryId.toString() === category._id.toString())
          .map((food: any) => ({
            id: food._id,
            name: food.name,
            nameAm: food.nameAm,
            price: food.price,
            description: food.description,
            imageUrl: food.imageUrl,
            imageUrls: food.imageUrls,
            thumbnailUrl: food.thumbnailUrl,
            dietarySummary: food.dietarySummary,
            isAvailable: food.isAvailable,
            isPopular: food.isPopular,
            isNewItem: food.isNewItem,
            isChefRecommended: food.isChefRecommended,
            isVegetarian: food.isVegetarian,
            isVegan: food.isVegan,
            isHalal: food.isHalal,
            isSpicy: food.isSpicy,
            containsNuts: food.containsNuts,
            isGlutenFree: food.isGlutenFree,
          })),
      };
    });

    const payload: Record<string, unknown> = {
      success: true,
      data: {
        restaurant: toRestaurantSettings(branch),
        categories: categoriesWithFoods,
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