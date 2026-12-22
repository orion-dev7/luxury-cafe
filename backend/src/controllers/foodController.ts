import { Request, Response } from 'express';
import Food from '../models/Food';
import Category from '../models/Category';
import cloudinary from '../utils/cloudinary';
import { accessibleBranchIds } from '../middlewares/authMiddleware';
import { enrichFoodsForMenu, enrichFoodForMenu } from '../utils/menuEnrichment';
import { isValidObjectId } from '../utils/validObjectId';

const getCloudinaryPublicId = (url: string) => {
  const parts = url.split('/');
  const filename = parts[parts.length - 1];
  const publicId = filename.split('.')[0];
  return `digital-menu-system/${publicId}`;
};

// @desc    List foods for the admin UI
// @route   GET /api/admin/foods
// @access  Private
export const getAdminFoods = async (req: Request, res: Response) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.query.categoryId && isValidObjectId(req.query.categoryId)) {
      filter.categoryId = req.query.categoryId;
    }
    if (req.branchId) {
      filter.branchId = req.branchId;
    } else {
      filter.branchId = { $in: await accessibleBranchIds(req.user!) };
    }

    const foods = await Food.find(filter).sort({ createdAt: -1 });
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

    const food = await Food.create({ ...req.body, branchId: req.branchId });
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
      ...(req.branchId ? { branchId: req.branchId } : {}),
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
    if (req.body.categoryId) {
      const category = await Category.findOne({
        _id: req.body.categoryId,
        ...(req.branchId ? { branchId: req.branchId } : {}),
      });
      if (!category) {
        return res.status(400).json({ success: false, message: 'Invalid category for this branch' });
      }
    }

    const food = await Food.findOneAndUpdate(
      { _id: req.params.foodId, ...(req.branchId ? { branchId: req.branchId } : {}) },
      req.body,
      { returnDocument: 'after', runValidators: true }
    );
    if (!food) {
      return res.status(404).json({ success: false, message: 'Food not found' });
    }
    res.status(200).json({ success: true, data: food });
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
      ...(req.branchId ? { branchId: req.branchId } : {}),
    });
    if (!food) {
      return res.status(404).json({ success: false, message: 'Food not found' });
    }

    for (const url of food.imageUrls || []) {
      try {
        await cloudinary.uploader.destroy(getCloudinaryPublicId(url));
      } catch (err) {
        console.error('Error deleting image from Cloudinary', err);
      }
    }

    await food.deleteOne();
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
    const { isAvailable } = req.body;
    if (typeof isAvailable !== 'boolean') {
      return res.status(400).json({ success: false, message: 'isAvailable boolean is required' });
    }

    const food = await Food.findOneAndUpdate(
      { _id: req.params.foodId, ...(req.branchId ? { branchId: req.branchId } : {}) },
      { isAvailable },
      { returnDocument: 'after' }
    );
    if (!food) {
      return res.status(404).json({ success: false, message: 'Food not found' });
    }

    res.status(200).json({ success: true, data: { id: food._id, isAvailable: food.isAvailable } });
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
      ...(req.branchId ? { branchId: req.branchId } : {}),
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
    for (const url of urlsToDelete) {
      try {
        await cloudinary.uploader.destroy(getCloudinaryPublicId(url));
      } catch (err) {
        console.error('Error deleting old image', err);
      }
    }

    food.imageUrls = [...keptUrls, ...files.map((file) => file.path)];
    await food.save();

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
      ...(req.branchId ? { branchId: req.branchId } : {}),
    });
    if (!food || !food.imageUrls?.length) {
      return res.status(404).json({ success: false, message: 'Food or images not found' });
    }

    for (const url of food.imageUrls) {
      try {
        await cloudinary.uploader.destroy(getCloudinaryPublicId(url));
      } catch (err) {
        console.error('Error deleting image from Cloudinary', err);
      }
    }

    food.imageUrls = [];
    await food.save();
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
    if (req.query.availability === 'true') filter.isAvailable = true;
    if (req.query.categoryId && isValidObjectId(req.query.categoryId)) {
      filter.categoryId = req.query.categoryId;
    }
    if (req.query.branchId && isValidObjectId(req.query.branchId)) {
      filter.branchId = req.query.branchId;
    }
    if (req.query.search) {
      filter.$or = [
        { name: { $regex: String(req.query.search), $options: 'i' } },
        { nameAm: { $regex: String(req.query.search), $options: 'i' } },
        { description: { $regex: String(req.query.search), $options: 'i' } },
      ];
    }

    const foods = await Food.find(filter).sort({ isPopular: -1, createdAt: -1 }).lean();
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
