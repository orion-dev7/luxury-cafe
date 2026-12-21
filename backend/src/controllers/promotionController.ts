import { Request, Response } from 'express';
import Promotion from '../models/Promotion';
import { logActivity } from '../utils/activityLogger';
import { isValidObjectId } from '../utils/validObjectId';

// @desc    Get all promotions for admin
// @route   GET /api/admin/promotions
// @access  Private
export const getAdminPromotions = async (req: Request, res: Response) => {
  try {
    const filter: any = {};
    if (req.branchId) {
      filter.branchId = req.branchId;
    }
    const promotions = await Promotion.find(filter).populate('foodId', 'name price').sort({ createdAt: -1 });
    res.status(200).json({ success: true, data: promotions });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get active promotions for public
// @route   GET /api/menu/promotions
// @access  Public
export const getPublicPromotions = async (req: Request, res: Response) => {
  try {
    const now = new Date();
    // Only return promotions that are active, and either don't have dates, or are within the date range.
    const filter: any = {
      isActive: true,
      $and: [
        { $or: [{ startDate: null }, { startDate: { $lte: now } }] },
        { $or: [{ endDate: null }, { endDate: { $gte: now } }] }
      ]
    };
    if (req.query.branchId && isValidObjectId(req.query.branchId)) filter.branchId = req.query.branchId;

    const promotions = await Promotion.find(filter).populate('foodId', 'name price imageUrl isAvailable');
    
    res.status(200).json({ success: true, data: promotions });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Create a promotion
// @route   POST /api/admin/promotions
// @access  Private
export const createPromotion = async (req: Request, res: Response) => {
  try {
    const { title } = req.body;
    
    if (!title) {
      return res.status(400).json({ success: false, message: 'Title is required' });
    }

    const branchId = req.branchId;
    if (!branchId) {
      return res.status(400).json({ success: false, message: 'Branch ID is required' });
    }

    const promotionData = { ...req.body, branchId };
    const promotion = await Promotion.create(promotionData);
    await logActivity(req, 'CREATE', 'PROMOTION', promotion._id.toString(), `Created promotion \"${title}\"`);
    res.status(201).json({ success: true, data: promotion });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get single promotion
// @route   GET /api/admin/promotions/:promoId
// @access  Private
export const getPromotionById = async (req: Request, res: Response) => {
  try {
    const promotion = await Promotion.findOne({ _id: req.params.promoId, branchId: req.branchId }).populate('foodId', 'name price');
    if (!promotion) {
      return res.status(404).json({ success: false, message: 'Promotion not found' });
    }
    res.status(200).json({ success: true, data: promotion });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Update promotion
// @route   PATCH /api/admin/promotions/:promoId
// @access  Private
export const updatePromotion = async (req: Request, res: Response) => {
  try {
    const promotion = await Promotion.findOneAndUpdate(
      { _id: req.params.promoId, branchId: req.branchId },
      req.body,
      { returnDocument: 'after', runValidators: true }
    );
    
    if (!promotion) {
      return res.status(404).json({ success: false, message: 'Promotion not found' });
    }
    
    await logActivity(req, 'UPDATE', 'PROMOTION', promotion._id.toString(), `Updated promotion \"${promotion.title}\"`);
    res.status(200).json({ success: true, data: promotion });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Delete promotion
// @route   DELETE /api/admin/promotions/:promoId
// @access  Private
export const deletePromotion = async (req: Request, res: Response) => {
  try {
    const promotion = await Promotion.findOne({ _id: req.params.promoId, branchId: req.branchId });
    if (!promotion) {
      return res.status(404).json({ success: false, message: 'Promotion not found' });
    }

    await promotion.deleteOne();
    await logActivity(req, 'DELETE', 'PROMOTION', promotion._id.toString(), `Deleted promotion \"${promotion.title}\"`);
    res.status(204).json({ success: true, data: null });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
