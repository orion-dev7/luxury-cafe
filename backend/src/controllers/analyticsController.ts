import { Request, Response } from 'express';
import mongoose from 'mongoose';
import AnalyticsEvent from '../models/AnalyticsEvent';
import Food from '../models/Food';
import Order, { OrderStatus } from '../models/Order';
import OrderItem from '../models/OrderItem';
import CashShift, { CashShiftStatus } from '../models/CashShift';

// @desc    Track an analytics event (Public)
// @route   POST /api/analytics/event
// @access  Public
export const trackEvent = async (req: Request, res: Response) => {
  try {
    const { eventType, foodId, branchId } = req.body;
    
    if (!branchId) {
      return res.status(400).json({ success: false, message: 'branchId is required' });
    }

    if (!mongoose.Types.ObjectId.isValid(branchId as string)) {
      return res.status(400).json({ success: false, message: 'Invalid branchId format' });
    }

    if (!eventType || !['QR_SCAN', 'FOOD_VIEW'].includes(eventType)) {
      return res.status(400).json({ success: false, message: 'Invalid or missing eventType' });
    }

    if (eventType === 'FOOD_VIEW' && !foodId) {
       return res.status(400).json({ success: false, message: 'foodId is required for FOOD_VIEW events' });
    }

    await AnalyticsEvent.create({ eventType, branchId, foodId });

    res.status(201).json({ success: true, data: null });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get analytics dashboard data
// @route   GET /api/admin/analytics
// @access  Private
export const getAnalytics = async (req: Request, res: Response) => {
  try {
    const organizationId = req.user!.organizationId;
    let branchFilter: any = {};

    if (req.branchId) {
      branchFilter.branchId = req.branchId;
    } else {
      // If no specific branch is requested (Owner global view), get all branches for org
      const branches = await mongoose.model('Branch').find({ organizationId }).select('_id');
      const branchIds = branches.map(b => b._id);
      branchFilter.branchId = { $in: branchIds };
    }

    // Basic metrics MVP
    
    // 1. Total QR Scans
    const totalScans = await AnalyticsEvent.countDocuments({ eventType: 'QR_SCAN', ...branchFilter });

    // 2. Total Food Views
    const totalFoodViews = await AnalyticsEvent.countDocuments({ eventType: 'FOOD_VIEW', ...branchFilter });

    // 3. Most Viewed Foods (Aggregation)
    const mostViewedAggregation = await AnalyticsEvent.aggregate([
      { $match: { eventType: 'FOOD_VIEW', ...branchFilter } },
      { $group: { _id: '$foodId', views: { $sum: 1 } } },
      { $sort: { views: -1 } },
      { $limit: 10 }
    ]);

    // Populate food details for the aggregation
    const mostViewedFoods = await Food.populate(mostViewedAggregation, { path: '_id', select: 'name price' });
    
    const formattedMostViewed = mostViewedFoods
      .filter((item: any) => item._id && item._id.name) // Filter out deleted foods
      .map((item: any) => ({
        foodId: item._id._id,
        name: item._id.name,
        views: item.views
      }));

    // 4. Busy Hours (Aggregation)
    const busyHoursAggregation = await AnalyticsEvent.aggregate([
      { $match: branchFilter },
      {
        $group: {
          _id: { $hour: "$createdAt" },
          count: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    // Format to ensure all 24 hours are present
    const formattedBusyHours = Array.from({ length: 24 }, (_, i) => {
      const found = busyHoursAggregation.find(h => h._id === i);
      return {
        hour: i,
        count: found ? found.count : 0
      };
    });

    res.status(200).json({
      success: true,
      data: {
        totalScans,
        totalFoodViews,
        mostViewedFoods: formattedMostViewed,
        busyHours: formattedBusyHours
      }
    });

  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get Waiter Performance
// @route   GET /api/admin/analytics/waiter-performance
// @access  Private
export const getWaiterPerformance = async (req: Request, res: Response) => {
  try {
    const { branchId, waiterId, range = 'TODAY' } = req.query;

    if (!waiterId) {
      return res.status(400).json({ success: false, message: 'waiterId is required' });
    }

    if (!mongoose.Types.ObjectId.isValid(waiterId as string)) {
      return res.status(400).json({ success: false, message: 'Invalid waiterId format' });
    }

    if (branchId && !mongoose.Types.ObjectId.isValid(branchId as string)) {
      return res.status(400).json({ success: false, message: 'Invalid branchId format' });
    }

    let dateFilter: any = {};
    const now = new Date();
    let startDate = new Date();

    if (range === 'TODAY') {
      startDate.setHours(0, 0, 0, 0);
    } else if (range === 'WEEK') {
      const day = now.getDay() || 7; 
      startDate.setHours(0, 0, 0, 0);
      startDate.setDate(now.getDate() - day + 1);
    } else if (range === 'MONTH') {
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
    }

    dateFilter = { createdAt: { $gte: startDate } };

    const orderFilter: any = {
      waiterId: new mongoose.Types.ObjectId(waiterId as string),
      organizationId: req.organizationId,
      status: OrderStatus.COMPLETED,
      ...dateFilter
    };

    if (branchId) {
      orderFilter.branchId = new mongoose.Types.ObjectId(branchId as string);
    }

    const orders = await Order.find(orderFilter);

    let tablesServed = orders.length;
    let guestsServed = 0;
    let totalSales = 0;
    let tipTotal = 0;
    let tipCount = 0;
    let totalTimeTaken = 0;

    orders.forEach(order => {
      guestsServed += order.guestsCount || 1;
      totalSales += order.total || 0;
      if (order.tipAmount > 0) {
        tipTotal += order.tipAmount;
        tipCount += 1;
      }
      
      const endTime = order.updatedAt.getTime();
      const startTime = order.createdAt.getTime();
      totalTimeTaken += (endTime - startTime);
    });

    const avgTimePerTableMinutes = tablesServed > 0 
      ? Math.round((totalTimeTaken / tablesServed) / 60000) 
      : 0;

    let hoursWorked = 0;
    const shifts = await mongoose.model('CashShift').find({
      openedBy: new mongoose.Types.ObjectId(waiterId as string),
      organizationId: req.organizationId,
      branchId: branchId ? new mongoose.Types.ObjectId(branchId as string) : { $exists: true },
      ...dateFilter
    });

    shifts.forEach(shift => {
      const durationMs = shift.closedAt
        ? shift.closedAt.getTime() - shift.openedAt.getTime()
        : Date.now() - shift.openedAt.getTime();
      hoursWorked += durationMs / 3600000;
    });


    const orderIds = orders.map(o => o._id);
    const topItemsAggregation = await OrderItem.aggregate([
      { $match: { orderId: { $in: orderIds } } },
      { $group: { _id: '$foodId', count: { $sum: '$quantity' } } },
      { $sort: { count: -1 } },
      { $limit: 4 }
    ]);
    const topItemsFoods = await Food.populate(topItemsAggregation, { path: '_id', select: 'name' });
    const topItems = topItemsFoods.map((item: any) => ({
      name: item._id ? item._id.name : 'Unknown',
      count: item.count
    }));

    const chartAggregation = await Order.aggregate([
      { $match: orderFilter },
      {
        $group: {
          _id: { $dayOfWeek: "$createdAt" }, 
          total: { $sum: "$total" }
        }
      }
    ]);

    const chartData: { label: string; value: number }[] = [];
    if (range === 'TODAY' || range === 'WEEK') {
      const displayDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
      const dayMap: Record<number, string> = { 1: "Sun", 2: "Mon", 3: "Tue", 4: "Wed", 5: "Thu", 6: "Fri", 7: "Sat" };
      
      displayDays.forEach(d => {
        const dayNumber = Object.keys(dayMap).find(k => dayMap[Number(k)] === d);
        const aggItem = chartAggregation.find(a => a._id === Number(dayNumber));
        chartData.push({
          label: d,
          value: aggItem ? aggItem.total : 0
        });
      });
    } else if (range === 'MONTH') {
      const weeks = ["Week 1", "Week 2", "Week 3", "Week 4"];
      weeks.forEach((w) => chartData.push({ label: w, value: 0 })); 
    }

    res.status(200).json({
      success: true,
      data: {
        waiterId,
        range,
        tablesServed,
        guestsServed,
        avgTimePerTableMinutes,
        hoursWorked,
        totalSales,
        tipCount,
        tipTotal,
        topItems,
        chartData
      }
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get Waiter Orders (History)
// @route   GET /api/admin/analytics/waiter-orders
// @access  Private
export const getWaiterOrders = async (req: Request, res: Response) => {
  try {
    const { branchId, waiterId, range = 'TODAY' } = req.query;

    if (!waiterId) {
      return res.status(400).json({ success: false, message: 'waiterId is required' });
    }
    
    if (!mongoose.Types.ObjectId.isValid(waiterId as string)) {
      return res.status(400).json({ success: false, message: 'Invalid waiterId format' });
    }
    
    if (branchId && !mongoose.Types.ObjectId.isValid(branchId as string)) {
      return res.status(400).json({ success: false, message: 'Invalid branchId format' });
    }

    let dateFilter: any = {};
    const now = new Date();
    let startDate = new Date();
    let endDate = new Date();

    if (range === 'TODAY') {
      startDate.setHours(0, 0, 0, 0);
    } else if (range === 'YESTERDAY') {
      startDate.setHours(0, 0, 0, 0);
      startDate.setDate(now.getDate() - 1);
      endDate = new Date(startDate);
      endDate.setDate(startDate.getDate() + 1);
      dateFilter = { createdAt: { $gte: startDate, $lt: endDate } };
    } else if (range === 'WEEK') {
      const day = now.getDay() || 7;
      startDate.setHours(0, 0, 0, 0);
      startDate.setDate(now.getDate() - day + 1);
    } else if (range === 'MONTH') {
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
    }
    
    if (range !== 'YESTERDAY') {
      dateFilter = { createdAt: { $gte: startDate } };
    }

    const orderFilter: any = {
      waiterId: new mongoose.Types.ObjectId(waiterId as string),
      organizationId: req.organizationId,
      ...dateFilter
    };

    if (branchId) {
      orderFilter.branchId = new mongoose.Types.ObjectId(branchId as string);
    }

    const orders = await Order.find(orderFilter)
      .populate('tableId', 'tableNumber')
      .sort({ createdAt: -1 })
      .lean();

    const orderIds = orders.map(o => o._id);
    const orderItems = await OrderItem.find({ orderId: { $in: orderIds } }).populate('foodId', 'name');

    // Group items by orderId to create itemSummary
    const itemsByOrder: Record<string, any[]> = {};
    orderItems.forEach(item => {
      const oId = String(item.orderId);
      if (!itemsByOrder[oId]) itemsByOrder[oId] = [];
      itemsByOrder[oId].push(item);
    });

    const formattedOrders = orders.map(order => {
      const items = itemsByOrder[String(order._id)] || [];
      const itemSummary = items.map(i => i.foodId ? (i.foodId as any).name : 'Item').join(', ');
      
      let statusLabel = order.status;
      if (order.status === OrderStatus.DRAFT || order.status === OrderStatus.OPEN) statusLabel = 'OPEN_TAB';
      if (order.status === OrderStatus.SUBMITTED || order.status === OrderStatus.IN_PROGRESS || order.status === OrderStatus.SERVED) statusLabel = 'ACTIVE';
      if (order.status === OrderStatus.COMPLETED) statusLabel = 'PAID';
      if (order.status === OrderStatus.CANCELLED) statusLabel = 'VOIDED';

      let paymentMethod = null;
      if (order.status === OrderStatus.COMPLETED) {
        if (order.paymentMethod === 'Cash') paymentMethod = 'CASH';
        else if (order.paymentMethod === 'Transfer' || order.paymentMethod === 'Card') paymentMethod = 'MOBILE';
      }

      return {
        id: order._id,
        tableNumber: order.tableId ? (order.tableId as any).tableNumber : '?',
        createdAt: order.createdAt,
        status: statusLabel,
        paymentMethod,
        itemSummary: itemSummary || 'Empty Order',
        total: order.total,
        tip: order.tipAmount || 0,
        voidReason: order.voidReason
      };
    });

    res.status(200).json({
      success: true,
      data: formattedOrders
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get Cashier/Walk-in Performance
// @route   GET /api/admin/analytics/cashier-performance
// @access  Private
export const getCashierPerformance = async (req: Request, res: Response) => {
  try {
    const { branchId, range = 'TODAY', cashierId } = req.query;
    // For cashiers, userId defaults to the logged-in user. For managers, they can pass a specific cashierId.
    const userId = cashierId || req.user?._id;

    if (branchId && !mongoose.Types.ObjectId.isValid(branchId as string)) {
      return res.status(400).json({ success: false, message: 'Invalid branchId format' });
    }

    if (cashierId && !mongoose.Types.ObjectId.isValid(cashierId as string)) {
      return res.status(400).json({ success: false, message: 'Invalid cashierId format' });
    }

    let dateFilter: any = {};
    const now = new Date();
    let startDate = new Date();

    if (range === 'TODAY') {
      startDate.setHours(0, 0, 0, 0);
    } else if (range === 'WEEK') {
      const day = now.getDay() || 7;
      startDate.setHours(0, 0, 0, 0);
      startDate.setDate(now.getDate() - day + 1);
    } else if (range === 'MONTH') {
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
    }
    dateFilter = { createdAt: { $gte: startDate } };

    const branchFilterObj: any = {};
    if (branchId) {
      branchFilterObj.branchId = new mongoose.Types.ObjectId(branchId as string);
    }

    // ── 1. Walk-In Orders ──────────────────────────────────────────
    const walkInFilter: any = {
      orderType: 'WALK_IN',
      status: OrderStatus.COMPLETED,
      organizationId: req.organizationId,
      ...dateFilter,
      ...branchFilterObj,
    };
    const walkInOrders = await Order.find(walkInFilter);
    const walkInsServed = walkInOrders.length;
    const walkInRevenue = walkInOrders.reduce((sum, o) => sum + (o.total || 0), 0);

    // ── 2. Table Orders (all completed orders not walk-in) ──────────
    const tableOrderFilter: any = {
      orderType: { $ne: 'WALK_IN' },
      status: OrderStatus.COMPLETED,
      organizationId: req.organizationId,
      ...dateFilter,
      ...branchFilterObj,
    };
    const tableOrders = await Order.find(tableOrderFilter).populate('waiterId', 'name');
    const tableOrderCount = tableOrders.length;
    const tableRevenue = tableOrders.reduce((sum, o) => sum + (o.total || 0), 0);

    const totalSales = walkInRevenue + tableRevenue;
    const totalTransactions = walkInsServed + tableOrderCount;
    const avgTransactionValue = totalTransactions > 0 ? totalSales / totalTransactions : 0;

    // ── 3. Payment Method Breakdown ────────────────────────────────
    const allCompletedOrders = [...walkInOrders, ...tableOrders];
    const paymentBreakdown = { cash: 0, card: 0, transfer: 0 };
    allCompletedOrders.forEach(o => {
      if (o.paymentMethod === 'Cash') paymentBreakdown.cash += o.total || 0;
      else if (o.paymentMethod === 'Card') paymentBreakdown.card += o.total || 0;
      else if (o.paymentMethod === 'Transfer') paymentBreakdown.transfer += o.total || 0;
    });

    // ── 4. Per-Waiter Revenue Breakdown ───────────────────────────
    const waiterRevenueMap: Record<string, { name: string; revenue: number; orders: number }> = {};
    tableOrders.forEach(order => {
      if (order.waiterId) {
        const waiter = order.waiterId as any;
        const id = waiter._id?.toString();
        if (id) {
          if (!waiterRevenueMap[id]) {
            waiterRevenueMap[id] = { name: waiter.name || 'Unknown', revenue: 0, orders: 0 };
          }
          waiterRevenueMap[id].revenue += order.total || 0;
          waiterRevenueMap[id].orders += 1;
        }
      }
    });
    const waiterBreakdown = Object.values(waiterRevenueMap).sort((a, b) => b.revenue - a.revenue);

    // ── 5. Top Walk-In Items ───────────────────────────────────────
    const walkInOrderIds = walkInOrders.map(o => o._id);
    const topItemsAggregation = await OrderItem.aggregate([
      { $match: { orderId: { $in: walkInOrderIds } } },
      { $group: { _id: '$foodId', count: { $sum: '$quantity' } } },
      { $sort: { count: -1 } },
      { $limit: 5 },
    ]);
    const topItemsFoods = await Food.populate(topItemsAggregation, { path: '_id', select: 'name' });
    const topItems = topItemsFoods.map((item: any) => ({
      name: item._id ? item._id.name : 'Unknown',
      count: item.count,
    }));

    // ── 6. Chart Data (all completed orders) ──────────────────────
    const allOrdersFilter: any = {
      status: OrderStatus.COMPLETED,
      ...dateFilter,
      ...branchFilterObj,
    };
    const chartAggregation = await Order.aggregate([
      { $match: allOrdersFilter },
      { $group: { _id: { $dayOfWeek: '$createdAt' }, total: { $sum: '$total' } } },
    ]);

    const chartData: { label: string; value: number }[] = [];
    if (range === 'TODAY' || range === 'WEEK') {
      const displayDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      const dayMap: Record<number, string> = { 1: 'Sun', 2: 'Mon', 3: 'Tue', 4: 'Wed', 5: 'Thu', 6: 'Fri', 7: 'Sat' };
      displayDays.forEach(d => {
        const dayNumber = Object.keys(dayMap).find(k => dayMap[Number(k)] === d);
        const aggItem = chartAggregation.find(a => a._id === Number(dayNumber));
        chartData.push({ label: d, value: aggItem ? aggItem.total : 0 });
      });
    } else if (range === 'MONTH') {
      ['Week 1', 'Week 2', 'Week 3', 'Week 4'].forEach(w => chartData.push({ label: w, value: 0 }));
    }

    // ── 7. Shift History (last 7 closed shifts for this user) ─────
    const shiftQuery: any = { status: CashShiftStatus.CLOSED };
    if (userId) shiftQuery.openedBy = userId;
    if (branchId) shiftQuery.branchId = new mongoose.Types.ObjectId(branchId as string);

    const shiftHistory = await CashShift.find(shiftQuery)
      .sort({ closedAt: -1 })
      .limit(7)
      .lean();

    const drawerAccuracy = shiftHistory.length > 0
      ? shiftHistory.filter((s: any) => (s.overageShortage || 0) === 0).length / shiftHistory.length * 100
      : null;

    res.status(200).json({
      success: true,
      data: {
        range,
        // Walk-in metrics
        walkInsServed,
        walkInRevenue,
        // Table metrics
        tableOrderCount,
        tableRevenue,
        // Combined
        totalSales,
        totalTransactions,
        avgTransactionValue,
        // Breakdowns
        paymentBreakdown,
        waiterBreakdown,
        topItems,
        chartData,
        // Shift history
        shiftHistory: shiftHistory.map((s: any) => ({
          openedAt: s.openedAt,
          closedAt: s.closedAt,
          startingFloat: s.startingFloat,
          cashSales: s.cashSales,
          expectedCash: s.expectedCash,
          actualCash: s.actualCash,
          overageShortage: s.overageShortage,
        })),
        drawerAccuracy,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
