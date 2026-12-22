import { Request, Response } from 'express';
import mongoose from 'mongoose';
import Order, { OrderStatus, PaymentStatus } from '../models/Order';
import OrderItem from '../models/OrderItem';
import Notification, { NotificationType } from '../models/Notification';
import { accessibleBranchIds } from '../middlewares/authMiddleware';
import { createNotification } from '../utils/notification';
import { broadcastToAdmin } from './sseController';
import { markOrderExpired } from '../services/orderLifecycle';

const branchFilter = async (req: Request): Promise<Record<string, unknown>> => {
  if (req.branchId) return { branchId: req.branchId };
  return { branchId: { $in: await accessibleBranchIds(req.user!) } };
};

const attachItems = async (orders: any[]) => {
  const ids = orders.map((o) => o._id);
  const items = await OrderItem.find({ orderId: { $in: ids } }).lean();
  const byOrder = new Map<string, any[]>();
  for (const item of items) {
    const key = String(item.orderId);
    if (!byOrder.has(key)) byOrder.set(key, []);
    byOrder.get(key)!.push(item);
  }
  return orders.map((order) => ({ ...order, id: order._id, items: byOrder.get(String(order._id)) || [] }));
};

const loadOrder = async (req: Request) => {
  const order = await Order.findOne({
    _id: req.params.orderId,
    ...(await branchFilter(req)),
  });
  return order;
};

// @desc    Payment review queue + unpaid orders awaiting payment
// @route   GET /api/admin/payments
// @access  Private
export const getPayments = async (req: Request, res: Response) => {
  try {
    const scope = await branchFilter(req);

    const [queue, awaiting] = await Promise.all([
      Order.find({
        ...scope,
        paymentStatus: {
          $in: [PaymentStatus.SUBMITTED, PaymentStatus.VERIFYING, PaymentStatus.NEEDS_REVIEW, PaymentStatus.FAILED],
        },
        status: { $nin: [OrderStatus.CANCELLED, OrderStatus.COMPLETED] },
      })
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
      Order.find({
        ...scope,
        status: { $in: [OrderStatus.AWAITING_PAYMENT, OrderStatus.EXPIRED] },
      })
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
    ]);

    res.status(200).json({
      success: true,
      data: {
        queue: await attachItems(queue),
        awaiting: await attachItems(awaiting),
      },
    });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Manually approve a payment (owner or branch admin) — audited
// @route   POST /api/admin/payments/:orderId/approve
// @access  Private
export const approvePayment = async (req: Request, res: Response) => {
  try {
    const order = await loadOrder(req);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
    if (order.paymentStatus === PaymentStatus.PAID || order.status === OrderStatus.COMPLETED) {
      return res.status(409).json({ success: false, message: 'This order is already paid' });
    }
    if (order.status === OrderStatus.CANCELLED) {
      return res.status(409).json({ success: false, message: 'This order was cancelled' });
    }
    if (order.status === OrderStatus.EXPIRED) {
      return res.status(409).json({
        success: false,
        message: 'This order has expired and can no longer be paid',
        code: 'ORDER_EXPIRED',
      });
    }
    // Expired unpaid orders must never be marked paid. Persist the transition
    // so the customer sees EXPIRED on their tracking page immediately.
    if (markOrderExpired(order)) {
      await order.save();
      return res.status(409).json({
        success: false,
        message: 'This order has expired and can no longer be paid',
        code: 'ORDER_EXPIRED',
      });
    }

    const note = typeof req.body.note === 'string' ? req.body.note.slice(0, 300) : undefined;

    order.status = OrderStatus.PAID;
    order.paymentStatus = PaymentStatus.PAID;
    order.paidAt = new Date();
    if (typeof req.body.reference === 'string' && req.body.reference.trim()) {
      order.paymentReference = req.body.reference.trim().slice(0, 120);
    }
    if (typeof req.body.account === 'string' && req.body.account.trim()) {
      order.paymentAccount = req.body.account.trim().slice(0, 120);
    }
    order.reviewedBy = req.user?._id as mongoose.Types.ObjectId;
    order.reviewedAt = new Date();
    order.reviewNote = note;
    order.statusHistory.push({
      status: OrderStatus.PAID,
      at: new Date(),
      by: req.user?._id as mongoose.Types.ObjectId,
      note: note ? `Payment approved manually: ${note}` : 'Payment approved manually',
    });
    await order.save();

    await createNotification({
      branchId: order.branchId,
      type: NotificationType.ORDER_PAID,
      title: 'Order paid',
      message: `Order ${order.orderNumber} was marked paid`,
      data: { orderId: order._id, orderNumber: order.orderNumber },
    });
    broadcastToAdmin(String(order.branchId), 'order-paid', {
      orderId: order._id,
      orderNumber: order.orderNumber,
    });

    res.status(200).json({ success: true, data: order });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Manually reject a payment — note required, audited
// @route   POST /api/admin/payments/:orderId/reject
// @access  Private
export const rejectPayment = async (req: Request, res: Response) => {
  try {
    const note = typeof req.body.note === 'string' ? req.body.note.trim().slice(0, 300) : '';
    if (!note) {
      return res.status(400).json({ success: false, message: 'A rejection reason is required' });
    }

    const order = await loadOrder(req);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
    if (order.paymentStatus === PaymentStatus.PAID) {
      return res.status(409).json({ success: false, message: 'A paid order cannot be rejected — refund it instead' });
    }

    order.paymentStatus = PaymentStatus.FAILED;
    order.reviewedBy = req.user?._id as mongoose.Types.ObjectId;
    order.reviewedAt = new Date();
    order.reviewNote = note;
    order.statusHistory.push({
      status: order.status,
      at: new Date(),
      by: req.user?._id as mongoose.Types.ObjectId,
      note: `Payment rejected: ${note}`,
    });
    await order.save();

    await createNotification({
      branchId: order.branchId,
      type: NotificationType.PAYMENT_FAILED,
      title: 'Payment rejected',
      message: `Payment for order ${order.orderNumber} was rejected`,
      data: { orderId: order._id, orderNumber: order.orderNumber, note },
    });

    res.status(200).json({ success: true, data: order });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Record a refund (money is returned manually; status is audited)
// @route   POST /api/admin/payments/:orderId/refund
// @access  Private
export const refundPayment = async (req: Request, res: Response) => {
  try {
    const note = typeof req.body.note === 'string' ? req.body.note.trim().slice(0, 300) : '';
    if (!note) {
      return res.status(400).json({ success: false, message: 'A refund note is required' });
    }

    const order = await loadOrder(req);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
    if (order.paymentStatus !== PaymentStatus.PAID) {
      return res.status(409).json({ success: false, message: 'Only a paid order can be refunded' });
    }

    order.paymentStatus = PaymentStatus.REFUNDED;
    order.status = OrderStatus.CANCELLED;
    order.cancelledAt = new Date();
    order.cancelReason = `Refunded: ${note}`;
    order.reviewedBy = req.user?._id as mongoose.Types.ObjectId;
    order.reviewedAt = new Date();
    order.reviewNote = note;
    order.statusHistory.push({
      status: OrderStatus.CANCELLED,
      at: new Date(),
      by: req.user?._id as mongoose.Types.ObjectId,
      note: `Refunded: ${note}`,
    });
    await order.save();

    await createNotification({
      branchId: order.branchId,
      type: NotificationType.ORDER_CANCELLED,
      title: 'Order refunded',
      message: `Order ${order.orderNumber} was refunded`,
      data: { orderId: order._id, orderNumber: order.orderNumber },
    });

    res.status(200).json({ success: true, data: order });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

void Notification;
