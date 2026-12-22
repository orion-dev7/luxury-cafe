import { Request, Response } from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import Order, {
  OrderStatus,
  OrderType,
  PaymentStatus,
} from '../models/Order';
import OrderItem from '../models/OrderItem';
import Food from '../models/Food';
import Branch from '../models/Branch';
import Table from '../models/Table';
import { accessibleBranchIds } from '../middlewares/authMiddleware';
import { env } from '../config/env';
import { createNotification } from '../utils/notification';
import { NotificationType } from '../models/Notification';
import { broadcastToAdmin } from './sseController';

const PUBLIC_STATUSES = [
  OrderStatus.PAID,
  OrderStatus.PREPARING,
  OrderStatus.READY,
  OrderStatus.OUT_FOR_DELIVERY,
  OrderStatus.COMPLETED,
  OrderStatus.CANCELLED,
];

const ACTIVE_STATUSES = [
  OrderStatus.PAID,
  OrderStatus.PREPARING,
  OrderStatus.READY,
  OrderStatus.OUT_FOR_DELIVERY,
];

const round2 = (value: number) => Math.round(value * 100) / 100;

const branchFilter = async (req: Request): Promise<Record<string, unknown>> => {
  if (req.branchId) return { branchId: req.branchId };
  return { branchId: { $in: await accessibleBranchIds(req.user!) } };
};

