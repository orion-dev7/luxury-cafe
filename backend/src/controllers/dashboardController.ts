import { Request, Response } from 'express';
import Order, { OrderStatus, PaymentStatus } from '../models/Order';
import OrderItem from '../models/OrderItem';
import Branch from '../models/Branch';
import { accessibleBranchIds } from '../middlewares/authMiddleware';
import { env } from '../config/env';
import { getLocalDayBounds } from '../utils/time';
import {
  buildDashboardComparison,
  previousDayBounds,
} from '../services/dashboardMetrics';

const PAID_STATUSES = [
  OrderStatus.PAID,
  OrderStatus.PREPARING,
  OrderStatus.READY,
  OrderStatus.OUT_FOR_DELIVERY,
  OrderStatus.COMPLETED,
];

const ACTIVE_STATUSES = [
  OrderStatus.PAID,
  OrderStatus.PREPARING,
  OrderStatus.READY,
  OrderStatus.OUT_FOR_DELIVERY,
];

const branchFilter = async (req: Request): Promise<Record<string, unknown>> => {
  if (req.branchId) return { branchId: req.branchId };
  return { branchId: { $in: await accessibleBranchIds(req.user!) } };
};

const round2 = (n: number) => Math.round(n * 100) / 100;

const attachItems = async (orders: any[]) => {
  const ids = orders.map((o) => o._id);
  const items = await OrderItem.find({ orderId: { $in: ids } }).lean();
  const byOrder = new Map<string, any[]>();
  for (const item of items) {
    const key = String(item.orderId);
    if (!byOrder.has(key)) byOrder.set(key, []);
    byOrder.get(key)!.push({ ...item, id: item._id });
  }
  return orders.map((order) => ({
    ...order,
    id: order._id,
    items: byOrder.get(String(order._id)) || [],
  }));
};

// @desc    Dashboard summary for the selected branch (or all branches)
// @route   GET /api/admin/dashboard
// @access  Private
export const getDashboard = async (req: Request, res: Response) => {
  try {
    const scope = await branchFilter(req);
    const now = new Date();
    const { start, end } = getLocalDayBounds(now, env.ORDER_TIMEZONE);
    const previousBounds = previousDayBounds(now, env.ORDER_TIMEZONE);

    const [
      todayOrders,
      activeOrders,
      awaitingPayment,
      needsReview,
      recentOrders,
      liveOrders,
      branchCount,
      previousOrders,
      previousNeedsReviewCount,
    ] = await Promise.all([
      Order.find({
        ...scope,
        status: { $in: PAID_STATUSES },
        $or: [
          { paidAt: { $gte: start, $lt: end } },
          { paidAt: null, createdAt: { $gte: start, $lt: end } },
        ],
      }).lean(),
      Order.countDocuments({ ...scope, status: { $in: ACTIVE_STATUSES } }),
      Order.countDocuments({ ...scope, status: OrderStatus.AWAITING_PAYMENT }),
      Order.countDocuments({
        ...scope,
        paymentStatus: {
          $in: [PaymentStatus.SUBMITTED, PaymentStatus.VERIFYING, PaymentStatus.NEEDS_REVIEW],
        },
      }),
      Order.find({ ...scope, status: { $in: PAID_STATUSES } })
        .sort({ createdAt: -1 })
        .limit(8)
        .lean(),
      Order.find({ ...scope, status: { $in: ACTIVE_STATUSES } })
        .sort({ updatedAt: -1, createdAt: -1 })
        .limit(50)
        .lean(),
      Branch.countDocuments({ isActive: true }),
      Order.find({
        ...scope,
        status: { $in: PAID_STATUSES },
        $or: [
          { paidAt: { $gte: previousBounds.start, $lt: previousBounds.end } },
          { paidAt: null, createdAt: { $gte: previousBounds.start, $lt: previousBounds.end } },
        ],
      }).lean(),
      Order.countDocuments({
        ...scope,
        paymentStatus: {
          $in: [PaymentStatus.SUBMITTED, PaymentStatus.VERIFYING, PaymentStatus.NEEDS_REVIEW],
        },
        createdAt: { $gte: previousBounds.start, $lt: previousBounds.end },
      }),
    ]);

    const todayRevenue = round2(todayOrders.reduce((sum, o: any) => sum + (o.total || 0), 0));
    const todayOrderCount = todayOrders.length;
    const avgOrder = todayOrderCount ? round2(todayRevenue / todayOrderCount) : 0;
    const previousRevenue = round2(
      previousOrders.reduce((sum, o: any) => sum + (o.total || 0), 0)
    );
    const previousOrderCount = previousOrders.length;
    const previousAvgOrder = previousOrderCount
      ? round2(previousRevenue / previousOrderCount)
      : 0;
    const comparison = buildDashboardComparison(
      {
        revenue: todayRevenue,
        orderCount: todayOrderCount,
        avgOrder,
        needsReview,
      },
      {
        revenue: previousRevenue,
        orderCount: previousOrderCount,
        avgOrder: previousAvgOrder,
        needsReview: previousNeedsReviewCount,
      },
      previousBounds.dateKey
    );

    const todayItems = await OrderItem.find({
      orderId: { $in: todayOrders.map((o: any) => o._id) },
    }).lean();

    const itemMap = new Map<
      string,
      { name: string; nameAm?: string; nameOm?: string; quantity: number; revenue: number }
    >();
    for (const item of todayItems as any[]) {
      const key = item.foodId ? String(item.foodId) : item.name;
      const entry = itemMap.get(key) || {
        name: item.name,
        nameAm: item.nameAm,
        nameOm: item.nameOm,
        quantity: 0,
        revenue: 0,
      };
      if (!entry.nameAm && item.nameAm) entry.nameAm = item.nameAm;
      if (!entry.nameOm && item.nameOm) entry.nameOm = item.nameOm;
      entry.quantity += item.quantity || 0;
      entry.revenue = round2(entry.revenue + (item.subtotal || 0));
      itemMap.set(key, entry);
    }

    const topItems = [...itemMap.values()].sort((a, b) => b.quantity - a.quantity).slice(0, 5);

    const branch = req.branchId
      ? await Branch.findById(req.branchId).lean()
      : null;

    res.status(200).json({
      success: true,
      data: {
        todayOrders: todayOrderCount,
        todayRevenue,
        avgOrder,
        activeOrders,
        awaitingPayment,
        needsReview,
        comparison,
        topItems,
        recentOrders: await attachItems(recentOrders),
        liveOrders: await attachItems(liveOrders),
        branchCount,
        branch: branch
          ? {
              id: branch._id,
              name: branch.name,
              nameAm: branch.nameAm,
              nameOm: branch.nameOm,
              isOpen: branch.isOpen,
              isAcceptingOrders: branch.isAcceptingOrders,
              deliveryEnabled: branch.deliveryEnabled,
            }
          : null,
      },
    });
  } catch (error) {
    console.error('Dashboard error:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
