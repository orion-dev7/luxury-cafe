import { Request, Response } from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import Food from '../models/Food';
import Category from '../models/Category';
import cloudinary from '../utils/cloudinary';
import { accessibleBranchIds } from '../middlewares/authMiddleware';
import { enrichFoodsForMenu, enrichFoodForMenu } from '../utils/menuEnrichment';
import { isValidObjectId } from '../utils/validObjectId';
import { escapeRegex } from '../utils/regex';
import { invalidateMenuCache } from '../services/menuCache';

const getCloudinaryPublicId = (url: string) => {
  const parts = url.split('/');
  const filename = parts[parts.length - 1];
  const publicId = filename.split('.')[0];
  return `digital-menu-system/${publicId}`;
};

const branchScope = async (req: Request): Promise<Record<string, unknown>> =>
  req.branchId
    ? { branchId: req.branchId }
    : { branchId: { $in: await accessibleBranchIds(req.user!) } };

const newOptionId = () => new mongoose.Types.ObjectId().toString();

/** Fill missing option/group ids and keep min/max coherent before saving. */
const normalizeOptionGroups = (groups: any): any[] | undefined => {
  if (!Array.isArray(groups)) return groups;
  return groups.map((group: any) => {
    const minSelections = group.required
      ? Math.max(1, Number(group.minSelections) || 1)
      : Math.max(0, Number(group.minSelections) || 0);
    const maxSelections = Math.max(minSelections, Number(group.maxSelections) || 1);
    return {
      ...group,
      id: typeof group.id === 'string' && group.id.trim() ? group.id.trim() : newOptionId(),
      minSelections,
      maxSelections,
      options: (Array.isArray(group.options) ? group.options : []).map((option: any) => ({
        ...option,
        id:
          typeof option.id === 'string' && option.id.trim()
            ? option.id.trim()
            : newOptionId(),
      })),
    };
  });
};

/** Paired dishes must belong to the same branch. Returns an error message when invalid. */
const validateRelatedFoodIds = async (
  branchId: unknown,
  relatedFoodIds: unknown
): Promise<string | null> => {
  if (!Array.isArray(relatedFoodIds) || relatedFoodIds.length === 0) return null;
  const unique = [...new Set(relatedFoodIds.map(String))];
  if (unique.some((id) => !isValidObjectId(id))) {
    return 'One or more paired dishes are invalid';
  }
  const count = await Food.countDocuments({
    _id: { $in: unique },
    branchId,
  } as any);
  if (count !== unique.length) {
    return 'One or more paired dishes are not on this branch’s menu';
  }
  return null;
};

/** Destroy a Cloudinary asset only when no other food still references the URL. */
async function destroyImageIfUnused(url: string, exceptFoodId?: unknown) {
  try {
    const other = await Food.exists({
      imageUrls: url,
      ...(exceptFoodId ? { _id: { $ne: exceptFoodId } } : {}),
    } as Record<string, unknown>);
    if (!other) {
      await cloudinary.uploader.destroy(getCloudinaryPublicId(url));
    }
  } catch (err) {
    console.error('Error deleting image from Cloudinary', err);
  }
}