const makeOrderNumber = () => {
  const now = new Date();
  const date = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate()
  ).padStart(2, '0')}`;
  return `${date}-${Math.floor(1000 + Math.random() * 9000)}`;
};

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

const sanitizePublicOrder = (order: any, items: any[], branch: any) => ({
  id: order._id,
  orderNumber: order.orderNumber,
  publicToken: order.publicToken,
  orderType: order.orderType,
  status: order.status,
  paymentStatus: order.paymentStatus,
  customerName: order.customerName,
  customerPhone: order.customerPhone,
  tableNumber: order.tableNumber,
  deliveryAddress: order.deliveryAddress,
  deliveryZoneName: order.deliveryZoneName,
  subtotal: order.subtotal,
  vat: order.vat,
  deliveryFee: order.deliveryFee,
  total: order.total,
  notes: order.notes,
  expiresAt: order.expiresAt,
  createdAt: order.createdAt,
  branch: {
    id: branch?._id,
    name: branch?.name,
    nameAm: branch?.nameAm,
    phone: branch?.phone,
    address: branch?.address,
    paymentAccounts: (branch?.paymentAccounts || []).map((account: any) => ({
      provider: account.provider,
      accountName: account.accountName,
      accountNumber: account.accountNumber,
      isDefault: account.isDefault,
      instructions: account.instructions,
    })),
  },
  items: items.map((item) => ({
    id: item._id,
    name: item.name,
    nameAm: item.nameAm,
    unitPrice: item.unitPrice,
    quantity: item.quantity,
    subtotal: item.subtotal,
    notes: item.notes,
  })),
});

// ─── Public: create an order (pay-first) ─────────────────────────────────────

// @desc    Create a customer order in AWAITING_PAYMENT
// @route   POST /api/orders
// @access  Public
export const createPublicOrder = async (req: Request, res: Response) => {
  try {
    const {
      branchId,
      branchSlug,
      orderType = OrderType.DINE_IN,
      customerName,
      customerPhone,
      tableId,
      tableNumber,
      deliveryAddress,
      deliveryZoneName,
      items,
      notes,
    } = req.body;

    const branchFilterQuery: Record<string, unknown> = { isActive: true };
    if (branchId && mongoose.Types.ObjectId.isValid(branchId)) {
      branchFilterQuery._id = branchId;
    } else if (branchSlug) {
      branchFilterQuery.slug = String(branchSlug).toLowerCase();
    }

    const branch = await Branch.findOne(branchFilterQuery);
    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found' });
    }
    if (!branch.isOpen || !branch.isAcceptingOrders) {
      return res.status(409).json({ success: false, message: 'This branch is not accepting orders right now' });
    }

    // Resolve + validate table for dine-in orders.
    let resolvedTableId: mongoose.Types.ObjectId | undefined;
    let resolvedTableNumber: number | undefined;

    if (orderType === OrderType.DINE_IN) {
      const tableQuery: Record<string, unknown> = { branchId: branch._id, isActive: true };
      if (tableId) tableQuery._id = tableId;
      else if (tableNumber) tableQuery.tableNumber = Number(tableNumber);
      else {
        return res.status(400).json({ success: false, message: 'Table number is required for dine-in orders' });
      }

      const table = await Table.findOne(tableQuery);
      if (!table) {
        return res.status(400).json({ success: false, message: 'That table was not found for this branch' });
      }
      resolvedTableId = table._id as mongoose.Types.ObjectId;
      resolvedTableNumber = table.tableNumber;
    }

    // Delivery validation: address + configured active zone.
    let deliveryFee = 0;
    let resolvedZoneName: string | undefined;

    if (orderType === OrderType.DELIVERY) {
      if (!branch.deliveryEnabled) {
        return res.status(409).json({ success: false, message: 'Delivery is not available at this branch' });
      }
      if (!deliveryAddress?.line1) {
        return res.status(400).json({ success: false, message: 'A delivery address is required' });
      }

      const zone = (branch.deliveryZones || []).find(
        (z: any) => z.isActive && z.name === deliveryZoneName
      );
      if (!zone) {
        return res.status(400).json({ success: false, message: 'Choose a valid delivery zone' });
      }
      deliveryFee = zone.fee || 0;
      resolvedZoneName = zone.name;
    }

    // Price from the database — never trust client prices.
    const foodIds = (items || []).map((item: any) => item.foodId);
    const foods = await Food.find({ _id: { $in: foodIds }, branchId: branch._id });
    const foodById = new Map(foods.map((food) => [String(food._id), food]));

    const pricedItems = (items || []).map((item: any) => {
      const food = foodById.get(String(item.foodId));
      if (!food) {
        throw new Error('One of the items is not on this branch’s menu');
      }
      if (!food.isAvailable) {
        throw new Error(`${food.name} is sold out`);
      }
      const quantity = Math.max(1, Math.floor(Number(item.quantity) || 1));
      return {
        food,
        quantity,
        notes: typeof item.notes === 'string' ? item.notes.slice(0, 300) : undefined,
      };
    });

    if (pricedItems.length === 0) {
      return res.status(400).json({ success: false, message: 'Add at least one item' });
    }

    const subtotal = round2(
      pricedItems.reduce(
        (sum: number, item: { food: { price: number }; quantity: number }) =>
          sum + item.food.price * item.quantity,
        0
      )
    );

    if (orderType === OrderType.DELIVERY) {
      const zone = (branch.deliveryZones || []).find((z: any) => z.name === resolvedZoneName);
      if (zone?.minOrder && subtotal < zone.minOrder) {
        return res.status(400).json({
          success: false,
          message: `Minimum order for ${zone.name} is ${zone.minOrder} ETB`,
        });
      }
    }

    const taxRate = branch.taxRate ?? 15;
    const vat = round2((subtotal * taxRate) / (100 + taxRate));
    const total = round2(subtotal + deliveryFee);

    const now = new Date();
    const expiresAt = new Date(now.getTime() + env.ORDER_EXPIRY_MINUTES * 60 * 1000);

    let order: any = null;
    for (let attempt = 0; attempt < 5 && !order; attempt++) {
      try {
        order = await Order.create({
          branchId: branch._id,
          orderNumber: makeOrderNumber(),
          publicToken: crypto.randomBytes(20).toString('hex'),
          orderType,
          tableId: resolvedTableId,
          tableNumber: resolvedTableNumber,
          customerName: String(customerName || 'Guest').slice(0, 120),
          customerPhone: customerPhone ? String(customerPhone).slice(0, 30) : undefined,
          deliveryAddress: orderType === OrderType.DELIVERY ? deliveryAddress : undefined,
          deliveryZoneName: resolvedZoneName,
          status: OrderStatus.AWAITING_PAYMENT,
          paymentStatus: PaymentStatus.UNPAID,
          subtotal,
          vat,
          deliveryFee,
          total,
          notes: typeof notes === 'string' ? notes.slice(0, 500) : undefined,
          expiresAt,
          statusHistory: [
            {
              status: OrderStatus.AWAITING_PAYMENT,
              at: now,
              note: 'Order created — awaiting payment',
            },
          ],
        });
      } catch (error: any) {
        if (error?.code !== 11000) throw error;
      }
    }

    if (!order) {
      return res.status(500).json({ success: false, message: 'Could not create the order, please try again' });
    }

    await OrderItem.insertMany(
      pricedItems.map((item: { food: any; quantity: number; notes?: string }) => ({
        orderId: order._id,
        foodId: item.food._id,
        name: item.food.name,
        nameAm: item.food.nameAm,
        unitPrice: item.food.price,
        quantity: item.quantity,
        subtotal: round2(item.food.price * item.quantity),
        notes: item.notes,
      }))
    );

    const createdItems = await OrderItem.find({ orderId: order._id }).lean();

    res.status(201).json({
      success: true,
      data: sanitizePublicOrder(order.toObject(), createdItems, branch),
    });
  } catch (error: any) {
    if (typeof error?.message === 'string' && error.message.includes('menu')) {
      return res.status(400).json({ success: false, message: error.message });
    }
    if (typeof error?.message === 'string' && error.message.includes('sold out')) {
      return res.status(409).json({ success: false, message: error.message });
    }
    console.error('Create public order error:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Customer order status by public token
// @route   GET /api/orders/:token
// @access  Public
export const getPublicOrder = async (req: Request, res: Response) => {
  try {
    const order = await Order.findOne({ publicToken: req.params.token }).lean();
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const [items, branch] = await Promise.all([
      OrderItem.find({ orderId: order._id }).lean(),
      Branch.findById(order.branchId).lean(),
    ]);

    res.status(200).json({
      success: true,
      data: sanitizePublicOrder(order, items, branch),
    });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// ─── Admin: paid order board ─────────────────────────────────────────────────

// @desc    List paid orders (never unpaid orders)
// @route   GET /api/admin/orders
// @access  Private
export const getOrders = async (req: Request, res: Response) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(req.query.limit) || 50));

    const filter: Record<string, unknown> = {
      ...(await branchFilter(req)),
      status: { $in: PUBLIC_STATUSES },
    };

    // Only paid/public statuses can be filtered; AWAITING_PAYMENT and EXPIRED are never exposed here.
    if (
      typeof req.query.status === 'string' &&
      PUBLIC_STATUSES.includes(req.query.status as OrderStatus)
    ) {
      filter.status = req.query.status;
    }
    if (req.query.paymentStatus) filter.paymentStatus = req.query.paymentStatus;
    if (req.query.orderType) filter.orderType = req.query.orderType;

    if (req.query.search) {
      const search = String(req.query.search).trim();
      filter.$or = [
        { orderNumber: { $regex: search, $options: 'i' } },
        { customerName: { $regex: search, $options: 'i' } },
        { customerPhone: { $regex: search, $options: 'i' } },
      ];
    }

    const [orders, total] = await Promise.all([
      Order.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean(),
      Order.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: {
        orders: await attachItems(orders),
        total,
        page,
        pageSize,
      },
    });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get one order with items
// @route   GET /api/admin/orders/:id
// @access  Private
export const getOrder = async (req: Request, res: Response) => {
  try {
    const order = await Order.findOne({
      _id: req.params.id,
      ...(await branchFilter(req)),
    }).lean();
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const items = await OrderItem.find({ orderId: order._id }).lean();
    res.status(200).json({
      success: true,
      data: { ...order, id: order._id, items },
    });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

const ALLOWED_TRANSITIONS: Record<string, OrderStatus[]> = {
  [OrderStatus.PAID]: [OrderStatus.PREPARING, OrderStatus.CANCELLED],
  [OrderStatus.PREPARING]: [OrderStatus.READY, OrderStatus.CANCELLED],
  [OrderStatus.READY]: [OrderStatus.COMPLETED, OrderStatus.OUT_FOR_DELIVERY, OrderStatus.CANCELLED],
  [OrderStatus.OUT_FOR_DELIVERY]: [OrderStatus.COMPLETED, OrderStatus.CANCELLED],
};

// @desc    Move a paid order through the kitchen/delivery flow
// @route   PATCH /api/admin/orders/:id/status
// @access  Private
export const updateOrderStatus = async (req: Request, res: Response) => {
  try {
    const nextStatus = req.body.status as OrderStatus;
    const order = await Order.findOne({
      _id: req.params.id,
      ...(await branchFilter(req)),
    });
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    if (!PUBLIC_STATUSES.includes(order.status) || order.status === OrderStatus.CANCELLED) {
      return res.status(409).json({ success: false, message: 'Unpaid or cancelled orders cannot move forward' });
    }

    const allowed = ALLOWED_TRANSITIONS[order.status] || [];
    if (!allowed.includes(nextStatus)) {
      return res.status(409).json({
        success: false,
        message: `Cannot move an order from ${order.status} to ${nextStatus}`,
      });
    }

    order.status = nextStatus;
    order.statusHistory.push({
      status: nextStatus,
      at: new Date(),
      by: req.user?._id as mongoose.Types.ObjectId,
      note: typeof req.body.note === 'string' ? req.body.note.slice(0, 300) : undefined,
    });
    await order.save();

    broadcastToAdmin(String(order.branchId), 'order-updated', {
      orderId: order._id,
      status: order.status,
    });

    res.status(200).json({ success: true, data: order });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Cancel a paid order
// @route   POST /api/admin/orders/:id/cancel
// @access  Private
export const cancelOrder = async (req: Request, res: Response) => {
  try {
    const order = await Order.findOne({
      _id: req.params.id,
      ...(await branchFilter(req)),
    });
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    if (order.status === OrderStatus.CANCELLED || order.status === OrderStatus.COMPLETED) {
      return res.status(409).json({ success: false, message: 'This order can no longer be cancelled' });
    }

    order.status = OrderStatus.CANCELLED;
    order.cancelledAt = new Date();
    order.cancelReason =
      typeof req.body.reason === 'string' ? req.body.reason.slice(0, 300) : 'Cancelled by staff';
    order.statusHistory.push({
      status: OrderStatus.CANCELLED,
      at: new Date(),
      by: req.user?._id as mongoose.Types.ObjectId,
      note: order.cancelReason,
    });
    await order.save();

    await createNotification({
      branchId: order.branchId,
      type: NotificationType.ORDER_CANCELLED,
      title: 'Order cancelled',
      message: `Order ${order.orderNumber} was cancelled`,
      data: { orderId: order._id, orderNumber: order.orderNumber },
    });

    res.status(200).json({ success: true, data: order });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Today's paid orders for the dashboard
// @route   GET /api/admin/orders/today
// @access  Private
export const getTodayOrders = async (req: Request, res: Response) => {
  try {
    const start = new Date();
    start.setHours(0, 0, 0, 0);

    const orders = await Order.find({
      ...(await branchFilter(req)),
      status: { $in: PUBLIC_STATUSES },
      createdAt: { $gte: start },
    })
      .sort({ createdAt: -1 })
      .lean();

    res.status(200).json({ success: true, data: await attachItems(orders) });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

void ACTIVE_STATUSES;
