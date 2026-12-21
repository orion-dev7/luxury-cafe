import { Request, Response } from 'express';
import mongoose from 'mongoose';
import Purchase from '../models/Purchase';
import InventoryItem from '../models/InventoryItem';
import { logActivity } from '../utils/activityLogger';

// @desc    Get all purchases
// @route   GET /api/admin/purchases
// @access  Private
export const getPurchases = async (req: Request, res: Response) => {
  try {
    const filter: any = { organizationId: req.organizationId };
    if (req.branchId) filter.branchId = req.branchId;

    const purchases = await Purchase.find(filter).populate('inventoryItemId', 'name unit');
    res.status(200).json({ success: true, data: purchases });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Create a purchase
// @route   POST /api/admin/purchases
// @access  Private
export const createPurchase = async (req: Request, res: Response) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const { inventoryItemId, quantity, cost, supplier, date } = req.body;
    
    if (!req.organizationId || !req.branchId) {
      await session.abortTransaction();
      return res.status(400).json({ success: false, message: 'Missing organization or branch scoping' });
    }

    const item = await InventoryItem.findOne({ _id: inventoryItemId, branchId: req.branchId }).session(session);
    if (!item) {
      await session.abortTransaction();
      return res.status(404).json({ success: false, message: 'Inventory item not found in this branch' });
    }

    const purchase = await Purchase.create([{
      organizationId: req.organizationId,
      branchId: req.branchId,
      inventoryItemId,
      quantity,
      cost,
      supplier,
      date: date || new Date(),
    }], { session });

    // Update inventory stock
    item.currentQuantity += quantity;
    await item.save({ session });

    await session.commitTransaction();

    await logActivity(
      req,
      'CREATE',
      'PURCHASE',
      purchase[0]._id.toString(),
      `Stocked ${quantity} ${item.unit} of ${item.name}${supplier ? ` from ${supplier}` : ''} for ${cost} ETB`,
      { inventoryItemId, quantity, cost, supplier },
    );

    res.status(201).json({ success: true, data: purchase[0] });
  } catch (error) {
    await session.abortTransaction();
    res.status(500).json({ success: false, message: 'Server Error' });
  } finally {
    session.endSession();
  }
};
