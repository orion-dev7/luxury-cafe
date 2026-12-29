import mongoose from 'mongoose';
import { OrderStatus } from '../models/Order';
import { NotificationType } from '../models/Notification';
import { createNotification } from '../utils/notification';

/** Statuses visible to staff on the order board (unpaid orders excluded). */
export const PUBLIC_STATUSES = [
  OrderStatus.PAID,
  OrderStatus.PREPARING,
  OrderStatus.READY,
  OrderStatus.OUT_FOR_DELIVERY,
  OrderStatus.COMPLETED,
  OrderStatus.CANCELLED,
];

export const ALLOWED_TRANSITIONS: Record<string, OrderStatus[]> = {
  [OrderStatus.PAID]: [OrderStatus.PREPARING, OrderStatus.CANCELLED],
  [OrderStatus.PREPARING]: [OrderStatus.READY, OrderStatus.CANCELLED],
  [OrderStatus.READY]: [OrderStatus.COMPLETED, OrderStatus.OUT_FOR_DELIVERY, OrderStatus.CANCELLED],
  [OrderStatus.OUT_FOR_DELIVERY]: [OrderStatus.COMPLETED, OrderStatus.CANCELLED],
};

const STATUS_HISTORY_CODE: Partial<Record<OrderStatus, string>> = {
  [OrderStatus.PREPARING]: 'ORDER_PREPARING',
  [OrderStatus.READY]: 'ORDER_READY',
  [OrderStatus.OUT_FOR_DELIVERY]: 'ORDER_OUT_FOR_DELIVERY',
  [OrderStatus.COMPLETED]: 'ORDER_COMPLETED',
};

export class OrderTransitionError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 409, code = 'INVALID_TRANSITION') {
    super(message);
    this.name = 'OrderTransitionError';
    this.status = status;
    this.code = code;
  }
}

const STATUS_EVENT: Partial<
  Record<OrderStatus, { type: NotificationType; title: string; message: (order: any) => string }>
> = {
  [OrderStatus.PREPARING]: {
    type: NotificationType.ORDER_PREPARING,
    title: 'Order is being prepared',
    message: (order) => `Order ${order.orderNumber} is now being prepared`,
  },
  [OrderStatus.READY]: {
    type: NotificationType.ORDER_READY,
    title: 'Order is ready',
    message: (order) => `Order ${order.orderNumber} is ready`,
  },
  [OrderStatus.OUT_FOR_DELIVERY]: {
    type: NotificationType.ORDER_OUT_FOR_DELIVERY,
    title: 'Order out for delivery',
    message: (order) => `Order ${order.orderNumber} is out for delivery`,
  },
  [OrderStatus.COMPLETED]: {
    type: NotificationType.ORDER_DELIVERED,
    title: 'Order completed',
    message: (order) =>
      order.orderType === 'DELIVERY'
        ? `Order ${order.orderNumber} was delivered`
        : `Order ${order.orderNumber} was completed`,
  },
};

/**
 * Validate + apply an order status transition, append the timeline entry and
 * enqueue the matching notification event. Shared by the admin API and the
 * Telegram inline-button webhook.
 */
export const applyOrderStatusTransition = async (
  order: any,
  nextStatus: OrderStatus,
  options: {
    actorId?: mongoose.Types.ObjectId | string;
    note?: string;
    source?: 'admin' | 'telegram';
    now?: Date;
  } = {}
): Promise<any> => {
  if (!PUBLIC_STATUSES.includes(order.status) || order.status === OrderStatus.CANCELLED) {
    throw new OrderTransitionError('Unpaid or cancelled orders cannot move forward');
  }
  const allowed = ALLOWED_TRANSITIONS[order.status] || [];
  if (!allowed.includes(nextStatus)) {
    throw new OrderTransitionError(
      `Cannot move an order from ${order.status} to ${nextStatus}`
    );
  }

  const now = options.now ?? new Date();
  const note =
    typeof options.note === 'string' && options.note.trim()
      ? options.note.trim().slice(0, 300)
      : options.source === 'telegram'
        ? 'Updated from Telegram'
        : undefined;

  order.status = nextStatus;
  order.statusHistory = order.statusHistory || [];
  order.statusHistory.push({
    status: nextStatus,
    at: now,
    by:
      options.actorId && mongoose.Types.ObjectId.isValid(String(options.actorId))
        ? new mongoose.Types.ObjectId(String(options.actorId))
        : undefined,
    note,
    code: STATUS_HISTORY_CODE[nextStatus],
  });
  await order.save();

  const event = STATUS_EVENT[nextStatus];
  if (event) {
    try {
      await createNotification({
        branchId: order.branchId,
        type: event.type,
        title: event.title,
        message: event.message(order),
        data: {
          orderId: order._id,
          orderNumber: order.orderNumber,
          status: nextStatus,
          source: options.source || 'admin',
        },
      });
    } catch (error) {
      console.error('[orderTransitions] Notification failed:', error);
    }
  }

  return order;
};
