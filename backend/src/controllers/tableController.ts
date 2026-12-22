import { Request, Response } from 'express';
import Table from '../models/Table';
import { accessibleBranchIds } from '../middlewares/authMiddleware';

// @desc    List tables for the selected branch
// @route   GET /api/admin/tables
// @access  Private
export const getTables = async (req: Request, res: Response) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.branchId) {
      filter.branchId = req.branchId;
    } else {
      filter.branchId = { $in: await accessibleBranchIds(req.user!) };
    }

    const tables = await Table.find(filter).sort({ tableNumber: 1 });
    res.status(200).json({ success: true, data: tables });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get a table
// @route   GET /api/admin/tables/:id
// @access  Private
export const getTable = async (req: Request, res: Response) => {
  try {
    const table = await Table.findOne({
      _id: req.params.id,
      ...(req.branchId ? { branchId: req.branchId } : {}),
    });
    if (!table) {
      return res.status(404).json({ success: false, message: 'Table not found' });
    }
    res.status(200).json({ success: true, data: table });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Create a table
// @route   POST /api/admin/tables
// @access  Private
export const createTable = async (req: Request, res: Response) => {
  try {
    if (!req.branchId) {
      return res.status(400).json({ success: false, message: 'Select a branch first' });
    }

    if (await Table.exists({ branchId: req.branchId, tableNumber: req.body.tableNumber })) {
      return res.status(409).json({ success: false, message: 'Table number already exists' });
    }

    const table = await Table.create({
      branchId: req.branchId,
      tableNumber: req.body.tableNumber,
      capacity: req.body.capacity ?? 4,
      isActive: req.body.isActive ?? true,
    });

    res.status(201).json({ success: true, data: table });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Batch create tables
// @route   POST /api/admin/tables/batch
// @access  Private
export const createBatchTables = async (req: Request, res: Response) => {
  try {
    if (!req.branchId) {
      return res.status(400).json({ success: false, message: 'Select a branch first' });
    }

    const start = Number(req.body.startingNumber) || 1;
    const total = Math.min(Math.max(Number(req.body.count) || 1, 1), 100);
    const seats = Number(req.body.capacity) || 4;
    const requestedNumbers = Array.from({ length: total }, (_, i) => start + i);

    const existing = await Table.find({
      branchId: req.branchId,
      tableNumber: { $in: requestedNumbers },
    }).select('tableNumber');
    const existingNumbers = new Set(existing.map((t: any) => t.tableNumber));

    const toCreate = requestedNumbers
      .filter((n) => !existingNumbers.has(n))
      .map((tableNumber) => ({
        branchId: req.branchId,
        tableNumber,
        capacity: seats,
        isActive: true,
      }));

    if (toCreate.length === 0) {
      return res.status(409).json({
        success: false,
        message: 'All those table numbers already exist',
        data: { created: [], skipped: requestedNumbers },
      });
    }

    const created = await Table.insertMany(toCreate);

    res.status(201).json({
      success: true,
      data: {
        created,
        skipped: requestedNumbers.filter((n) => existingNumbers.has(n)),
      },
    });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Update a table
// @route   PUT /api/admin/tables/:id
// @access  Private
export const updateTable = async (req: Request, res: Response) => {
  try {
    const table = await Table.findOneAndUpdate(
      { _id: req.params.id, ...(req.branchId ? { branchId: req.branchId } : {}) },
      req.body,
      { returnDocument: 'after', runValidators: true }
    );
    if (!table) {
      return res.status(404).json({ success: false, message: 'Table not found' });
    }
    res.status(200).json({ success: true, data: table });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Delete a table
// @route   DELETE /api/admin/tables/:id
// @access  Private
export const deleteTable = async (req: Request, res: Response) => {
  try {
    const table = await Table.findOneAndDelete({
      _id: req.params.id,
      ...(req.branchId ? { branchId: req.branchId } : {}),
    });
    if (!table) {
      return res.status(404).json({ success: false, message: 'Table not found' });
    }
    res.status(200).json({ success: true, data: {} });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
