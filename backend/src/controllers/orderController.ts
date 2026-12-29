import { Request, Response } from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import Order, {
  CancelRequestStatus,
  OrderStatus,
  OrderType,
  PaymentStatus,
} from '../models/Order';
import OrderItem from '../models/OrderItem';
import Food from '../models/Food';
import Branch from '../models/Branch';
import Table from '../models/Table';
import PaymentAttempt from '../models/PaymentAttempt';
import { accessibleBranchIds } from '../middlewares/authMiddleware';
import { env } from '../config/env';
import {
  getLocalDayBounds,
  getLocalDayStart,
  isValidDateKey,
  shiftDateKey,
} from '../utils/time';
import { createNotification } from '../utils/notification';
import { NotificationType } from '../models/Notification';
import { escapeRegex } from '../utils/regex';
import { normalizePhone } from '../services/verify/references';
import { priceOrder, PricingError } from '../services/pricing';
import { hashToken } from '../services/tokens';
import { markOrderExpired } from '../services/orderLifecycle';
import {
  applyOrderStatusTransition,
  OrderTransitionError,
  PUBLIC_STATUSES,
} from '../services/orderTransitions';
import {
  loadLatestAttempt,
  resolveReviewerNames,
  serializePublicOrder,
} from '../services/orderView';
import {
  canRequestCancellation,
  canSelfCancelImmediately,
  cancelRequestStatusOf,
  isCancelRequestPending,
} from '../services/cancelRequest';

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
    cancelRequestStatus: cancelRequestStatusOf(order as any),
    items: byOrder.get(String(order._id)) || [],
  }));
};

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
  const [items, latestAttempt] = await Promise.all([
    loadItemsForResponse(order._id),
    loadLatestAttempt(order._id),
  ]);
  return res.status(statusCode).json({
    success: true,
    data: serializePublicOrder(order, items, branch, latestAttempt),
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

    // Defensive normalization (Zod already trims/transforms these fields).
    const normalizedCustomerPhone = normalizePhone(customerPhone);
    const normalizedDeliveryAddress = deliveryAddress
      ? {
          ...deliveryAddress,
          line1: String(deliveryAddress.line1 || '').trim().slice(0, 300),
          landmark:
            typeof deliveryAddress.landmark === 'string' && deliveryAddress.landmark.trim()
              ? deliveryAddress.landmark.trim().slice(0, 200)
              : undefined,
          phone: normalizePhone(deliveryAddress.phone),
        }
      : undefined;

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
      if (!normalizedDeliveryAddress?.line1) {
        return res.status(400).json({
          success: false,
          message: 'A delivery address is required',
        });
      }
      if (!normalizedDeliveryAddress.phone && !normalizedCustomerPhone) {
        return res.status(400).json({
          success: false,
          message: 'A phone number is required for delivery orders',
        });
      }
    }

    // QR dine-in orders can omit a phone; every other order needs one.
    if (
      !normalizedCustomerPhone &&
      (orderType === OrderType.PICKUP ||
        (orderType === OrderType.DINE_IN && !tableToken))
    ) {
      return res.status(400).json({
        success: false,
        message: 'A phone number is required for this order',
      });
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
          customerPhone: normalizedCustomerPhone,
          deliveryAddress:
            orderType === OrderType.DELIVERY ? normalizedDeliveryAddress : undefined,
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
              code: 'ORDER_CREATED',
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
        nameOm: item.nameOm,
        basePrice: item.basePrice,
        optionsPrice: item.optionsPrice,
        selectedOptions: item.selectedOptions,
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

    const [items, branch, latestAttempt] = await Promise.all([
      OrderItem.find({ orderId: order._id }).lean(),
      Branch.findById(order.branchId).lean(),
      loadLatestAttempt(order._id),
    ]);

    res.status(200).json({
      success: true,
      data: serializePublicOrder(order.toObject(), items, branch, latestAttempt),
    });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Customer requests cancellation of an unpaid or paid order
// @route   POST /api/public/orders/:token/cancel-request (legacy alias: POST /api/orders/:token/cancel-request)
// @access  Public (token-scoped)
export const requestCancelPublicOrder = async (req: Request, res: Response) => {
  try {
    const order = await Order.findOne({ publicToken: req.params.token });
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    // Lazily reflect expiry before deciding whether a request is allowed.
    if (markOrderExpired(order)) {
      await order.save();
    }

    const branch = await Branch.findById(order.branchId).lean();
    const requestStatus = cancelRequestStatusOf(order);

    // Idempotent: a repeated request while pending returns the current order
    // without creating a second audit notification.
    if (requestStatus === CancelRequestStatus.PENDING) {
      return sendPublicOrder(res, order, branch);
    }

    if (requestStatus === CancelRequestStatus.DECLINED) {
      return res.status(409).json({
        success: false,
        message:
          'The branch declined this cancellation request. Please contact the branch.',
        code: 'CANCEL_REQUEST_DECLINED',
      });
    }

    if (!canRequestCancellation(order)) {
      return res.status(409).json({
        success: false,
        message:
          'This order can no longer be cancelled online. Please contact the branch.',
        code: 'CANCEL_REQUEST_NOT_ALLOWED',
      });
    }

    const note =
      typeof req.body?.note === 'string' && req.body.note.trim()
        ? req.body.note.trim().slice(0, 300)
        : undefined;
    const now = new Date();

    order.cancelRequestedAt = now;
    order.cancelRequestNote = note;
    order.cancelRequestResolvedBy = undefined;
    order.cancelRequestDecisionNote = undefined;

    // Unpaid orders with no payment under review have no money to review or
    // refund, so they can be cancelled immediately by the customer.
    if (canSelfCancelImmediately(order)) {
      order.status = OrderStatus.CANCELLED;
      order.cancelledAt = now;
      order.cancelReason = 'Cancelled by customer';
      order.cancelRequestStatus = CancelRequestStatus.APPROVED;
      order.cancelRequestResolvedAt = now;
      order.statusHistory = order.statusHistory || [];
      order.statusHistory.push({
        status: OrderStatus.CANCELLED,
        at: now,
        note: 'Cancelled by customer',
        code: 'CUSTOMER_CANCELLED',
      });
      await order.save();

      try {
        await createNotification({
          branchId: order.branchId,
          type: NotificationType.ORDER_CANCELLED,
          title: 'Order cancelled by customer',
          message: `Order ${order.orderNumber} was cancelled by the customer${note ? `: ${note}` : ''}`,
          data: {
            orderId: order._id,
            orderNumber: order.orderNumber,
            status: order.status,
            reason: note,
            cancelRequestNote: note,
            source: 'customer',
          },
        });
      } catch (error) {
        console.error('[order] Customer cancellation notification failed:', error);
      }

      return sendPublicOrder(res, order, branch);
    }

    order.cancelRequestStatus = CancelRequestStatus.PENDING;
    order.cancelRequestResolvedAt = undefined;
    await order.save();

    try {
      await createNotification({
        branchId: order.branchId,
        type: NotificationType.ORDER_CANCEL_REQUESTED,
        title: 'Customer requested cancellation',
        message: `Order ${order.orderNumber} cancellation requested${note ? `: ${note}` : ''}`,
        data: {
          orderId: order._id,
          orderNumber: order.orderNumber,
          status: order.status,
          reason: note,
          cancelRequestNote: note,
          source: 'customer',
        },
      });
    } catch (error) {
      console.error('[order] Cancel request notification failed:', error);
    }

    return sendPublicOrder(res, order, branch);
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Customer withdraws a pending cancellation request
// @route   POST /api/public/orders/:token/cancel-request/withdraw
// @access  Public (token-scoped)
export const withdrawCancelPublicOrder = async (req: Request, res: Response) => {
  try {
    const order = await Order.findOne({ publicToken: req.params.token });
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    if (markOrderExpired(order)) {
      await order.save();
    }

    const branch = await Branch.findById(order.branchId).lean();

    if (!isCancelRequestPending(order)) {
      return res.status(409).json({
        success: false,
        message: 'There is no pending cancellation request to withdraw.',
        code: 'NO_PENDING_CANCEL_REQUEST',
      });
    }

    order.cancelRequestStatus = CancelRequestStatus.WITHDRAWN;
    order.cancelRequestResolvedAt = new Date();
    order.cancelRequestResolvedBy = undefined;
    await order.save();

    return sendPublicOrder(res, order, branch);
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

const findOrderForCancelRequest = async (req: Request) => {
  if (!isValidId(req.params.id)) return null;
  return Order.findOne({
    _id: req.params.id,
    ...(await branchFilter(req)),
    // Unpaid orders normally never appear on the board, but staff may open
    // one from a customer cancellation-request notification.
    status: { $in: [...PUBLIC_STATUSES, OrderStatus.AWAITING_PAYMENT] },
  });
};

const decisionNoteOf = (req: Request): string | undefined =>
  typeof req.body?.note === 'string' && req.body.note.trim()
    ? req.body.note.trim().slice(0, 300)
    : undefined;

// @desc    Staff approves a pending customer cancellation request
// @route   POST /api/admin/orders/:id/cancel-request/approve
// @access  Private
export const approveCancelRequest = async (req: Request, res: Response) => {
  try {
    const order = await findOrderForCancelRequest(req);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
    if (!isCancelRequestPending(order)) {
      return res.status(409).json({
        success: false,
        message: 'There is no pending cancellation request for this order.',
        code: 'NO_PENDING_CANCEL_REQUEST',
      });
    }
    if (
      order.status === OrderStatus.CANCELLED ||
      order.status === OrderStatus.COMPLETED
    ) {
      return res.status(409).json({
        success: false,
        message: 'This order can no longer be cancelled',
        code: 'CANCEL_REQUEST_NOT_ALLOWED',
      });
    }

    const now = new Date();
    const decisionNote = decisionNoteOf(req);
    const reason =
      decisionNote ||
      (order.cancelRequestNote
        ? `Customer requested cancellation: ${order.cancelRequestNote}`.slice(0, 300)
        : 'Customer requested cancellation');

    order.status = OrderStatus.CANCELLED;
    order.cancelledAt = now;
    order.cancelReason = reason;
    order.cancelRequestStatus = CancelRequestStatus.APPROVED;
    order.cancelRequestResolvedAt = now;
    order.cancelRequestResolvedBy = req.user?._id as mongoose.Types.ObjectId;
    order.cancelRequestDecisionNote = decisionNote;
    order.statusHistory = order.statusHistory || [];
    order.statusHistory.push({
      status: OrderStatus.CANCELLED,
      at: now,
      by: req.user?._id as mongoose.Types.ObjectId,
      note: reason,
      code: 'CANCEL_REQUEST_APPROVED',
    });
    await order.save();

    try {
      await createNotification({
        branchId: order.branchId,
        type: NotificationType.ORDER_CANCELLED,
        title: 'Order cancelled',
        message: `Order ${order.orderNumber} was cancelled`,
        data: {
          orderId: order._id,
          orderNumber: order.orderNumber,
          reason: order.cancelReason,
          source: 'admin',
        },
      });
    } catch (error) {
      console.error('[order] Cancel approval notification failed:', error);
    }

    res.status(200).json({ success: true, data: order });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Staff declines a pending customer cancellation request
// @route   POST /api/admin/orders/:id/cancel-request/decline
// @access  Private
export const declineCancelRequest = async (req: Request, res: Response) => {
  try {
    const order = await findOrderForCancelRequest(req);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
    if (!isCancelRequestPending(order)) {
      return res.status(409).json({
        success: false,
        message: 'There is no pending cancellation request for this order.',
        code: 'NO_PENDING_CANCEL_REQUEST',
      });
    }

    const now = new Date();
    order.cancelRequestStatus = CancelRequestStatus.DECLINED;
    order.cancelRequestResolvedAt = now;
    order.cancelRequestResolvedBy = req.user?._id as mongoose.Types.ObjectId;
    order.cancelRequestDecisionNote = decisionNoteOf(req);
    await order.save();

    res.status(200).json({ success: true, data: order });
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

    const paymentStatus =
      typeof req.query.paymentStatus === 'string' && req.query.paymentStatus.trim()
        ? req.query.paymentStatus.trim()
        : undefined;
    if (
      paymentStatus &&
      !Object.values(PaymentStatus).includes(paymentStatus as PaymentStatus)
    ) {
      return res.status(400).json({
        success: false,
        message: `Invalid payment status: ${paymentStatus}`,
      });
    }

    const fromKey =
      typeof req.query.from === 'string' && req.query.from.trim()
        ? req.query.from.trim()
        : undefined;
    const toKey =
      typeof req.query.to === 'string' && req.query.to.trim()
        ? req.query.to.trim()
        : undefined;
    if (fromKey && !isValidDateKey(fromKey)) {
      return res
        .status(400)
        .json({ success: false, message: 'Invalid "from" date — expected YYYY-MM-DD' });
    }
    if (toKey && !isValidDateKey(toKey)) {
      return res
        .status(400)
        .json({ success: false, message: 'Invalid "to" date — expected YYYY-MM-DD' });
    }
    if (fromKey && toKey && fromKey > toKey) {
      return res.status(400).json({
        success: false,
        message: 'The start date must be on or before the end date',
      });
    }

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
    if (paymentStatus) filter.paymentStatus = paymentStatus;
    if (req.query.orderType) filter.orderType = req.query.orderType;

    if (fromKey || toKey) {
      const createdAt: Record<string, Date> = {};
      if (fromKey) {
        createdAt.$gte = getLocalDayStart(fromKey, env.ORDER_TIMEZONE);
      }
      if (toKey) {
        createdAt.$lt = getLocalDayStart(
          shiftDateKey(toKey, 1),
          env.ORDER_TIMEZONE
        );
      }
      filter.createdAt = createdAt;
    }

    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const search = escapeRegex(req.query.search.trim().slice(0, 100));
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
    }).lean();
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const [items, attempts] = await Promise.all([
      OrderItem.find({ orderId: order._id }).lean(),
      PaymentAttempt.find({ orderId: order._id })
        .sort({ createdAt: -1 })
        .lean(),
    ]);
    const names = await resolveReviewerNames([
      (order as any).reviewedBy,
      ...(attempts as any[]).map((attempt) => attempt.reviewedBy),
    ]);
    const paymentAttempts = (attempts as any[]).map((attempt) => ({
      ...attempt,
      id: attempt._id,
      reviewedByName: attempt.reviewedBy
        ? names.get(String(attempt.reviewedBy)) || undefined
        : undefined,
    }));
    res.status(200).json({
      success: true,
      data: {
        ...order,
        id: order._id,
        cancelRequestStatus: cancelRequestStatusOf(order as any),
        reviewedByName: (order as any).reviewedBy
          ? names.get(String((order as any).reviewedBy)) || undefined
          : undefined,
        items: (items as any[]).map((item) => ({ ...item, id: item._id })),
        paymentAttempts,
        latestAttempt: paymentAttempts[0] ?? null,
      },
    });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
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

    try {
      await applyOrderStatusTransition(order, nextStatus, {
        actorId: req.user?._id as mongoose.Types.ObjectId,
        note: typeof req.body.note === 'string' ? req.body.note : undefined,
        source: 'admin',
      });
    } catch (error) {
      if (error instanceof OrderTransitionError) {
        return res.status(error.status).json({
          success: false,
          message: error.message,
          code: error.code,
        });
      }
      throw error;
    }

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
      // Unpaid orders normally never appear on the board, but staff may open
      // one from a customer cancellation-request notification and cancel it.
      status: { $in: [...PUBLIC_STATUSES, OrderStatus.AWAITING_PAYMENT] },
    });
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    if (order.status === OrderStatus.CANCELLED || order.status === OrderStatus.COMPLETED) {
      return res.status(409).json({ success: false, message: 'This order can no longer be cancelled' });
    }

    const now = new Date();
    order.status = OrderStatus.CANCELLED;
    order.cancelledAt = now;
    order.cancelReason =
      typeof req.body.reason === 'string' ? req.body.reason.slice(0, 300) : 'Cancelled by staff';
    if (isCancelRequestPending(order)) {
      order.cancelRequestStatus = CancelRequestStatus.APPROVED;
      order.cancelRequestResolvedAt = now;
      order.cancelRequestResolvedBy = req.user?._id as mongoose.Types.ObjectId;
    }
    order.statusHistory = order.statusHistory || [];
    order.statusHistory.push({
      status: OrderStatus.CANCELLED,
      at: now,
      by: req.user?._id as mongoose.Types.ObjectId,
      note: order.cancelReason,
      code: 'STAFF_CANCELLED',
    });
    await order.save();

    await createNotification({
      branchId: order.branchId,
      type: NotificationType.ORDER_CANCELLED,
      title: 'Order cancelled',
      message: `Order ${order.orderNumber} was cancelled`,
      data: {
        orderId: order._id,
        orderNumber: order.orderNumber,
        reason: order.cancelReason,
      },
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
    const { start, end } = getLocalDayBounds(new Date(), env.ORDER_TIMEZONE);

    const orders = await Order.find({
      ...(await branchFilter(req)),
      status: { $in: PUBLIC_STATUSES },
      createdAt: { $gte: start, $lt: end },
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
      code: 'PAYMENT_CONFIRMED',
    });
    await order.save();

    await createNotification({
      branchId: order.branchId,
      type: NotificationType.ORDER_PAID,
      title: 'Order paid',
      message: `Order ${order.orderNumber} was marked paid (dev)`,
      data: { orderId: order._id, orderNumber: order.orderNumber },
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
