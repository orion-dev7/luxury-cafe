import mongoose from 'mongoose';
import Notification, { NotificationType } from '../models/Notification';
import { broadcastToAdmin } from '../controllers/sseController';

interface CreateNotificationInput {
  organizationId: mongoose.Types.ObjectId | string;
  branchId: mongoose.Types.ObjectId | string;
  userId?: mongoose.Types.ObjectId | string;
  role?: string;
  type: NotificationType;
  title: string;
  message: string;
  data?: Record<string, any>;
  session?: mongoose.ClientSession;
}

/**
 * Create a notification record (optionally scoped to a user, a role, or both)
 * and broadcast it over SSE to all connected admin clients for the branch.
 * The SSE payload carries the notification so clients can render it live.
 */
export const createNotification = async (input: CreateNotificationInput): Promise<any> => {
  const { organizationId, branchId, userId, role, type, title, message, data = {}, session } = input;

  const notification = await Notification.create([{
    organizationId,
    branchId,
    userId: userId || undefined,
    role: role || undefined,
    type,
    title,
    message,
    data,
  }], session ? { session } : undefined);

  const created = notification[0];

  // Best-effort SSE broadcast so connected admin clients show it instantly
  try {
    broadcastToAdmin(String(branchId), 'notification', {
      id: created._id,
      type,
      title,
      message,
      data,
      isRead: false,
      createdAt: created.createdAt,
      userId: userId || undefined,
    });
  } catch (_) {
    /* SSE is best-effort */
  }

  return created;
};