// @desc    List foods for the admin UI
// @route   GET /api/admin/foods
// @access  Private
export const getAdminFoods = async (req: Request, res: Response) => {
  try {
    const filter: Record<string, unknown> = { ...(await branchScope(req)) };
    if (req.query.categoryId && isValidObjectId(req.query.categoryId)) {
      filter.categoryId = req.query.categoryId;
    }

    const foods = await Food.find(filter).sort({ sortOrder: 1, name: 1, createdAt: 1 });
    res.status(200).json({ success: true, data: foods });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Create a food item
// @route   POST /api/admin/foods
// @access  Private
export const createFood = async (req: Request, res: Response) => {
  try {
    if (!req.branchId) {
      return res.status(400).json({ success: false, message: 'Select a branch first' });
    }

    const category = await Category.findOne({
      _id: req.body.categoryId,
      branchId: req.branchId,
    });
    if (!category) {
      return res.status(400).json({ success: false, message: 'Invalid category for this branch' });
    }

    const relatedError = await validateRelatedFoodIds(
      req.branchId,
      req.body.relatedFoodIds
    );
    if (relatedError) {
      return res.status(400).json({ success: false, message: relatedError });
    }

    let sortOrder = req.body.sortOrder;
    if (sortOrder === undefined) {
      const last = await Food.findOne({ branchId: req.branchId, categoryId: category._id })
        .sort({ sortOrder: -1 })
        .select('sortOrder')
        .lean();
      sortOrder = (last?.sortOrder ?? -1) + 1;
    }

    const food = await Food.create({
      ...req.body,
      optionGroups: normalizeOptionGroups(req.body.optionGroups) ?? [],
      branchId: req.branchId,
      categoryId: category._id,
      sortOrder,
    });
    invalidateMenuCache(req.branchId);
    res.status(201).json({ success: true, data: food });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get a food item
// @route   GET /api/admin/foods/:foodId
// @access  Private
export const getFoodById = async (req: Request, res: Response) => {
  try {
    const food = await Food.findOne({
      _id: req.params.foodId,
      ...(await branchScope(req)),
    });
    if (!food) {
      return res.status(404).json({ success: false, message: 'Food not found' });
    }
    res.status(200).json({ success: true, data: food });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Update a food item
// @route   PATCH /api/admin/foods/:foodId
// @access  Private
export const updateFood = async (req: Request, res: Response) => {
  try {
    const existing = await Food.findOne({
      _id: req.params.foodId,
      ...(await branchScope(req)),
    });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Food not found' });
    }

    if (req.body.categoryId) {
      const category = await Category.findOne({
        _id: req.body.categoryId,
        branchId: existing.branchId,
      });
      if (!category) {
        return res.status(400).json({ success: false, message: 'Invalid category for this branch' });
      }
    }

    if (req.body.relatedFoodIds !== undefined) {
      const relatedError = await validateRelatedFoodIds(
        existing.branchId,
        req.body.relatedFoodIds
      );
      if (relatedError) {
        return res.status(400).json({ success: false, message: relatedError });
      }
    }

    const payload = { ...req.body };
    delete payload.branchId;
    delete payload._id;
    if (payload.optionGroups !== undefined) {
      payload.optionGroups = normalizeOptionGroups(payload.optionGroups);
    }

    const food = await Food.findOneAndUpdate(
      { _id: existing._id },
      payload,
      { returnDocument: 'after', runValidators: true }
    );
    invalidateMenuCache(existing.branchId);
    res.status(200).json({ success: true, data: food });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Duplicate a food item as an inactive copy
// @route   POST /api/admin/foods/:foodId/duplicate
// @access  Private
export const duplicateFood = async (req: Request, res: Response) => {
  try {
    const source = await Food.findOne({
      _id: req.params.foodId,
      ...(await branchScope(req)),
    }).lean();
    if (!source) {
      return res.status(404).json({ success: false, message: 'Food not found' });
    }

    const last = await Food.findOne({
      branchId: source.branchId,
      categoryId: source.categoryId,
    })
      .sort({ sortOrder: -1 })
      .select('sortOrder')
      .lean();

    const { _id: _sourceId, __v: _version, createdAt: _createdAt, updatedAt: _updatedAt, ...rest } =
      source as any;
    const copiedGroups = normalizeOptionGroups(rest.optionGroups) ?? [];
    const suffix = ' (copy)';
    const baseName = source.name.slice(0, 200 - suffix.length);

    const copy = await Food.create({
      ...rest,
      name: `${baseName}${suffix}`,
      optionGroups: copiedGroups,
      isAvailable: false,
      isSoldOut: false,
      isNewItem: false,
      isPopular: false,
      isChefRecommended: false,
      sortOrder: (last?.sortOrder ?? -1) + 1,
    });

    invalidateMenuCache(source.branchId);
    res.status(201).json({ success: true, data: copy });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Delete a food item
// @route   DELETE /api/admin/foods/:foodId
// @access  Private
export const deleteFood = async (req: Request, res: Response) => {
  try {
    const food = await Food.findOne({
      _id: req.params.foodId,
      ...(await branchScope(req)),
    });
    if (!food) {
      return res.status(404).json({ success: false, message: 'Food not found' });
    }

    const branchId = food.branchId;
    const imageUrls = [...(food.imageUrls || [])];
    await food.deleteOne();
    for (const url of imageUrls) {
      await destroyImageIfUnused(url, food._id);
    }

    invalidateMenuCache(branchId);
    res.status(204).json({ success: true, data: null });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Toggle availability / sold-out
// @route   PATCH /api/admin/foods/:foodId/availability
// @access  Private
export const changeFoodAvailability = async (req: Request, res: Response) => {
  try {
    const { isAvailable, isSoldOut } = req.body;
    if (typeof isAvailable !== 'boolean' && typeof isSoldOut !== 'boolean') {
      return res.status(400).json({ success: false, message: 'isAvailable or isSoldOut boolean is required' });
    }

    const update: Record<string, boolean> = {};
    if (typeof isAvailable === 'boolean') update.isAvailable = isAvailable;
    if (typeof isSoldOut === 'boolean') update.isSoldOut = isSoldOut;

    const food = await Food.findOneAndUpdate(
      { _id: req.params.foodId, ...(await branchScope(req)) },
      update,
      { returnDocument: 'after' }
    );
    if (!food) {
      return res.status(404).json({ success: false, message: 'Food not found' });
    }

    invalidateMenuCache(food.branchId);
    res.status(200).json({
      success: true,
      data: {
        id: food._id,
        isAvailable: food.isAvailable,
        isSoldOut: Boolean((food as any).isSoldOut),
      },
    });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Reorder foods within their branch/category
// @route   PATCH /api/admin/foods/reorder
// @access  Private
export const reorderFoods = async (req: Request, res: Response) => {
  try {
    const { order } = req.body;
    if (!Array.isArray(order)) {
      return res.status(400).json({ success: false, message: 'Invalid payload' });
    }

    const scope = await branchScope(req);
    const ids = order.map((item: { id: string }) => item.id);
    const foods = await Food.find({ _id: { $in: ids }, ...scope }).select('branchId');
    if (foods.length !== new Set(ids).size) {
      return res.status(400).json({
        success: false,
        message: 'One or more items are not in this branch',
      });
    }

    await Promise.all(
      order.map((item: { id: string; sortOrder: number }) =>
        Food.findOneAndUpdate({ _id: item.id, ...scope }, { sortOrder: item.sortOrder })
      )
    );

    if (req.branchId) invalidateMenuCache(req.branchId);
    else invalidateMenuCache();
    res.status(200).json({ success: true, data: null });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Upload/replace food images
// @route   POST /api/admin/foods/:foodId/image
// @access  Private
export const uploadFoodImage = async (req: Request, res: Response) => {
  try {
    const food = await Food.findOne({
      _id: req.params.foodId,
      ...(await branchScope(req)),
    });
    if (!food) {
      return res.status(404).json({ success: false, message: 'Food not found' });
    }

    const files = (req.files as Express.Multer.File[]) || [];

    let keptUrls: string[] = [];
    if (req.body.existingImageUrls) {
      keptUrls = Array.isArray(req.body.existingImageUrls)
        ? req.body.existingImageUrls
        : [req.body.existingImageUrls];
    }

    const urlsToDelete = (food.imageUrls || []).filter((url) => !keptUrls.includes(url));

    food.imageUrls = [...keptUrls, ...files.map((file) => file.path)];
    await food.save();

    for (const url of urlsToDelete) {
      await destroyImageIfUnused(url, food._id);
    }

    invalidateMenuCache(food.branchId);
    res.status(200).json({ success: true, data: { id: food._id, imageUrls: food.imageUrls } });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Delete all food images
// @route   DELETE /api/admin/foods/:foodId/image
// @access  Private
export const deleteFoodImage = async (req: Request, res: Response) => {
  try {
    const food = await Food.findOne({
      _id: req.params.foodId,
      ...(await branchScope(req)),
    });
    if (!food || !food.imageUrls?.length) {
      return res.status(404).json({ success: false, message: 'Food or images not found' });
    }

    const urls = [...food.imageUrls];
    food.imageUrls = [];
    await food.save();

    for (const url of urls) {
      await destroyImageIfUnused(url, food._id);
    }

    invalidateMenuCache(food.branchId);
    res.status(204).json({ success: true, data: null });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// --- PUBLIC ROUTES ---

// @desc    Public food list
// @route   GET /api/menu/foods
// @access  Public
export const getPublicFoods = async (req: Request, res: Response) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.query.availability === 'true') {
      filter.isAvailable = true;
      filter.isSoldOut = { $ne: true };
    }
    if (req.query.categoryId && isValidObjectId(req.query.categoryId)) {
      filter.categoryId = req.query.categoryId;
    }
    if (req.query.branchId && isValidObjectId(req.query.branchId)) {
      filter.branchId = req.query.branchId;
    }
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const search = escapeRegex(req.query.search.trim().slice(0, 100));
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { nameAm: { $regex: search, $options: 'i' } },
        { nameOm: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { descriptionAm: { $regex: search, $options: 'i' } },
        { descriptionOm: { $regex: search, $options: 'i' } },
      ];
    }

    const foods = await Food.find(filter).sort({ sortOrder: 1, name: 1 }).lean();
    res.status(200).json({ success: true, data: enrichFoodsForMenu(foods) });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Public food detail
// @route   GET /api/menu/foods/:foodId
// @access  Public
export const getPublicFoodDetail = async (req: Request, res: Response) => {
  try {
    const filter: Record<string, unknown> = { _id: req.params.foodId };
    if (req.query.branchId && isValidObjectId(req.query.branchId)) {
      filter.branchId = req.query.branchId;
    }

    const food = await Food.findOne(filter).lean();
    if (!food) {
      return res.status(404).json({ success: false, message: 'Food not found' });
    }

    res.status(200).json({ success: true, data: enrichFoodForMenu(food) });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
