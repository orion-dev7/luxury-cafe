import { Request, Response } from 'express';
import QRCode from 'qrcode';
import Branch from '../models/Branch';
import Category from '../models/Category';
import Food from '../models/Food';
import { accessibleBranchIds } from '../middlewares/authMiddleware';
import { env } from '../config/env';
import { invalidateMenuCache } from '../services/menuCache';

const slugify = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

// @desc    List branches the current user may access
// @route   GET /api/admin/branches
// @access  Private
export const getBranches = async (req: Request, res: Response) => {
  try {
    const ids = await accessibleBranchIds(req.user!);
    const branches = await Branch.find({ _id: { $in: ids }, isActive: true }).sort({
      createdAt: 1,
    });
    res.status(200).json({ success: true, data: branches });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get one branch
// @route   GET /api/admin/branches/:id
// @access  Private
export const getBranchById = async (req: Request, res: Response) => {
  try {
    const ids = await accessibleBranchIds(req.user!);
    if (!ids.map(String).includes(String(req.params.id))) {
      return res.status(403).json({ success: false, message: 'Not authorized for this branch' });
    }
    const branch = await Branch.findById(req.params.id);
    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found' });
    }
    res.status(200).json({ success: true, data: branch });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get the single customer menu QR code for a branch
// @route   GET /api/admin/branches/:id/qr
// @access  Private (accessible branch)
export const getBranchQr = async (req: Request, res: Response) => {
  try {
    const ids = await accessibleBranchIds(req.user!);
    if (!ids.map(String).includes(String(req.params.id))) {
      return res.status(403).json({ success: false, message: 'Not authorized for this branch' });
    }
    const branch = await Branch.findById(req.params.id)
      .select('_id name nameAm nameOm slug isActive')
      .lean();
    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found' });
    }

    const base = (env.PUBLIC_BASE_URL || 'http://localhost:4000').replace(/\/+$/, '');
    const url = `${base}/b/${encodeURIComponent(branch.slug)}`;
    const qrDataUrl = await QRCode.toDataURL(url, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 640,
    });

    res.status(200).json({
      success: true,
      data: {
        branchId: String(branch._id),
        branchName: branch.name,
        branchNameAm: branch.nameAm,
        branchNameOm: branch.nameOm,
        slug: branch.slug,
        url,
        qrDataUrl,
        generatedAt: new Date().toISOString(),
      },
    });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Create a branch
// @route   POST /api/admin/branches
// @access  Private (OWNER)
export const createBranch = async (req: Request, res: Response) => {
  try {
    const { name } = req.body;
    const slug = slugify(req.body.slug || name || '');

    if (!slug) {
      return res.status(400).json({ success: false, message: 'A branch slug is required' });
    }

    if (await Branch.exists({ slug })) {
      return res.status(409).json({ success: false, message: 'That branch slug is already in use' });
    }

    const branch = await Branch.create({
      ...req.body,
      name,
      slug,
      taxRate: req.body.taxRate ?? 15,
    });

    invalidateMenuCache(branch._id);
    res.status(201).json({ success: true, data: branch });
  } catch (error: any) {
    if (error?.code === 11000) {
      return res.status(409).json({ success: false, message: 'That branch slug is already in use' });
    }
    console.error('Create branch error:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Update a branch
// @route   PUT /api/admin/branches/:id
// @access  Private (OWNER)
export const updateBranch = async (req: Request, res: Response) => {
  try {
    const payload = { ...req.body };
    delete payload._id;
    delete payload.createdAt;
    delete payload.updatedAt;

    if (payload.slug) {
      payload.slug = slugify(payload.slug);
      if (!payload.slug) {
        return res.status(400).json({ success: false, message: 'A branch slug is required' });
      }
    }

    const branch = await Branch.findByIdAndUpdate(req.params.id, payload, {
      returnDocument: 'after',
      runValidators: true,
    });

    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found' });
    }

    invalidateMenuCache(branch._id);
    res.status(200).json({ success: true, data: branch });
  } catch (error: any) {
    if (error?.code === 11000) {
      return res.status(409).json({ success: false, message: 'That branch slug is already in use' });
    }
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Deactivate a branch (soft delete — orders keep their branch)
// @route   DELETE /api/admin/branches/:id
// @access  Private (OWNER)
export const deleteBranch = async (req: Request, res: Response) => {
  try {
    const branch = await Branch.findByIdAndUpdate(
      req.params.id,
      { isActive: false, isAcceptingOrders: false, isOpen: false },
      { returnDocument: 'after' }
    );
    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found' });
    }
    invalidateMenuCache(branch._id);
    res.status(200).json({ success: true, data: branch });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Copy the menu (categories + foods) from another branch
// @route   POST /api/admin/branches/:id/copy-menu
// @access  Private (OWNER / assigned ADMIN)
export const copyMenu = async (req: Request, res: Response) => {
  try {
    const targetId = String(req.params.id);
    const sourceId = String(req.body.sourceBranchId);
    const replaceExisting = Boolean(req.body.replaceExisting);

    if (targetId === sourceId) {
      return res.status(400).json({
        success: false,
        message: 'Choose a different source branch',
      });
    }

    const ids = (await accessibleBranchIds(req.user!)).map(String);
    if (!ids.includes(targetId) || !ids.includes(sourceId)) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized for one of the branches',
      });
    }

    const [target, source] = await Promise.all([
      Branch.findOne({ _id: targetId, isActive: true }),
      Branch.findOne({ _id: sourceId, isActive: true }),
    ]);
    if (!target || !source) {
      return res.status(404).json({ success: false, message: 'Branch not found' });
    }

    const existingCount = await Category.countDocuments({ branchId: target._id });
    if (existingCount > 0 && !replaceExisting) {
      return res.status(409).json({
        success: false,
        message:
          'This branch already has a menu. Confirm replacing it or remove its categories first.',
      });
    }

    if (existingCount > 0) {
      await Promise.all([
        Food.deleteMany({ branchId: target._id }),
        Category.deleteMany({ branchId: target._id }),
      ]);
    }

    const sourceCategories = await Category.find({ branchId: source._id }).sort({
      displayOrder: 1,
      name: 1,
    });
    const sourceFoods = await Food.find({ branchId: source._id }).sort({
      sortOrder: 1,
      name: 1,
    });

    const categoryIdMap = new Map<string, unknown>();
    let copiedCategories = 0;
    let copiedFoods = 0;

    for (const sourceCategory of sourceCategories) {
      const category = await Category.create({
        branchId: target._id,
        name: sourceCategory.name,
        nameAm: sourceCategory.nameAm,
        nameOm: sourceCategory.nameOm,
        displayOrder: sourceCategory.displayOrder,
        isActive: sourceCategory.isActive,
      });
      categoryIdMap.set(String(sourceCategory._id), category._id);
      copiedCategories += 1;
    }

    const foodsToCreate = sourceFoods
      .filter((food) => categoryIdMap.has(String(food.categoryId)))
      .map((food: any) => ({
        branchId: target._id,
        categoryId: categoryIdMap.get(String(food.categoryId)),
        name: food.name,
        nameAm: food.nameAm,
        nameOm: food.nameOm,
        description: food.description,
        descriptionAm: food.descriptionAm,
        descriptionOm: food.descriptionOm,
        price: food.price,
        imageUrls: food.imageUrls || [],
        sortOrder: food.sortOrder ?? 0,
        isAvailable: food.isAvailable,
        isSoldOut: Boolean(food.isSoldOut),
        isPopular: food.isPopular,
        isChefRecommended: food.isChefRecommended,
        isNewItem: food.isNewItem,
        isVegetarian: food.isVegetarian,
        isVegan: food.isVegan,
        isHalal: food.isHalal,
        isSpicy: food.isSpicy,
        containsNuts: food.containsNuts,
        isGlutenFree: food.isGlutenFree,
      }));

    if (foodsToCreate.length > 0) {
      const createdFoods = await Food.insertMany(foodsToCreate);
      copiedFoods = createdFoods.length;
    }

    invalidateMenuCache(target._id);
    res.status(200).json({
      success: true,
      data: {
        targetBranchId: String(target._id),
        sourceBranchId: String(source._id),
        copiedCategories,
        copiedFoods,
      },
    });
  } catch (error) {
    console.error('Copy menu error:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
