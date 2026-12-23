import { Request, Response } from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import Category from '../models/Category';
import Food from '../models/Food';
import Branch from '../models/Branch';
import Table from '../models/Table';
import { toRestaurantSettings } from '../utils/branchSettings';
import { enrichFoodsForMenu } from '../utils/menuEnrichment';
import { env } from '../config/env';
import {
  getMenuCacheEntry,
  setMenuCacheEntry,
  MENU_CACHE_TTL_MS,
} from '../services/menuCache';
import { hashToken } from '../services/tokens';

const MENU_CACHE_MAX_AGE = Math.max(1, Math.floor(MENU_CACHE_TTL_MS / 1000));

const makeEtag = (payload: unknown): string =>
  `W/"${crypto.createHash('sha1').update(JSON.stringify(payload)).digest('hex')}"`;

const etagMatches = (header: string | string[] | undefined, etag: string): boolean => {
  if (!header) return false;
  const raw = Array.isArray(header) ? header.join(',') : header;
  const normalized = etag.replace(/^W\//, '');
  return raw
    .split(',')
    .map((tag) => tag.trim())
    .some((tag) => {
      if (tag === '*') return true;
      return tag.replace(/^W\//, '') === normalized;
    });
};

const latestDate = (values: unknown[]): string => {
  let max = 0;
  for (const value of values) {
    if (!value) continue;
    const time = new Date(value as string | Date).getTime();
    if (Number.isFinite(time) && time > max) max = time;
  }
  return new Date(max || Date.now()).toISOString();
};

// @desc    List active branches for the public branch picker
// @route   GET /api/menu/branches
// @access  Public
export const getPublicBranches = async (_req: Request, res: Response) => {
  try {
    const branches = await Branch.find({ isActive: true })
      .select('name nameAm nameOm slug address phone bannerUrl settings.logoUrl settings.bannerUrl isOpen isAcceptingOrders deliveryEnabled updatedAt')
      .sort({ createdAt: 1 })
      .lean();

    res.status(200).json({
      success: true,
      data: branches.map((branch: any) => ({
        id: branch._id,
        name: branch.name,
        nameAm: branch.nameAm,
        nameOm: branch.nameOm,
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

// @desc    Complete public menu for one branch (ETag + per-branch cache)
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

    const branch = await Branch.findOne(branchFilter).lean();
    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found' });
    }

    const cacheKey = String(branch._id);
    const cached = getMenuCacheEntry(cacheKey);

    if (cached) {
      res.setHeader('ETag', cached.etag);
      res.setHeader('Cache-Control', `public, max-age=${MENU_CACHE_MAX_AGE}, must-revalidate`);
      if (etagMatches(req.headers['if-none-match'], cached.etag)) {
        return res.status(304).end();
      }
      return res.status(200).json(cached.payload);
    }

    const categories = await Category.find({ isActive: true, branchId: branch._id })
      .sort({ displayOrder: 1, name: 1 })
      .lean();

    const categoryIds = categories.map((c: any) => c._id);
    const foods = enrichFoodsForMenu(
      await Food.find({ categoryId: { $in: categoryIds }, branchId: branch._id })
        .sort({ sortOrder: 1, name: 1 })
        .lean()
    );

    const categoriesWithFoods = categories.map((category: any) => ({
      id: category._id,
      branchId: category.branchId,
      name: category.name,
      nameAm: category.nameAm,
      nameOm: category.nameOm,
      displayOrder: category.displayOrder,
      isActive: category.isActive,
      foods: foods.filter(
        (food: any) => String(food.categoryId) === String(category._id)
      ),
    }));

    const updatedAt = latestDate([
      branch.updatedAt,
      ...categories.map((category: any) => category.updatedAt),
      ...foods.map((food: any) => food.updatedAt),
    ]);

    const payload: Record<string, unknown> = {
      success: true,
      data: {
        restaurant: toRestaurantSettings(branch),
        categories: categoriesWithFoods,
        foods,
        updatedAt,
      },
    };

    const etag = makeEtag(payload);
    setMenuCacheEntry(cacheKey, {
      at: Date.now(),
      etag,
      updatedAt,
      payload,
    });

    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', `public, max-age=${MENU_CACHE_MAX_AGE}, must-revalidate`);
    if (etagMatches(req.headers['if-none-match'], etag)) {
      return res.status(304).end();
    }
    res.status(200).json(payload);
  } catch (error) {
    console.error('Error fetching complete menu:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Resolve a table QR token for a branch slug
// @route   GET /api/menu/table?slug=&t=
// @access  Public
export const resolvePublicTable = async (req: Request, res: Response) => {
  try {
    const slug = typeof req.query.slug === 'string' ? req.query.slug.toLowerCase() : '';
    const token = typeof req.query.t === 'string' ? req.query.t.trim() : '';

    if (!slug || !token) {
      return res.status(400).json({
        success: false,
        message: 'Branch and table token are required',
      });
    }

    const branch = await Branch.findOne({ slug, isActive: true })
      .select('_id name nameAm nameOm slug')
      .lean();
    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found' });
    }

    const table = await Table.findOne({
      branchId: branch._id,
      isActive: true,
      tokenHash: hashToken(token),
    }).lean();

    if (!table) {
      return res.status(404).json({
        success: false,
        message: 'This table QR code is invalid or has been rotated',
      });
    }

    res.status(200).json({
      success: true,
      data: {
        branchId: branch._id,
        branchSlug: branch.slug,
        branchName: branch.name,
        branchNameAm: branch.nameAm,
        branchNameOm: branch.nameOm,
        tableId: table._id,
        tableNumber: table.tableNumber,
        label: table.label,
        capacity: table.capacity,
      },
    });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
