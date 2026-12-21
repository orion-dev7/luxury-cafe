import { Request, Response } from 'express';
import mongoose from 'mongoose';
import Order, { OrderStatus } from '../models/Order';
import User from '../models/User';
import CashShift, { CashShiftStatus } from '../models/CashShift';
import CashHandover from '../models/CashHandover';

// Compute the drawer ledger for a shift. Registration-recorded cash sales
// already include waiter settlements, so we split a "register" line from a
// separate "settlements in" line so the ledger adds up:
//   Expected = float + registerCash + settlements - refunds
const buildCashFlow = (shift: any, settlementsIn: number, tips: number) => {
  const cashRecorded = shift.cashSales || 0;
  const cashRegister = Math.max(0, cashRecorded - settlementsIn);
  return {
    startingFloat: shift.startingFloat || 0,
    cashRegister,
    settlementsIn,
    cashRecorded,
    cardSales: shift.cardSales || 0,
    transferSales: shift.transferSales || 0,
    cashRefunds: shift.cashRefunds || 0,
    tips,
    expectedCash: shift.expectedCash || 0,
    actualCash: shift.actualCash ?? null,
    overageShortage: shift.overageShortage ?? null,
    status: shift.status,
  };
};

// @desc    Get all waiters and their pending cash debts
// @route   GET /api/admin/staff/cash-debts
// @access  Private (Manager/Owner/Cashier)
export const getWaiterDebts = async (req: Request, res: Response) => {
  try {
    const { branchId, organizationId } = req;

    // Find all orders that are pending cash remittance
    const pendingOrders = await Order.find({
      branchId,
      organizationId,
      cashRemittanceStatus: 'PENDING',
    }).populate('tableId', 'tableNumber');

    // Group by waiterId
    const byWaiter: Record<string, { debt: number; orders: any[] }> = {};
    for (const order of pendingOrders) {
      if (order.waiterId) {
        const waiterIdStr = order.waiterId.toString();
        if (!byWaiter[waiterIdStr]) {
          byWaiter[waiterIdStr] = { debt: 0, orders: [] };
        }
        byWaiter[waiterIdStr].debt += order.total;
        byWaiter[waiterIdStr].orders.push({
          id: order._id,
          orderNumber: order.orderNumber || `#${String(order._id).slice(-5).toUpperCase()}`,
          total: order.total,
          createdAt: order.createdAt,
          tableNumber: (order.tableId as any)?.tableNumber || null,
        });
      }
    }

    // Fetch waiter details
    const waiters = await User.find({
      _id: { $in: Object.keys(byWaiter) },
      branchId,
    }).select('name email role');

    const data = waiters.map((waiter) => {
      const entry = byWaiter[waiter._id.toString()] || { debt: 0, orders: [] };
      return {
        waiter,
        debt: entry.debt,
        orderCount: entry.orders.length,
        orders: entry.orders.sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        ),
      };
    });

    res.status(200).json({ success: true, data });
  } catch (error) {
    console.error('Error fetching waiter debts:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Settle a waiter's cash debt
// @route   POST /api/admin/staff/settle-cash
// @access  Private (Manager/Owner/Cashier)
export const settleWaiterCash = async (req: Request, res: Response) => {
  try {
    const { waiterId } = req.body;
    const { branchId, organizationId } = req;

    if (!waiterId) {
      return res.status(400).json({ success: false, message: 'Waiter ID is required' });
    }

    // Get active shift for cashier
    let activeShift = await CashShift.findOne({
      branchId,
      openedBy: req.user?._id,
      status: CashShiftStatus.OPEN
    });

    // OWNER/MANAGER may settle into the most recent open shift for the branch
    // (they usually don't run a shift themselves).
    if (!activeShift && (req.user?.role === 'OWNER' || req.user?.role === 'MANAGER')) {
      activeShift = await CashShift.findOne({
        branchId,
        status: CashShiftStatus.OPEN,
      }).sort({ openedAt: -1 });
    }

    if (!activeShift) {
      return res.status(400).json({ success: false, message: 'You must open a register shift before settling cash' });
    }

    // Find all pending orders for this waiter
    const pendingOrders = await Order.find({
      branchId,
      organizationId,
      waiterId,
      cashRemittanceStatus: 'PENDING',
    });

    const totalCashSettled = pendingOrders.reduce((acc, order) => acc + order.total, 0);

    // Mark all pending orders for this waiter as remitted
    const result = await Order.updateMany(
      {
        branchId,
        organizationId,
        waiterId,
        cashRemittanceStatus: 'PENDING',
      },
      {
        $set: { cashRemittanceStatus: 'REMITTED' },
      }
    );

    // Update active shift
    activeShift.cashSales += totalCashSettled;
    activeShift.expectedCash += totalCashSettled;
    await activeShift.save();

    // Create a CashHandover record
    if (totalCashSettled > 0) {
      await CashHandover.create({
        organizationId,
        branchId,
        shiftId: activeShift._id,
        waiterId,
        cashierId: req.user?._id,
        amount: totalCashSettled,
      });
    }

    res.status(200).json({
      success: true,
      message: `Settled ${result.modifiedCount} orders`,
      modifiedCount: result.modifiedCount,
    });
  } catch (error) {
    console.error('Error settling waiter cash:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get handover logs for the active shift (optionally filtered)
// @route   GET /api/admin/settlement/handover-logs?shiftId=&startDate=&endDate=
// @access  Private (Manager/Owner/Cashier)
export const getHandoverLogs = async (req: Request, res: Response) => {
  try {
    const { shiftId, startDate, endDate } = req.query as Record<string, string>;

    const filter: Record<string, any> = { organizationId: req.organizationId };

    if (shiftId && mongoose.Types.ObjectId.isValid(shiftId)) {
      filter.shiftId = new mongoose.Types.ObjectId(shiftId);
    } else {
      const activeShift = await CashShift.findOne({
        branchId: req.branchId,
        status: CashShiftStatus.OPEN
      }).sort({ openedAt: -1 });

      if (activeShift) filter.shiftId = activeShift._id;
      else return res.status(200).json({ success: true, data: [] });
    }

    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) filter.createdAt.$gte = new Date(startDate);
      if (endDate) filter.createdAt.$lte = new Date(endDate);
    }

    const logs = await CashHandover.find(filter)
      .populate('waiterId', 'name')
      .populate('cashierId', 'name')
      .sort({ createdAt: -1 });

    res.status(200).json({ success: true, data: logs });
  } catch (error) {
    console.error('Error fetching handover logs:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Cash flow summary for the current open shift(s)
// @route   GET /api/admin/settlement/flow
// @access  Private (Owner/Manager/Cashier)
export const getSettlementFlow = async (req: Request, res: Response) => {
  try {
    const { organizationId } = req;
    const branchId = req.branchId;

    const shiftFilter: Record<string, any> = { organizationId, status: CashShiftStatus.OPEN };
    if (branchId) shiftFilter.branchId = branchId;

    const openShifts = await CashShift.find(shiftFilter)
      .populate('openedBy', 'name')
      .populate('branchId', 'name')
      .sort({ openedAt: -1 });

    if (openShifts.length === 0) {
      return res.status(200).json({
        success: true,
        data: { hasOpenShift: false, shiftCount: 0, shift: null, flow: null, branches: [] },
      });
    }

    const shiftIds = openShifts.map((s) => s._id);
    const [handovers, completedOrders] = await Promise.all([
      CashHandover.find({ shiftId: { $in: shiftIds } }).select('shiftId amount').lean(),
      Order.find({
        organizationId,
        ...(branchId ? { branchId } : {}),
        status: OrderStatus.COMPLETED,
        createdAt: { $gte: openShifts[openShifts.length - 1].openedAt },
      }).select('branchId tipAmount').lean(),
    ]);

    const settleByShift = new Map<string, number>();
    for (const h of handovers) {
      const k = String(h.shiftId);
      settleByShift.set(k, (settleByShift.get(k) || 0) + h.amount);
    }
    const tipsByBranch = new Map<string, number>();
    for (const o of completedOrders) {
      const k = String(o.branchId);
      tipsByBranch.set(k, (tipsByBranch.get(k) || 0) + (o.tipAmount || 0));
    }

    const branches = openShifts.map((s) => {
      const shiftKey = String(s._id);
      const branchKey = String((s.branchId as any)?._id || s.branchId);
      return {
        id: String((s.branchId as any)?._id || s.branchId),
        name: (s.branchId as any)?.name || 'Branch',
        shiftId: String(s._id),
        openedByName: (s.openedBy as any)?.name || 'Cashier',
        openedAt: s.openedAt,
        flow: buildCashFlow(s, settleByShift.get(shiftKey) || 0, tipsByBranch.get(branchKey) || 0),
      };
    });

    const picked = openShifts[0];

    res.status(200).json({
      success: true,
      data: {
        hasOpenShift: true,
        shiftCount: openShifts.length,
        grouped: branches.length > 1,
        shift: {
          id: String(picked._id),
          branchId: String((picked.branchId as any)?._id || picked.branchId),
          branchName: (picked.branchId as any)?.name || 'Branch',
          openedByName: (picked.openedBy as any)?.name || 'Cashier',
          openedAt: picked.openedAt,
        },
        flow: branches[0].flow,
        branches,
      },
    });
  } catch (error) {
    console.error('Error in getSettlementFlow:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Full Z-Report for a shift (current open shift by default)
// @route   GET /api/admin/settlement/z-report?shiftId=
// @access  Private (Owner/Manager/Cashier)
export const getZReport = async (req: Request, res: Response) => {
  try {
    const { shiftId } = req.query as Record<string, string>;

    let shift: any = null;
    if (shiftId && mongoose.Types.ObjectId.isValid(shiftId)) {
      shift = await CashShift.findOne({ _id: shiftId, organizationId: req.organizationId })
        .populate('openedBy', 'name')
        .populate('closedBy', 'name')
        .populate('branchId', 'name');
    } else {
      const filter: Record<string, any> = { organizationId: req.organizationId, status: CashShiftStatus.OPEN };
      if (req.branchId) filter.branchId = req.branchId;
      shift = await CashShift.findOne(filter)
        .populate('openedBy', 'name')
        .populate('closedBy', 'name')
        .populate('branchId', 'name')
        .sort({ openedAt: -1 });
    }

    if (!shift) {
      return res.status(200).json({ success: true, data: null });
    }

    const start = shift.openedAt;
    const end = shift.closedAt || new Date();

    const [handovers, completedOrders, cancelledOrders] = await Promise.all([
      CashHandover.find({ shiftId: shift._id }).select('amount').lean(),
      Order.find({
        organizationId: req.organizationId,
        branchId: shift.branchId,
        status: OrderStatus.COMPLETED,
        createdAt: { $gte: start, $lte: end },
      }).select('total tipAmount paymentMethod paymentBreakdown createdAt items').lean(),
      Order.countDocuments({
        organizationId: req.organizationId,
        branchId: shift.branchId,
        status: OrderStatus.CANCELLED,
        createdAt: { $gte: start, $lte: end },
      }),
    ]);

    const settlementsIn = handovers.reduce((s, h) => s + (h.amount || 0), 0);
    const tips = completedOrders.reduce((s, o) => s + (o.tipAmount || 0), 0);

    // Payment-method breakdown computed live from orders
    const methodMap = new Map<string, { count: number; amount: number }>();
    for (const o of completedOrders) {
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
    const salesByOrders = [...methodMap.entries()].map(([method, v]) => ({ method, ...v }));

    const cashRecorded = shift.cashSales || 0;
    const settleTotal = settlementsIn;
    const cashRegister = Math.max(0, cashRecorded - settleTotal);

    // Pseudo shift sequence number per branch (Shift #12)
    const seq = await CashShift.countDocuments({
      organizationId: req.organizationId,
      branchId: shift.branchId,
      createdAt: { $lte: shift.createdAt },
    });

    res.status(200).json({
      success: true,
      data: {
        shiftNumber: seq,
        shift: {
          id: String(shift._id),
          branchId: String((shift.branchId as any)?._id || shift.branchId),
          branchName: (shift.branchId as any)?.name || 'Branch',
          openedByName: (shift.openedBy as any)?.name || 'Cashier',
          closedByName: (shift.closedBy as any)?.name,
          openedAt: shift.openedAt,
          closedAt: shift.closedAt,
          status: shift.status,
          notes: shift.notes,
        },
        startingFloat: shift.startingFloat || 0,
        salesByMethod: {
          cash: cashRegister,
          card: shift.cardSales || 0,
          transfer: shift.transferSales || 0,
        },
        settlementsIn: settleTotal,
        cashRefunds: shift.cashRefunds || 0,
        tips,
        grossSales: cashRegister + (shift.cardSales || 0) + (shift.transferSales || 0) + settleTotal,
        salesByOrders,
        expectedCash: shift.expectedCash || 0,
        actualCash: shift.actualCash ?? null,
        overageShortage: shift.overageShortage ?? null,
        totalOrders: completedOrders.length,
        cancelledOrders,
        totalOrderItems: completedOrders.reduce((sum: number, o: any) => sum + (Array.isArray(o.items) ? o.items.length : 0), 0),
      },
    });
  } catch (error) {
    console.error('Error in getZReport:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
