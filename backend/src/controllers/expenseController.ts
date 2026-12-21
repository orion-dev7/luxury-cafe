import { Request, Response } from 'express';
import Expense from '../models/Expense';
import { logActivity } from '../utils/activityLogger';

// @desc    Get all expenses
// @route   GET /api/admin/expenses
// @access  Private
export const getExpenses = async (req: Request, res: Response) => {
  try {
    const filter: any = { organizationId: req.organizationId };
    if (req.branchId) filter.branchId = req.branchId;

    const expenses = await Expense.find(filter)
      .sort({ date: -1 })
      .populate('recordedBy', 'name');
    res.status(200).json({ success: true, data: expenses });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Create an expense
// @route   POST /api/admin/expenses
// @access  Private
export const createExpense = async (req: Request, res: Response) => {
  try {
    const { category, amount, description, date } = req.body;
    
    if (!req.organizationId || !req.branchId) {
      return res.status(400).json({ success: false, message: 'Missing organization or branch scoping' });
    }

    const expense = await Expense.create({
      organizationId: req.organizationId,
      branchId: req.branchId,
      category,
      amount,
      description,
      date: date || new Date(),
      recordedBy: req.user?._id,
    });

    await logActivity(req, 'CREATE', 'EXPENSE', expense._id.toString(), `Recorded ${category} expense of ${amount}`, { category, amount, description });

    res.status(201).json({ success: true, data: expense });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Delete an expense
// @route   DELETE /api/admin/expenses/:id
// @access  Private
export const deleteExpense = async (req: Request, res: Response) => {
  try {
    const expense = await Expense.findOneAndDelete({
      _id: req.params.id,
      organizationId: req.organizationId,
      branchId: req.branchId,
    });

    if (!expense) {
      return res.status(404).json({ success: false, message: 'Expense not found' });
    }

    await logActivity(req, 'DELETE', 'EXPENSE', expense._id.toString(), `Deleted ${expense.category} expense of ${expense.amount}`, { category: expense.category, amount: expense.amount });

    res.status(200).json({ success: true, data: {} });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
//

// @desc    Get expense summary (MoM comparison + category breakdown)
// @route   GET /api/admin/expenses/summary
// @access  Private
export const getExpenseSummary = async (req: Request, res: Response) => {
  try {
    const { branchId } = req.query;

    const baseFilter: Record<string, unknown> = {
      organizationId: req.organizationId,
      branchId: branchId ? String(branchId) : req.branchId,
    };

    const now = new Date();
    const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const thisMonthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastMonthEnd = thisMonthStart;

    const [thisMonthResult, lastMonthResult, categoryResult] = await Promise.all([
      Expense.aggregate([
        { $match: { ...baseFilter, date: { $gte: thisMonthStart, $lt: thisMonthEnd } } },
        { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
      Expense.aggregate([
        { $match: { ...baseFilter, date: { $gte: lastMonthStart, $lt: lastMonthEnd } } },
        { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
      Expense.aggregate([
        { $match: { ...baseFilter, date: { $gte: thisMonthStart, $lt: thisMonthEnd } } },
        { $group: { _id: '$category', amount: { $sum: '$amount' } } },
        { $sort: { amount: -1 } },
      ]),
    ]);

    const thisMonth = thisMonthResult[0] ?? { total: 0, count: 0 };
    const lastMonth = lastMonthResult[0] ?? { total: 0, count: 0 };

    const changePercent =
      lastMonth.total > 0
        ? ((thisMonth.total - lastMonth.total) / lastMonth.total) * 100
        : null;

    res.status(200).json({
      success: true,
      data: {
        thisMonthTotal: thisMonth.total,
        thisMonthCount: thisMonth.count,
        lastMonthTotal: lastMonth.total,
        changePercent,
        byCategory: categoryResult.map((row) => ({
          category: row._id,
          amount: row.amount,
        })),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
