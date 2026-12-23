import { Request, Response } from 'express';
import Order, { OrderStatus, PaymentStatus } from '../models/Order';
import OrderItem from '../models/OrderItem';
import Branch from '../models/Branch';
import { accessibleBranchIds } from '../middlewares/authMiddleware';
import { env } from '../config/env';
import { getLocalDayBounds } from '../utils/time';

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
    byOrder.get(key)!.push(item);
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
    const { start, end } = getLocalDayBounds(new Date(), env.ORDER_TIMEZONE);

    const [
      todayOrders,
      activeOrders,
      awaitingPayment,
      needsReview,
      recentOrders,
      branchCount,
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
      Branch.countDocuments({ isActive: true }),
    ]);

    const todayRevenue = round2(todayOrders.reduce((sum, o: any) => sum + (o.total || 0), 0));
    const todayOrderCount = todayOrders.length;
    const avgOrder = todayOrderCount ? round2(todayRevenue / todayOrderCount) : 0;

    const todayItems = await OrderItem.find({
      orderId: { $in: todayOrders.map((o: any) => o._id) },
    }).lean();

    const itemMap = new Map<string, { name: string; quantity: number; revenue: number }>();
    for (const item of todayItems as any[]) {
      const key = item.name;
      const entry = itemMap.get(key) || { name: key, quantity: 0, revenue: 0 };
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
        topItems,
        recentOrders: await attachItems(recentOrders),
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
