import mongoose from 'mongoose';
import Notification, { NotificationType } from '../models/Notification';
import { broadcastToAdmin } from '../controllers/sseController';

interface CreateNotificationInput {
  branchId: mongoose.Types.ObjectId | string;
  userId?: mongoose.Types.ObjectId | string;
  type: NotificationType;
  title: string;
  message: string;
  data?: Record<string, any>;
  session?: mongoose.ClientSession;
}

/**
 * Persist an in-dashboard notification and push it over SSE. Best-effort:
 * notification failures must never fail the order/payment operation itself.
 */
export const createNotification = async (input: CreateNotificationInput): Promise<any> => {
  const { branchId, userId, type, title, message, data = {}, session } = input;

  const [created] = await Notification.create(
    [{ branchId, userId: userId || undefined, type, title, message, data }],
    session ? { session } : undefined
  );

  try {
    // `type` is reserved for the SSE event name; the notification type travels as `notificationType`.
    broadcastToAdmin(String(branchId), 'notification', {
      id: created._id,
      notificationType: type,
      title,
      message,
      data,
      isRead: false,
      createdAt: created.createdAt,
      userId: userId || undefined,
    });
  } catch {
    /* SSE is best-effort */
  }

  return created;
};
