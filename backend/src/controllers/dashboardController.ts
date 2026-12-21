import { Request, Response } from 'express';
import Order, { OrderStatus } from '../models/Order';
import OrderItem from '../models/OrderItem';
import Table from '../models/Table';
import ServiceRequest from '../models/ServiceRequest';
import InventoryItem from '../models/InventoryItem';
import Food from '../models/Food';
import User, { UserRole } from '../models/User';
import Branch from '../models/Branch';
import StaffBranch from '../models/StaffBranch';

// @desc    Get aggregated dashboard data (single call to reduce waterfall)
// @route   GET /api/admin/dashboard
// @access  Private (OWNER, MANAGER, CASHIER)
export const getDashboard = async (req: Request, res: Response) => {
  try {
    const now = new Date();
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);

    const yesterdayStart = new Date(todayStart);
    yesterdayStart.setDate(yesterdayStart.getDate() - 1);

    const weekStart = new Date(todayStart);
    const day = weekStart.getDay() || 7;
    weekStart.setDate(weekStart.getDate() - day + 1);

    const lastWeekStart = new Date(weekStart);
    lastWeekStart.setDate(lastWeekStart.getDate() - 7);

    const scopeFilter: Record<string, unknown> = {
      organizationId: req.organizationId,
    };
    if (req.branchId) scopeFilter.branchId = req.branchId;

    // Run all queries in parallel
    const [
      todayOrders,
      yesterdayOrders,
      weekOrders,
      lastWeekOrders,
      allActiveOrders,
      tables,
      pendingRequests,
      lowStockItems,
      staffOnDuty,
      recentOrders,
    ] = await Promise.all([
      // Today's completed orders
      Order.find({
        ...scopeFilter,
        status: OrderStatus.COMPLETED,
        createdAt: { $gte: todayStart },
      })
        .select('total subtotal tax discount tipAmount paymentMethod createdAt tableId orderType waiterId')
        .lean(),

      // Yesterday's completed orders (for comparison)
      Order.find({
        ...scopeFilter,
        status: OrderStatus.COMPLETED,
        createdAt: { $gte: yesterdayStart, $lt: todayStart },
      })
        .select('total')
        .lean(),

      // This week's completed orders
      Order.find({
        ...scopeFilter,
        status: OrderStatus.COMPLETED,
        createdAt: { $gte: weekStart },
      })
        .select('total')
        .lean(),

      // Last week's completed orders (for comparison)
      Order.find({
        ...scopeFilter,
        status: OrderStatus.COMPLETED,
        createdAt: { $gte: lastWeekStart, $lt: weekStart },
      })
        .select('total')
        .lean(),

      // Active orders (OPEN, SUBMITTED, IN_PROGRESS, SERVED)
      Order.find({
        ...scopeFilter,
        status: { $in: [OrderStatus.OPEN, OrderStatus.SUBMITTED, OrderStatus.IN_PROGRESS, OrderStatus.SERVED] },
      })
        .select('orderNumber status orderType customerName tableId waiterId createdAt total')
        .populate('tableId', 'tableNumber')
        .populate('waiterId', 'name')
        .sort({ createdAt: -1 })
        .lean(),

      // Tables
      Table.find({ ...scopeFilter })
        .select('tableNumber capacity status assignedWaiterId')
        .populate('assignedWaiterId', 'name')
        .lean(),

      // Pending service requests
      ServiceRequest.find({
        ...scopeFilter,
        status: { $ne: 'RESOLVED' },
      })
        .select('type status tableId createdAt')
        .populate('tableId', 'tableNumber')
        .sort({ createdAt: -1 })
        .lean(),

      // Low stock inventory
      InventoryItem.find({
        ...scopeFilter,
        isActive: true,
        $expr: { $lte: ['$currentQuantity', '$minQuantity'] },
      })
        .select('name currentQuantity minQuantity unit')
        .lean(),

      // Staff on duty (active waiters + cashiers)
      User.find({
        ...scopeFilter,
        role: { $in: [UserRole.WAITER, UserRole.CASHIER] },
        isActive: true,
      })
        .select('name role branchId')
        .lean(),

      // Recent orders (last 10)
      Order.find({ ...scopeFilter })
        .select('orderNumber status orderType customerName tableId waiterId total createdAt')
        .populate('tableId', 'tableNumber')
        .populate('waiterId', 'name')
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
    ]);

    // ─── Compute today's metrics ───
    const todayRevenue = todayOrders.reduce((sum, o) => sum + (o.total || 0), 0);
    const yesterdayRevenue = yesterdayOrders.reduce((sum, o) => sum + (o.total || 0), 0);
    const revenueChange = yesterdayRevenue > 0
      ? Math.round(((todayRevenue - yesterdayRevenue) / yesterdayRevenue) * 100)
      : todayRevenue > 0 ? 100 : 0;

    const todayOrderCount = todayOrders.length;
    const yesterdayOrderCount = yesterdayOrders.length;
    const orderCountChange = yesterdayOrderCount > 0
      ? todayOrderCount - yesterdayOrderCount
      : todayOrderCount;

    const avgTicket = todayOrderCount > 0 ? Math.round(todayRevenue / todayOrderCount) : 0;
    const yesterdayAvgTicket = yesterdayOrderCount > 0
      ? Math.round(yesterdayRevenue / yesterdayOrderCount)
      : 0;
    const avgTicketChange = yesterdayAvgTicket > 0
      ? Math.round(((avgTicket - yesterdayAvgTicket) / yesterdayAvgTicket) * 100)
      : 0;

    // ─── Weekly metrics ───
    const weekRevenue = weekOrders.reduce((sum, o) => sum + (o.total || 0), 0);
    const lastWeekRevenue = lastWeekOrders.reduce((sum, o) => sum + (o.total || 0), 0);
    const weekRevenueChange = lastWeekRevenue > 0
      ? Math.round(((weekRevenue - lastWeekRevenue) / lastWeekRevenue) * 100)
      : weekRevenue > 0 ? 100 : 0;

    // ─── Hourly revenue (today) ───
    const hourlyRevenue: { hour: number; label: string; revenue: number; orders: number }[] = [];
    const hourlyMap = new Map<number, { revenue: number; orders: number }>();
    for (const order of todayOrders) {
      const h = new Date(order.createdAt).getHours();
      const entry = hourlyMap.get(h) || { revenue: 0, orders: 0 };
      entry.revenue += order.total || 0;
      entry.orders += 1;
      hourlyMap.set(h, entry);
    }
    const currentHour = now.getHours();
    for (let h = 6; h <= Math.max(currentHour, 22); h++) {
      const entry = hourlyMap.get(h);
      const label = h === 0 ? '12a' : h < 12 ? `${h}a` : h === 12 ? '12p' : `${h - 12}p`;
      hourlyRevenue.push({
        hour: h,
        label,
        revenue: entry?.revenue || 0,
        orders: entry?.orders || 0,
      });
    }

    // ─── Top selling items (today) ───
    let topItems: { name: string; revenue: number; quantity: number; orders: number }[] = [];
    if (todayOrders.length > 0) {
      const orderItems = await OrderItem.find({
        orderId: { $in: todayOrders.map((o) => o._id) },
      })
        .select('foodId quantity subtotal orderId')
        .lean();

      const foodIds = [...new Set(orderItems.map((i) => i.foodId.toString()))];
      const foods = foodIds.length
        ? await Food.find({ _id: { $in: foodIds } }).select('name').lean()
        : [];
      const foodName = new Map(foods.map((f) => [f._id.toString(), f.name]));

      const byFood = new Map<string, { revenue: number; quantity: number; orderIds: Set<string> }>();
      for (const item of orderItems) {
        const key = item.foodId.toString();
        const entry = byFood.get(key) || { revenue: 0, quantity: 0, orderIds: new Set() };
        entry.revenue += item.subtotal;
        entry.quantity += item.quantity;
        entry.orderIds.add(item.orderId.toString());
        byFood.set(key, entry);
      }

      topItems = [...byFood.entries()]
        .map(([foodId, data]) => ({
          name: foodName.get(foodId) || 'Unknown',
          revenue: Math.round(data.revenue),
          quantity: data.quantity,
          orders: data.orderIds.size,
        }))
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 8);
    }

    // ─── Table stats ───
    const tableStats = {
      total: tables.length,
      occupied: tables.filter((t) => t.status === 'OCCUPIED').length,
      available: tables.filter((t) => t.status === 'AVAILABLE').length,
      reserved: tables.filter((t) => t.status === 'RESERVED').length,
      cleaning: tables.filter((t) => t.status === 'CLEANING').length,
    };

    // ─── Waiter performance (orders per waiter today) ───
    const waiterMap = new Map<string, { name: string; orders: number; revenue: number; tableCount: Set<string> }>();
    for (const order of todayOrders) {
      const waiter = order.waiterId as any;
      if (!waiter) continue;
      const key = waiter._id?.toString() || waiter.toString();
      const entry = waiterMap.get(key) || { name: waiter.name || 'Unknown', orders: 0, revenue: 0, tableCount: new Set() };
      entry.orders += 1;
      entry.revenue += order.total || 0;
      if (order.tableId) entry.tableCount.add((order.tableId as any)._id?.toString() || (order.tableId as any).toString());
      waiterMap.set(key, entry);
    }
    const waiterPerformance = [...waiterMap.values()]
      .map((w) => ({
        name: w.name,
        orders: w.orders,
        revenue: Math.round(w.revenue),
        tables: w.tableCount.size,
      }))
      .sort((a, b) => b.revenue - a.revenue);

    // ─── Status distribution (for pie/donut chart) ───
    const statusCounts = new Map<string, number>();
    for (const order of todayOrders) {
      const s = order.paymentMethod || 'Unknown';
      statusCounts.set(s, (statusCounts.get(s) || 0) + 1);
    }
    const paymentDistribution = [...statusCounts.entries()]
      .map(([method, count]) => ({ method, count }))
      .sort((a, b) => b.count - a.count);

    // ─── Pending request types ───
    const requestTypes = new Map<string, number>();
    for (const req of pendingRequests) {
      requestTypes.set(req.type, (requestTypes.get(req.type) || 0) + 1);
    }
    const pendingRequestSummary = [...requestTypes.entries()]
      .map(([type, count]) => ({ type, count }));

    res.status(200).json({
      success: true,
      data: {
        today: {
          revenue: todayRevenue,
          revenueChange,
          orderCount: todayOrderCount,
          orderCountChange,
          avgTicket,
          avgTicketChange,
          yesterdayRevenue,
        },
        week: {
          revenue: weekRevenue,
          revenueChange: weekRevenueChange,
        },
        tables: tableStats,
        openOrders: allActiveOrders.length,
        activeOrders: allActiveOrders,
        pendingRequests: pendingRequests.length,
        pendingRequestSummary,
        recentOrders,
        topItems,
        staffOnDuty: staffOnDuty.map((s) => ({ id: s._id, name: s.name, role: s.role })),
        lowStock: lowStockItems,
        hourlyRevenue,
        waiterPerformance,
        paymentDistribution,
      },
    });
  } catch (error) {
    console.error('Error in getDashboard:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get per-branch comparison stats (owner "All Branches" view)
// @route   GET /api/admin/dashboard/branch-stats
// @access  Private (OWNER, MANAGER)
export const getBranchComparison = async (req: Request, res: Response) => {
  try {
    const now = new Date();
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);

    const weekStart = new Date(todayStart);
    const day = weekStart.getDay() || 7;
    weekStart.setDate(weekStart.getDate() - day + 1);

    const lastWeekStart = new Date(weekStart);
    lastWeekStart.setDate(lastWeekStart.getDate() - 7);

    let branches = await Branch.find({ organizationId: req.organizationId, isActive: true })
      .select('_id name nameAm address phone taxRate')
      .lean();

    // Non-owners only see branches they're assigned to (mirrors getBranches)
    if (req.user && req.user.role !== UserRole.OWNER) {
      const accessible = new Set<string>();
      if (req.user.branchId) accessible.add(String(req.user.branchId));
      if (req.user.role !== UserRole.CASHIER && req.user.role !== UserRole.WAITER) {
        const assignments = await StaffBranch.find({
          userId: req.user._id,
          organizationId: req.organizationId,
          isActive: true,
        }).select('branchId').lean();
        for (const a of assignments) accessible.add(String(a.branchId));
      }
      branches = branches.filter((b) => accessible.has(String(b._id)));
    }

    const branchIds = branches.map((b) => b._id);

    // All completed orders for the window, grouped by branch for efficiency
    const [todayOrders, weekOrders, lastWeekOrders, activeOrders, tables, users, lowStockItems] =
      await Promise.all([
        // Today's completed orders (all branches)
        Order.find({
          organizationId: req.organizationId,
          branchId: { $in: branchIds },
          status: OrderStatus.COMPLETED,
          createdAt: { $gte: todayStart },
        })
          .select('branchId total createdAt orderType')
          .lean(),

        // This week's completed orders
        Order.find({
          organizationId: req.organizationId,
          branchId: { $in: branchIds },
          status: OrderStatus.COMPLETED,
          createdAt: { $gte: weekStart },
        }).select('branchId total').lean(),

        // Last week's completed orders
        Order.find({
          organizationId: req.organizationId,
          branchId: { $in: branchIds },
          status: OrderStatus.COMPLETED,
          createdAt: { $gte: lastWeekStart, $lt: weekStart },
        }).select('branchId total').lean(),

        // Active orders (all branches)
        Order.find({
          organizationId: req.organizationId,
          branchId: { $in: branchIds },
          status: { $in: [OrderStatus.OPEN, OrderStatus.SUBMITTED, OrderStatus.IN_PROGRESS, OrderStatus.SERVED] },
        }).select('branchId').lean(),

        // Tables (all branches)
        Table.find({
          organizationId: req.organizationId,
          branchId: { $in: branchIds },
        }).select('branchId status').lean(),

        // Staff (all branches)
        User.find({
          organizationId: req.organizationId,
          role: { $in: [UserRole.WAITER, UserRole.CASHIER] },
          isActive: true,
        }).select('branchId').lean(),

        // Low stock (all branches)
        InventoryItem.find({
          organizationId: req.organizationId,
          branchId: { $in: branchIds },
          isActive: true,
          $expr: { $lte: ['$currentQuantity', '$minQuantity'] },
        }).select('branchId name currentQuantity minQuantity unit').lean(),
      ]);

    // Group admission counts by branch
    const groupBy = <T extends { branchId?: any }>(items: T[]): Map<string, T[]> => {
      const map = new Map<string, T[]>();
      for (const item of items) {
        const key = String(item.branchId);
        if (!map.has(key)) map.set(key, []);
        map.get(key)!.push(item);
      }
      return map;
    };

    const todayByBranch = groupBy(todayOrders);
    const weekByBranch = groupBy(weekOrders);
    const lastWeekByBranch = groupBy(lastWeekOrders);
    const activeByBranch = groupBy(activeOrders);
    const tablesByBranch = groupBy(tables);
    const staffByBranch = groupBy(users);
    const lowStockByBranch = groupBy(lowStockItems);

    // Best/worst performer tracking
    let bestBranch: any = null;
    let worstBranch: any = null;

    const todayTotalRevenue = todayOrders.reduce((sum, o) => sum + (o.total || 0), 0);

    const branchesWithStats = branches.map((branch) => {
      const id = String(branch._id);
      const todayList = todayByBranch.get(id) || [];
      const weekList = weekByBranch.get(id) || [];
      const lastWeekList = lastWeekByBranch.get(id) || [];

      const revenue = todayList.reduce((sum, o) => sum + (o.total || 0), 0);
      const orderCount = todayList.length;
      const avgTicket = orderCount > 0 ? Math.round(revenue / orderCount) : 0;

      // Revenue vs last week (same day compare — today vs same weekday last week)
      const weekRevenue = weekList.reduce((sum, o) => sum + (o.total || 0), 0);
      const lastWeekRevenue = lastWeekList.reduce((sum, o) => sum + (o.total || 0), 0);

      const tableRows = tablesByBranch.get(id) || [];
      const staffRows = staffByBranch.get(id) || [];
      const activeRows = activeByBranch.get(id) || [];
      const lowStockRows = lowStockByBranch.get(id) || [];

      const stats = {
        id,
        name: branch.name,
        nameAm: branch.nameAm,
        address: branch.address,
        phone: branch.phone,
        revenue,
        orderCount,
        avgTicket,
        weekRevenue,
        revenueChange: lastWeekRevenue > 0
          ? Math.round(((weekRevenue - lastWeekRevenue) / lastWeekRevenue) * 100)
          : weekRevenue > 0 ? 100 : 0,
        activeOrders: activeRows.length,
        tables: {
          total: tableRows.length,
          occupied: tableRows.filter((t) => t.status === 'OCCUPIED').length,
        },
        staffCount: staffRows.length,
        lowStockCount: lowStockRows.length,
        lowStock: lowStockRows.map((i) => ({ name: i.name, currentQuantity: i.currentQuantity, minQuantity: i.minQuantity, unit: i.unit })),
      };

      if (!bestBranch || revenue > bestBranch.revenue) bestBranch = stats;
      if (revenue > 0 && (!worstBranch || revenue < worstBranch.revenue)) worstBranch = stats;

      return stats;
    });

    // Revenue share (each branch's % of today's total)
    const withShare = branchesWithStats.map((b: any) => ({
      ...b,
      revenueShare: todayTotalRevenue > 0 ? Math.round((b.revenue / todayTotalRevenue) * 100) : 0,
    }));

    res.status(200).json({
      success: true,
      data: {
        generatedAt: now.toISOString(),
        branchCount: branches.length,
        today: {
          revenue: todayTotalRevenue,
          orderCount: todayOrders.length,
        },
        branches: withShare,
        best: bestBranch ? { id: bestBranch.id, name: bestBranch.name, revenue: bestBranch.revenue, orderCount: bestBranch.orderCount } : null,
        worst: worstBranch ? { id: worstBranch.id, name: worstBranch.name, revenue: worstBranch.revenue, orderCount: worstBranch.orderCount } : null,
        totalLowStock: lowStockItems.length,
      },
    });
  } catch (error) {
    console.error('Error in getBranchComparison:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
