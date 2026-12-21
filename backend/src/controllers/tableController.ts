import { Request, Response } from 'express';
import Table, { TableStatus } from '../models/Table';
import { broadcastToAdmin } from './sseController';

// @desc    Get all tables
// @route   GET /api/admin/tables
// @access  Private
export const getTables = async (req: Request, res: Response) => {
  try {
    const tables = await Table.find({
      organizationId: req.organizationId,
      branchId: req.branchId,
    }).sort({ tableNumber: 1 }).populate('assignedWaiterId', 'name');
    res.status(200).json({ success: true, data: tables });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get a single table
// @route   GET /api/admin/tables/:id
// @access  Private
export const getTable = async (req: Request, res: Response) => {
  try {
    const query: any = { _id: req.params.id, organizationId: req.organizationId };
    if (req.branchId) query.branchId = req.branchId;

    const table = await Table.findOne(query).populate('assignedWaiterId', 'name email');
    
    if (!table) {
      return res.status(404).json({ success: false, message: 'Table not found' });
    }

    res.status(200).json({ success: true, data: table });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Create a table
// @route   POST /api/admin/tables
// @access  Private (Owner/Manager)
export const createTable = async (req: Request, res: Response) => {
  try {
    const { tableNumber, capacity } = req.body;
    
    if (!req.organizationId || !req.branchId) {
      return res.status(400).json({ success: false, message: 'Missing organization or branch scoping' });
    }

    // Check if table number already exists in this branch
    const exists = await Table.findOne({ branchId: req.branchId, tableNumber });
    if (exists) {
      return res.status(400).json({ success: false, message: 'Table number already exists' });
    }

    const table = await Table.create({
      organizationId: req.organizationId,
      branchId: req.branchId,
      tableNumber,
      capacity: capacity || 4,
    });

    res.status(201).json({ success: true, data: table });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Batch create tables
// @route   POST /api/admin/tables/batch
// @access  Private (Owner/Manager)
export const createBatchTables = async (req: Request, res: Response) => {
  try {
    const { startingNumber, count, capacity } = req.body;

    const start = Number(startingNumber) || 1;
    const total = Math.min(Math.max(Number(count) || 1, 1), 100);
    const seats = Number(capacity) || 4;

    if (!req.organizationId || !req.branchId) {
      return res.status(400).json({ success: false, message: 'Missing organization or branch scoping' });
    }

    if (start < 1 || !Number.isInteger(start)) {
      return res.status(400).json({ success: false, message: 'Invalid starting table number' });
    }

    // Find which of the requested numbers already exist
    const requestedNumbers = Array.from({ length: total }, (_, i) => start + i);
    const existing = await Table.find({
      branchId: req.branchId,
      tableNumber: { $in: requestedNumbers },
    }).select('tableNumber');

    const existingNumbers = new Set(existing.map((t: any) => t.tableNumber));

    const toCreate = requestedNumbers
      .filter((n) => !existingNumbers.has(n))
      .map((tableNumber) => ({
        organizationId: req.organizationId,
        branchId: req.branchId,
        tableNumber,
        capacity: seats,
      }));

    if (toCreate.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'All those table numbers already exist.',
        data: { created: [], skipped: requestedNumbers },
      });
    }

    const created = await Table.insertMany(toCreate);

    broadcastToAdmin(String(req.branchId), 'table-updated', {
      batch: true,
      count: created.length,
    });

    res.status(201).json({
      success: true,
      data: { created, skipped: requestedNumbers.filter((n) => existingNumbers.has(n)) },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Update a table
// @route   PUT /api/admin/tables/:id
// @access  Private (Owner/Manager)
export const updateTable = async (req: Request, res: Response) => {
  try {
    const query: any = { _id: req.params.id, organizationId: req.organizationId };
    if (req.branchId) query.branchId = req.branchId;

    const table = await Table.findOneAndUpdate(
      query,
      req.body,
      { returnDocument: 'after', runValidators: true }
    );

    if (!table) {
      return res.status(404).json({ success: false, message: 'Table not found' });
    }

    res.status(200).json({ success: true, data: table });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Delete a table
// @route   DELETE /api/admin/tables/:id
// @access  Private (Owner/Manager)
export const deleteTable = async (req: Request, res: Response) => {
  try {
    const query: any = { _id: req.params.id, organizationId: req.organizationId };
    if (req.branchId) query.branchId = req.branchId;

    const table = await Table.findOneAndDelete(query);

    if (!table) {
      return res.status(404).json({ success: false, message: 'Table not found' });
    }

    res.status(200).json({ success: true, data: {} });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Update table status
// @route   PATCH /api/admin/tables/:id/status
// @access  Private
export const updateTableStatus = async (req: Request, res: Response) => {
  try {
    const { status, reservedForName } = req.body;

    if (!Object.values(TableStatus).includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status' });
    }

    const query: any = { _id: req.params.id, organizationId: req.organizationId };
    if (req.branchId) query.branchId = req.branchId;

    const update: any = { status };

    // Manage reservation metadata when moving into/out of RESERVED
    if (status === TableStatus.RESERVED) {
      update.reservedForName = (reservedForName || '').trim() || undefined;
      update.reservedAt = new Date();
    } else {
      update.$unset = { reservedForName: 1, reservedAt: 1 };
    }

    const table = await Table.findOneAndUpdate(query, update, {
      returnDocument: 'after',
      runValidators: true,
    });

    if (!table) {
      return res.status(404).json({ success: false, message: 'Table not found' });
    }

    broadcastToAdmin(String(table.branchId), 'table-updated', {
      tableId: table._id,
      status: table.status,
      reservedForName: table.reservedForName,
      reservedAt: table.reservedAt,
    });

    res.status(200).json({ success: true, data: table });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Assign waiter to table
// @route   PATCH /api/admin/tables/:id/assign-waiter
// @access  Private
export const assignWaiter = async (req: Request, res: Response) => {
  try {
    const { waiterId } = req.body; // If null/empty, it unassigns
    
    const query: any = { _id: req.params.id, organizationId: req.organizationId };
    if (req.branchId) query.branchId = req.branchId;

    const table = await Table.findOneAndUpdate(
      query,
      { assignedWaiterId: waiterId || null },
      { returnDocument: 'after', runValidators: true }
    ).populate('assignedWaiterId', 'name');

    if (!table) {
      return res.status(404).json({ success: false, message: 'Table not found' });
    }

    broadcastToAdmin(String(table.branchId), 'table-updated', {
      tableId: table._id,
      assignedWaiterId: table.assignedWaiterId,
    });

    res.status(200).json({ success: true, data: table });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
