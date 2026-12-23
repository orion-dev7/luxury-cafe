import mongoose from 'mongoose';
import Notification, { NotificationType } from '../models/Notification';
import { NotificationChannel } from '../models/NotificationEvent';
import { enqueueNotification } from '../services/notify/outbox';

interface CreateNotificationInput {
  branchId: mongoose.Types.ObjectId | string;
  userId?: mongoose.Types.ObjectId | string;
  type: NotificationType;
  title: string;
  message: string;
  data?: Record<string, any>;
  session?: mongoose.ClientSession;
  /** Override the outbox dedupe key (e.g. for repeated test notifications). */
  dedupeKey?: string;
  /** Explicit channels (used by admin test buttons). */
  channels?: NotificationChannel[];
}

/**
 * Persist an in-dashboard notification and enqueue the matching outbox event
 * (SSE delivered immediately + Telegram/SMS/Push handled by the outbox worker).
 * Best-effort: notification failures must never fail the order/payment operation.
 */
export const createNotification = async (input: CreateNotificationInput): Promise<any> => {
  const { branchId, userId, type, title, message, data = {}, session } = input;

  const [created] = await Notification.create(
    [{ branchId, userId: userId || undefined, type, title, message, data }],
    session ? { session } : undefined
  );

  try {
    await enqueueNotification({
      type,
      branchId,
      orderId: data?.orderId,
      title,
      message,
      payload: { ...data, notificationType: type, userId: userId ? String(userId) : undefined },
      dedupeKey: input.dedupeKey,
      sseEvent: 'notification',
      sseData: {
        id: created._id,
        notificationType: type,
        title,
        message,
        data,
        isRead: false,
        createdAt: created.createdAt,
        userId: userId || undefined,
      },
      channels: input.channels,
    });
  } catch (error) {
    console.error('[notification] Outbox enqueue failed:', error);
  }

  return created;
};
