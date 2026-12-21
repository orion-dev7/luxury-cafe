import { Request, Response } from 'express';
import mongoose from 'mongoose';
import CashShift, { CashShiftStatus } from '../models/CashShift';
import CashHandover from '../models/CashHandover';
import Order, { OrderStatus } from '../models/Order';

// @desc    Get current active shift for cashier
// @route   GET /api/admin/cashier/shift
// @access  Private
export const getCurrentShift = async (req: Request, res: Response) => {
  try {
    const shift = await CashShift.findOne({
      branchId: req.branchId,
      openedBy: req.user?._id,
      status: CashShiftStatus.OPEN,
    });

    res.status(200).json({ success: true, data: shift });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Open a new shift
// @route   POST /api/admin/cashier/shift/open
// @access  Private
export const openShift = async (req: Request, res: Response) => {
  try {
    const { startingFloat, notes } = req.body;

    // Check if there's already an open shift
    const existingShift = await CashShift.findOne({
      branchId: req.branchId,
      openedBy: req.user?._id,
      status: CashShiftStatus.OPEN,
    });

    if (existingShift) {
      return res.status(400).json({ success: false, message: 'You already have an open shift' });
    }

    const shift = await CashShift.create({
      organizationId: req.organizationId,
      branchId: req.branchId,
      openedBy: req.user?._id,
      startingFloat: startingFloat || 0,
      expectedCash: startingFloat || 0,
      notes,
    });

    res.status(201).json({ success: true, data: shift });
  } catch (error) {
    console.error('openShift error:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Close active shift
// @route   POST /api/admin/cashier/shift/close
// @access  Private
export const closeShift = async (req: Request, res: Response) => {
  try {
    const { actualCash, notes } = req.body;

    const shift = await CashShift.findOne({
      branchId: req.branchId,
      openedBy: req.user?._id,
      status: CashShiftStatus.OPEN,
    });

    if (!shift) {
      return res.status(404).json({ success: false, message: 'No open shift found' });
    }

    shift.actualCash = actualCash;
    shift.overageShortage = actualCash - shift.expectedCash;
    shift.status = CashShiftStatus.CLOSED;
    shift.closedBy = req.user?._id as any;
    shift.closedAt = new Date();
    
    if (notes) {
      shift.notes = shift.notes ? `${shift.notes}\nClose Notes: ${notes}` : `Close Notes: ${notes}`;
    }

    await shift.save();

    res.status(200).json({ success: true, data: shift });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Ping cashier
// @route   POST /api/admin/cashier/ping
// @access  Private
export const pingCashier = async (req: Request, res: Response) => {
  try {
    const { message, type } = req.body;
    const { broadcastToAdmin } = await import('./sseController.js');
    
    broadcastToAdmin(String(req.branchId), 'waiter-ping', {
      waiterId: req.user?._id,
      waiterName: req.user?.name || 'Waiter',
      message: message || 'Pinged the cashier',
      type: type || 'GENERAL',
    });

    res.status(200).json({ success: true, message: 'Ping sent' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Shift history (closed + open shifts), paginated
// @route   GET /api/admin/cashier/shifts?branchId=&startDate=&endDate=&page=&limit=
// @access  Private
export const getShiftHistory = async (req: Request, res: Response) => {
  try {
    const { startDate, endDate, status } = req.query as Record<string, string>;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Number(req.query.limit) || 20);

    const filter: Record<string, any> = { organizationId: req.organizationId };
    if (req.branchId) filter.branchId = req.branchId;
    if (status && (status === CashShiftStatus.OPEN || status === CashShiftStatus.CLOSED)) {
      filter.status = status;
    }
    if (startDate || endDate) {
      filter.openedAt = {};
      if (startDate) filter.openedAt.$gte = new Date(startDate);
      if (endDate) filter.openedAt.$lte = new Date(endDate);
    }

    const [shifts, totalCount] = await Promise.all([
      CashShift.find(filter)
        .populate('openedBy', 'name')
        .populate('closedBy', 'name')
        .populate('branchId', 'name')
        .sort({ openedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      CashShift.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: shifts,
      totalCount,
      page,
      pageSize: limit,
    });
  } catch (error) {
    console.error('getShiftHistory error:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Detailed shift view: totals + handovers + orders
// @route   GET /api/admin/cashier/shifts/:id
// @access  Private
export const getShiftDetail = async (req: Request, res: Response) => {
  try {
    const { id } = req.params as Record<string, string>;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid shift ID' });
    }

    const shift = await CashShift.findOne({ _id: id, organizationId: req.organizationId })
      .populate('openedBy', 'name')
      .populate('closedBy', 'name')
      .populate('branchId', 'name');

    if (!shift) {
      return res.status(404).json({ success: false, message: 'Shift not found' });
    }

    const start = shift.openedAt;
    const end = shift.closedAt || new Date();

    const [handovers, orders, cancelledCount] = await Promise.all([
      CashHandover.find({ shiftId: shift._id })
        .populate('waiterId', 'name')
        .populate('cashierId', 'name')
        .sort({ createdAt: -1 })
        .lean(),
      Order.find({
        organizationId: req.organizationId,
        branchId: shift.branchId,
        status: OrderStatus.COMPLETED,
        createdAt: { $gte: start, $lte: end },
      })
        .select('orderNumber total tipAmount paymentMethod paymentBreakdown createdAt waiterId tableNumber')
        .populate('waiterId', 'name')
        .sort({ createdAt: -1 })
        .lean(),
      Order.countDocuments({
        organizationId: req.organizationId,
        branchId: shift.branchId,
        status: OrderStatus.CANCELLED,
        createdAt: { $gte: start, $lte: end },
      }),
    ]);

    // Payment summary per method
    const methodMap = new Map<string, { count: number; amount: number }>();
    for (const o of orders) {
      const methods = Array.isArray(o.paymentBreakdown) && o.paymentBreakdown.length > 0
        ? o.paymentBreakdown
        : [{ method: o.paymentMethod, amount: o.total }];
      for (const p of methods) {
        if (!p.method) continue;
        const entry = methodMap.get(p.method) || { count: 0, amount: 0 };
        entry.count += 1;
        entry.amount += p.amount || 0;
        methodMap.set(p.method, entry);
      }
    }

    const settlementsIn = handovers.reduce((s, h) => s + (h.amount || 0), 0);
    const severities = {
      totalTips: orders.reduce((s, o) => s + (o.tipAmount || 0), 0),
    };

    res.status(200).json({
      success: true,
      data: {
        shift,
        handovers,
        orders: orders.map((o) => ({
          id: o._id,
          orderNumber: o.orderNumber,
          total: o.total,
          tipAmount: o.tipAmount,
          paymentMethod: o.paymentMethod,
          createdAt: o.createdAt,
          tableNumber: o.tableNumber,
          waiterName: (o.waiterId as any)?.name || '—',
        })),
        payments: [...methodMap.entries()].map(([method, v]) => ({ method, ...v })),
        settlementsIn,
        cancelledCount,
        totalTips: severities.totalTips,
        totalRevenue: orders.reduce((s, o) => s + (o.total || 0), 0),
      },
    });
  } catch (error) {
    console.error('getShiftDetail error:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
