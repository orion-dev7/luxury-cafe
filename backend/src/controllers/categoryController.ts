import { Request, Response } from 'express';
import Category from '../models/Category';
import Food from '../models/Food';
import { accessibleBranchIds } from '../middlewares/authMiddleware';
import { isValidObjectId } from '../utils/validObjectId';
import { invalidateMenuCache } from '../services/menuCache';

const branchScope = async (req: Request): Promise<Record<string, unknown>> =>
  req.branchId
    ? { branchId: req.branchId }
    : { branchId: { $in: await accessibleBranchIds(req.user!) } };

// @desc    List categories for the admin UI
// @route   GET /api/admin/categories
// @access  Private
export const getAdminCategories = async (req: Request, res: Response) => {
  try {
    const filter = await branchScope(req);
    const categories = await Category.find(filter).sort({ displayOrder: 1, name: 1 });
    res.status(200).json({ success: true, data: categories });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    List active categories for the public menu
// @route   GET /api/menu/categories?branchId=
// @access  Public
export const getPublicCategories = async (req: Request, res: Response) => {
  try {
    const filter: Record<string, unknown> = { isActive: true };
    if (req.query.branchId && isValidObjectId(req.query.branchId)) {
      filter.branchId = req.query.branchId;
    }
    const categories = await Category.find(filter).sort({ displayOrder: 1, name: 1 });
    res.status(200).json({ success: true, data: categories });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Create a category
// @route   POST /api/admin/categories
// @access  Private
export const createCategory = async (req: Request, res: Response) => {
  try {
    if (!req.branchId) {
      return res.status(400).json({ success: false, message: 'Select a branch first' });
    }

    let displayOrder = req.body.displayOrder;
    if (displayOrder === undefined) {
      const last = await Category.findOne({ branchId: req.branchId })
        .sort({ displayOrder: -1 })
        .select('displayOrder')
        .lean();
      displayOrder = (last?.displayOrder ?? -1) + 1;
    }

    const category = await Category.create({
      branchId: req.branchId,
      name: req.body.name,
      nameAm: req.body.nameAm,
      nameOm: req.body.nameOm,
      displayOrder,
      isActive: req.body.isActive ?? true,
    });

    invalidateMenuCache(req.branchId);
    res.status(201).json({ success: true, data: category });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get a category
// @route   GET /api/admin/categories/:categoryId
// @access  Private
export const getCategoryById = async (req: Request, res: Response) => {
  try {
    const category = await Category.findOne({
      _id: req.params.categoryId,
      ...(await branchScope(req)),
    });
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }
    res.status(200).json({ success: true, data: category });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Update a category
// @route   PATCH /api/admin/categories/:categoryId
// @access  Private
export const updateCategory = async (req: Request, res: Response) => {
  try {
    const payload = { ...req.body };
    delete payload.branchId;
    delete payload._id;

    const category = await Category.findOneAndUpdate(
      { _id: req.params.categoryId, ...(await branchScope(req)) },
      payload,
      { returnDocument: 'after', runValidators: true }
    );
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }
    invalidateMenuCache(category.branchId);
    res.status(200).json({ success: true, data: category });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Delete a category (only when empty)
// @route   DELETE /api/admin/categories/:categoryId
// @access  Private
export const deleteCategory = async (req: Request, res: Response) => {
  try {
    const category = await Category.findOne({
      _id: req.params.categoryId,
      ...(await branchScope(req)),
    });
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }

    const foodsCount = await Food.countDocuments({ categoryId: category._id });
    if (foodsCount > 0) {
      return res.status(409).json({
        success: false,
        message: 'Move or delete the items in this category first',
      });
    }

    const branchId = category.branchId;
    await category.deleteOne();
    invalidateMenuCache(branchId);
    res.status(204).json({ success: true, data: null });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Reorder categories
// @route   PATCH /api/admin/categories/reorder
// @access  Private
export const reorderCategories = async (req: Request, res: Response) => {
  try {
    const { order } = req.body;
    if (!Array.isArray(order)) {
      return res.status(400).json({ success: false, message: 'Invalid payload' });
    }

    const scope = await branchScope(req);
    const ids = order.map((item: { id: string }) => item.id);
    const owned = await Category.countDocuments({ _id: { $in: ids }, ...scope });
    if (owned !== new Set(ids).size) {
      return res.status(400).json({
        success: false,
        message: 'One or more categories are not in this branch',
      });
    }

    await Promise.all(
      order.map((item: { id: string; displayOrder: number }) =>
        Category.findOneAndUpdate({ _id: item.id, ...scope }, { displayOrder: item.displayOrder })
      )
    );

    if (req.branchId) invalidateMenuCache(req.branchId);
    else invalidateMenuCache();
    res.status(200).json({ success: true, data: null });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
