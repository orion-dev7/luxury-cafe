import mongoose from 'mongoose';
import NotificationEvent, {
  DeliveryStatus,
  INotificationDelivery,
  NotificationChannel,
} from '../../models/NotificationEvent';
import Order from '../../models/Order';
import OrderItem from '../../models/OrderItem';
import Branch from '../../models/Branch';
import { broadcastToAdmin } from '../../controllers/sseController';
import { channelsForEvent } from './matrix';

export interface EnqueueNotificationInput {
  type: string;
  branchId: string | mongoose.Types.ObjectId;
  orderId?: string | mongoose.Types.ObjectId | null;
  title: string;
  message: string;
  payload?: Record<string, any>;
  dedupeKey?: string;
  sseEvent?: string;
  sseData?: Record<string, any>;
  channels?: NotificationChannel[];
  now?: Date;
}

export const buildDedupeKey = (input: {
  type: string;
  branchId: string | mongoose.Types.ObjectId;
  orderId?: string | mongoose.Types.ObjectId | null;
  dedupeKey?: string;
}): string =>
  input.dedupeKey || `${input.type}:${input.orderId ? String(input.orderId) : String(input.branchId)}`;

/** Build the initial deliveries array. SSE is logged as SENT immediately (it is replayable). */
export const buildDeliveries = (
  channels: NotificationChannel[],
  now: Date = new Date()
): INotificationDelivery[] =>
  channels.map((channel) => ({
    channel,
    status: channel === NotificationChannel.SSE ? DeliveryStatus.SENT : DeliveryStatus.PENDING,
    attempts: channel === NotificationChannel.SSE ? 1 : 0,
    nextAttemptAt: now,
    ...(channel === NotificationChannel.SSE ? { sentAt: now } : {}),
  }));

const isValidObjectId = (value: unknown): value is string =>
  typeof value === 'string' && mongoose.Types.ObjectId.isValid(value);

/** Load order/branch context so Telegram/SMS templates have the data they need. */
export const enrichNotificationPayload = async (input: {
  orderId?: string | mongoose.Types.ObjectId | null;
  branchId: string | mongoose.Types.ObjectId;
  payload?: Record<string, any>;
}): Promise<Record<string, any>> => {
  const base = input.payload ?? {};
  const orderId = input.orderId ? String(input.orderId) : base.orderId;
  let order: any = null;
  let branch: any = null;
  let orderItems: any[] = [];

  try {
    if (orderId && isValidObjectId(String(orderId))) {
      order = await Order.findById(orderId).lean();
      orderItems = await OrderItem.find({ orderId }).lean();
    }
  } catch {
    order = null;
    orderItems = [];
  }
  try {
    if (isValidObjectId(String(input.branchId))) {
      branch = await Branch.findById(input.branchId).lean();
    }
  } catch {
    branch = null;
  }

  return {
    ...base,
    ...(orderId ? { orderId: String(orderId) } : {}),
    orderNumber: base.orderNumber ?? order?.orderNumber,
    orderType: base.orderType ?? order?.orderType,
    status: base.status ?? order?.status,
    customerName: base.customerName ?? order?.customerName,
    customerPhone:
      base.customerPhone ?? order?.customerPhone ?? order?.deliveryAddress?.phone,
    total: base.total ?? order?.total,
    tableNumber: base.tableNumber ?? order?.tableNumber,
    deliveryZoneName: base.deliveryZoneName ?? order?.deliveryZoneName,
    deliveryAddress: base.deliveryAddress ?? order?.deliveryAddress,
    branchName: base.branchName ?? branch?.name,
    items:
      base.items ??
      orderItems.map((item: any) => ({
        name: item.name,
        nameAm: item.nameAm,
        nameOm: item.nameOm,
        quantity: item.quantity,
        selectedOptions: (Array.isArray(item.selectedOptions)
          ? item.selectedOptions
          : []
        ).map((option: any) => ({
          optionName: option.optionName,
          optionNameAm: option.optionNameAm,
          optionNameOm: option.optionNameOm,
          priceDelta: option.priceDelta,
        })),
      })),
  };
};

/**
 * Persist a NotificationEvent (outbox row) with one delivery per channel and
 * immediately fan out SSE. Other channels are picked up by the outbox worker.
 * Dedupe is enforced by the unique `dedupeKey` index.
 */
export const enqueueNotification = async (
  input: EnqueueNotificationInput
): Promise<any | null> => {
  const now = input.now ?? new Date();
  const dedupeKey = buildDedupeKey(input);
  const payload = await enrichNotificationPayload({
    orderId: input.orderId,
    branchId: input.branchId,
    payload: input.payload,
  });

  const channels = channelsForEvent(input.type, {
    orderType: payload.orderType,
    customerPhone: payload.customerPhone,
    channels: input.channels,
  });

  const sseEvent = input.sseEvent || 'notification';
  const sseData = input.sseData || {
    title: input.title,
    message: input.message,
    notificationType: input.type,
    data: payload,
    isRead: false,
  };

  let event: any;
  try {
    event = await NotificationEvent.create({
      type: input.type,
      branchId: input.branchId,
      orderId: input.orderId || payload.orderId || undefined,
      dedupeKey,
      title: input.title,
      message: input.message,
      payload,
      sseEvent,
      sseData,
      deliveries: buildDeliveries(channels, now),
    });
  } catch (error: any) {
    if (error?.code === 11000) {
      return NotificationEvent.findOne({ dedupeKey }).lean();
    }
    throw error;
  }

  try {
    broadcastToAdmin(String(input.branchId), sseEvent, sseData, String(event._id));
  } catch {
    /* SSE is best-effort; the event remains replayable */
  }

  return event;
};
