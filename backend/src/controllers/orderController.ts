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
import { priceOrder, PricingError } from '../services/pricing';
import { hashToken } from '../services/tokens';
import { markOrderExpired } from '../services/orderLifecycle';

/**
 * Statuses visible to staff on the kitchen/order board. Unpaid orders
 * (AWAITING_PAYMENT, EXPIRED) are deliberately excluded everywhere here.
 */
const PUBLIC_STATUSES = [
  OrderStatus.PAID,
  OrderStatus.PREPARING,
  OrderStatus.READY,
  OrderStatus.OUT_FOR_DELIVERY,
  OrderStatus.COMPLETED,
  OrderStatus.CANCELLED,
];

const branchFilter = async (req: Request): Promise<Record<string, unknown>> => {
  if (req.branchId) return { branchId: req.branchId };
  return { branchId: { $in: await accessibleBranchIds(req.user!) } };
};

const isValidId = (value: unknown): boolean =>
  typeof value === 'string' && mongoose.Types.ObjectId.isValid(value);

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
    slug: branch?.slug,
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

const findBranchForPublic = async (input: {
  branchId?: string;
  branchSlug?: string;
}) => {
  const query: Record<string, unknown> = { isActive: true };
  if (input.branchId) {
    if (!isValidId(String(input.branchId))) return null;
    query._id = input.branchId;
  } else if (input.branchSlug) {
    query.slug = String(input.branchSlug).toLowerCase();
  } else {
    return null;
  }
  return Branch.findOne(query);
};

const priceItemsForBranch = async (
  branch: any,
  items: any[],
  orderType: OrderType,
  deliveryZoneName?: string
) => {
  const foodIds = [...new Set((items || []).map((item: any) => item.foodId))];
  const foods = await Food.find({ _id: { $in: foodIds } }).lean();
  return priceOrder({
    branch: branch as any,
    foods: foods as any,
    items: items || [],
    orderType,
    deliveryZoneName,
  });
};

const resolveTableForOrder = async (
  branchId: mongoose.Types.ObjectId,
  input: { tableToken?: string; tableId?: string; tableNumber?: number }
): Promise<{ table?: any; error?: string }> => {
  if (input.tableToken) {
    const table = await Table.findOne({
      branchId,
      isActive: true,
      tokenHash: hashToken(input.tableToken),
    });
    if (!table) {
      return { error: 'This table QR code is invalid or has been rotated' };
    }
    return { table };
  }

  if (input.tableId) {
    if (!isValidId(String(input.tableId))) {
      return { error: 'That table was not found for this branch' };
    }
    const table = await Table.findOne({
      _id: input.tableId,
      branchId,
      isActive: true,
    });
    if (!table) {
      return { error: 'That table was not found for this branch' };
    }
    return { table };
  }

  if (input.tableNumber) {
    const table = await Table.findOne({
      branchId,
      isActive: true,
      tableNumber: Number(input.tableNumber),
    });
    if (!table) {
      return { error: 'That table was not found for this branch' };
    }
    return { table };
  }

  return { error: 'Table number is required for dine-in orders' };
};

/** Items are inserted right after the order; wait briefly for concurrent retries. */
const loadItemsForResponse = async (orderId: unknown) => {
  let items = await OrderItem.find({ orderId }).lean();
  if (items.length === 0) {
    for (let attempt = 0; attempt < 5 && items.length === 0; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 40));
      items = await OrderItem.find({ orderId }).lean();
    }
  }
  return items;
};

const sendPublicOrder = async (
  res: Response,
  orderDoc: any,
  branch: any,
  statusCode = 200
) => {
  const order = typeof orderDoc.toObject === 'function' ? orderDoc.toObject() : orderDoc;
  const items = await loadItemsForResponse(order._id);
  return res.status(statusCode).json({
    success: true,
    data: sanitizePublicOrder(order, items, branch),
  });
};

const respondPricingError = (res: Response, error: PricingError) =>
  res.status(error.status).json({
    success: false,
    message: error.message,
    code: error.code,
  });

// ─── Public: quote (server-owned totals) ─────────────────────────────────────

