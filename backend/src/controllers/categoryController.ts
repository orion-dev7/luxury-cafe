import { Request, Response } from 'express';
import Category from '../models/Category';
import Food from '../models/Food';
import { isValidObjectId } from '../utils/validObjectId';

// @desc    Get all categories for admin
// @route   GET /api/admin/categories
// @access  Private
export const getAdminCategories = async (req: Request, res: Response) => {
  try {
    const filter: any = {};
    if (req.branchId) {
      filter.branchId = req.branchId;
    }

    const categories = await Category.find(filter).sort({ displayOrder: 1 });
    res.status(200).json({ success: true, data: categories });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get active categories for public
// @route   GET /api/menu/categories
// @access  Public
export const getPublicCategories = async (req: Request, res: Response) => {
  try {
    const filter: any = { isActive: true };
    if (req.query.branchId && isValidObjectId(req.query.branchId)) {
      filter.branchId = req.query.branchId;
    }
    const categories = await Category.find(filter).sort({ displayOrder: 1 });
    res.status(200).json({ success: true, data: categories });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Create a category
// @route   POST /api/admin/categories
// @access  Private
export const createCategory = async (req: Request, res: Response) => {
  try {
    const { name, displayOrder, isActive } = req.body;
    
    if (!name) {
      return res.status(400).json({ success: false, message: 'Category name is required' });
    }

    const branchId = req.branchId;
    
    if (!branchId) {
      return res.status(400).json({ success: false, message: 'Branch ID is required' });
    }

    const category = await Category.create({ branchId, name, displayOrder, isActive });
    res.status(201).json({ success: true, data: category });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get single category
// @route   GET /api/admin/categories/:categoryId
// @access  Private
export const getCategoryById = async (req: Request, res: Response) => {
  try {
    const category = await Category.findOne({ _id: req.params.categoryId, branchId: req.branchId });
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }
    res.status(200).json({ success: true, data: category });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Update category
// @route   PATCH /api/admin/categories/:categoryId
// @access  Private
export const updateCategory = async (req: Request, res: Response) => {
  try {
    const category = await Category.findOneAndUpdate(
      { _id: req.params.categoryId, branchId: req.branchId },
      req.body,
      { returnDocument: 'after', runValidators: true }
    );
    
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }
    
    res.status(200).json({ success: true, data: category });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Delete category
// @route   DELETE /api/admin/categories/:categoryId
// @access  Private
export const deleteCategory = async (req: Request, res: Response) => {
  try {
    const category = await Category.findOne({ _id: req.params.categoryId, branchId: req.branchId });
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }

    // Optional: Check if category has foods before deleting
    const foodsCount = await Food.countDocuments({ categoryId: category._id });
    if (foodsCount > 0) {
       return res.status(409).json({ success: false, message: 'Cannot delete category containing food items' });
    }

    await category.deleteOne();
    res.status(204).json({ success: true, data: null });
  } catch (error) {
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
      return res.status(400).json({ success: false, message: 'Invalid payload, expected array of orders' });
    }

    // We can run these concurrently
    await Promise.all(
      order.map(async (item: { id: string; displayOrder: number }) => {
        await Category.findByIdAndUpdate(item.id, { displayOrder: item.displayOrder });
      })
    );

    res.status(200).json({ success: true, data: null });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