// @desc    Quote an order using the same pricing engine as order creation
// @route   POST /api/public/orders/quote
// @access  Public
export const quotePublicOrder = async (req: Request, res: Response) => {
  try {
    const {
      branchId,
      branchSlug,
      orderType = OrderType.DINE_IN,
      deliveryZoneName,
      items,
    } = req.body;

    const branch = await findBranchForPublic({ branchId, branchSlug });
    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found' });
    }

    let pricing;
    try {
      pricing = await priceItemsForBranch(branch, items, orderType, deliveryZoneName);
    } catch (error) {
      if (error instanceof PricingError) return respondPricingError(res, error);
      throw error;
    }

    res.status(200).json({
      success: true,
      data: {
        subtotal: pricing.subtotal,
        vat: pricing.vat,
        net: pricing.net,
        deliveryFee: pricing.deliveryFee,
        total: pricing.total,
        zoneName: pricing.zoneName,
        taxRate: pricing.taxRate,
        itemCount: pricing.items.reduce((sum, item) => sum + item.quantity, 0),
      },
    });
  } catch (error) {
    console.error('Quote public order error:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// ─── Public: create an order (pay-first) ─────────────────────────────────────

// @desc    Create a customer order in AWAITING_PAYMENT (idempotent by clientRequestId)
// @route   POST /api/public/orders (legacy alias: POST /api/orders)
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
      tableToken,
      deliveryAddress,
      deliveryZoneName,
      items,
      notes,
      clientRequestId,
    } = req.body;

    const branch = await findBranchForPublic({ branchId, branchSlug });
    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found' });
    }

    // Idempotent replay: a retry of the same checkout returns the same order,
    // even if the branch just closed in the meantime.
    if (clientRequestId) {
      const existing = await Order.findOne({
        branchId: branch._id,
        clientRequestId: String(clientRequestId).trim(),
      });
      if (existing) {
        return sendPublicOrder(res, existing, branch, 200);
      }
    }

    if (!branch.isOpen || !branch.isAcceptingOrders) {
      return res.status(409).json({
        success: false,
        message: 'This branch is not accepting orders right now',
      });
    }

    // Resolve + validate table for dine-in orders.
    let resolvedTableId: mongoose.Types.ObjectId | undefined;
    let resolvedTableNumber: number | undefined;

    if (orderType === OrderType.DINE_IN) {
      const { table, error } = await resolveTableForOrder(branch._id as any, {
        tableToken,
        tableId,
        tableNumber,
      });
      if (!table) {
        return res.status(400).json({ success: false, message: error });
      }
      resolvedTableId = table._id as mongoose.Types.ObjectId;
      resolvedTableNumber = table.tableNumber;
    }

    // Delivery address validation; zone/fee/min-order are checked by pricing.
    if (orderType === OrderType.DELIVERY) {
      if (!branch.deliveryEnabled) {
        return res.status(409).json({
          success: false,
          message: 'Delivery is not available at this branch',
        });
      }
      if (!deliveryAddress?.line1) {
        return res.status(400).json({
          success: false,
          message: 'A delivery address is required',
        });
      }
      if (!deliveryAddress?.phone && !customerPhone) {
        return res.status(400).json({
          success: false,
          message: 'A phone number is required for delivery orders',
        });
      }
    }

    // Price from the database — never trust client prices.
    let pricing;
    try {
      pricing = await priceItemsForBranch(branch, items, orderType, deliveryZoneName);
    } catch (error) {
      if (error instanceof PricingError) return respondPricingError(res, error);
      throw error;
    }

    const { subtotal, vat, deliveryFee, total, zoneName } = pricing;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + env.ORDER_EXPIRY_MINUTES * 60 * 1000);
    const normalizedRequestId =
      typeof clientRequestId === 'string' && clientRequestId.trim()
        ? clientRequestId.trim()
        : undefined;

    let order: any = null;
    for (let attempt = 0; attempt < 5 && !order; attempt++) {
      try {
        order = await Order.create({
          branchId: branch._id,
          orderNumber: makeOrderNumber(),
          publicToken: crypto.randomBytes(20).toString('hex'),
          clientRequestId: normalizedRequestId,
          orderType,
          tableId: resolvedTableId,
          tableNumber: resolvedTableNumber,
          customerName: String(customerName).trim().slice(0, 120),
          customerPhone: customerPhone
            ? String(customerPhone).trim().slice(0, 30)
            : undefined,
          deliveryAddress: orderType === OrderType.DELIVERY ? deliveryAddress : undefined,
          deliveryZoneName: zoneName,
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
        // Concurrent retry with the same idempotency key: return the winner.
        if (
          normalizedRequestId &&
          (error?.keyPattern?.clientRequestId || error?.keyValue?.clientRequestId)
        ) {
          const existing = await Order.findOne({
            branchId: branch._id,
            clientRequestId: normalizedRequestId,
          });
          if (existing) {
            return sendPublicOrder(res, existing, branch, 200);
          }
        }
        // Otherwise it was an orderNumber/publicToken collision — retry.
      }
    }

    if (!order) {
      return res.status(500).json({
        success: false,
        message: 'Could not create the order, please try again',
      });
    }

    await OrderItem.insertMany(
      pricing.items.map((item) => ({
        orderId: order._id,
        foodId: item.foodId,
        name: item.name,
        nameAm: item.nameAm,
        unitPrice: item.unitPrice,
        quantity: item.quantity,
        subtotal: item.subtotal,
        notes: item.notes,
      }))
    );

    return sendPublicOrder(res, order, branch, 201);
  } catch (error: any) {
    if (error instanceof PricingError) return respondPricingError(res, error);
    console.error('Create public order error:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Customer order status by public token
// @route   GET /api/public/orders/:token (legacy alias: GET /api/orders/:token)
// @access  Public
export const getPublicOrder = async (req: Request, res: Response) => {
  try {
    const order = await Order.findOne({ publicToken: req.params.token });
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    // Lazily reflect expiry even before the background sweep runs.
    if (markOrderExpired(order)) {
      await order.save();
    }

    const [items, branch] = await Promise.all([
      OrderItem.find({ orderId: order._id }).lean(),
      Branch.findById(order.branchId).lean(),
    ]);

    res.status(200).json({
      success: true,
      data: sanitizePublicOrder(order.toObject(), items, branch),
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

// @desc    Get one paid order with items (unpaid orders are never exposed)
// @route   GET /api/admin/orders/:id
// @access  Private
export const getOrder = async (req: Request, res: Response) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
    const order = await Order.findOne({
      _id: req.params.id,
      ...(await branchFilter(req)),
      status: { $in: PUBLIC_STATUSES },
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
    if (!isValidId(req.params.id)) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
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

// @desc    Cancel a paid order from the order board
// @route   POST /api/admin/orders/:id/cancel
// @access  Private
export const cancelOrder = async (req: Request, res: Response) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
    const order = await Order.findOne({
      _id: req.params.id,
      ...(await branchFilter(req)),
      status: { $in: PUBLIC_STATUSES },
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

    broadcastToAdmin(String(order.branchId), 'order-updated', {
      orderId: order._id,
      status: order.status,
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

// @desc    Dev-only: mark an unpaid, non-expired order as paid to test the kitchen flow
// @route   POST /api/admin/orders/:id/mark-paid
// @access  Private (disabled in production)
export const devMarkOrderPaid = async (req: Request, res: Response) => {
  if (env.NODE_ENV === 'production') {
    return res.status(404).json({ success: false, message: 'Route not found' });
  }
  try {
    if (!isValidId(req.params.id)) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
    const order = await Order.findOne({
      _id: req.params.id,
      ...(await branchFilter(req)),
    });
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    if (order.paymentStatus === PaymentStatus.PAID && order.status !== OrderStatus.AWAITING_PAYMENT) {
      const items = await OrderItem.find({ orderId: order._id }).lean();
      return res.status(200).json({
        success: true,
        data: { ...order.toObject(), id: order._id, items },
      });
    }

    if (order.status === OrderStatus.EXPIRED) {
      return res.status(409).json({
        success: false,
        message: 'This order has expired and can no longer be paid',
        code: 'ORDER_EXPIRED',
      });
    }

    if (markOrderExpired(order)) {
      await order.save();
      return res.status(409).json({
        success: false,
        message: 'This order has expired and can no longer be paid',
        code: 'ORDER_EXPIRED',
      });
    }

    if (order.status !== OrderStatus.AWAITING_PAYMENT) {
      return res.status(409).json({
        success: false,
        message: `Cannot mark an order as paid from status ${order.status}`,
      });
    }

    const now = new Date();
    order.status = OrderStatus.PAID;
    order.paymentStatus = PaymentStatus.PAID;
    order.paidAt = now;
    order.reviewedBy = req.user?._id as mongoose.Types.ObjectId;
    order.reviewedAt = now;
    order.reviewNote = 'Marked paid (development)';
    order.statusHistory.push({
      status: OrderStatus.PAID,
      at: now,
      by: req.user?._id as mongoose.Types.ObjectId,
      note: 'Marked paid (development)',
    });
    await order.save();

    await createNotification({
      branchId: order.branchId,
      type: NotificationType.ORDER_PAID,
      title: 'Order paid',
      message: `Order ${order.orderNumber} was marked paid (dev)`,
      data: { orderId: order._id, orderNumber: order.orderNumber },
    });
    broadcastToAdmin(String(order.branchId), 'order-paid', {
      orderId: order._id,
      orderNumber: order.orderNumber,
    });

    const items = await OrderItem.find({ orderId: order._id }).lean();
    res.status(200).json({
      success: true,
      data: { ...order.toObject(), id: order._id, items },
    });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
