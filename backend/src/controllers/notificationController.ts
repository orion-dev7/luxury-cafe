import { Request, Response } from 'express';
import Notification from '../models/Notification';
import { accessibleBranchIds } from '../middlewares/authMiddleware';

const buildFilter = async (req: Request): Promise<Record<string, unknown>> => {
  const branchFilter = req.branchId
    ? req.branchId
    : { $in: await accessibleBranchIds(req.user!) };

  return {
    branchId: branchFilter,
    $or: [{ userId: req.user!._id }, { userId: null }],
  };
};

// @desc    Notifications for the logged-in user + their branches
// @route   GET /api/admin/notifications
// @access  Private
export const getNotifications = async (req: Request, res: Response) => {
  try {
    const { limit = '30', unreadOnly = 'false', type } = req.query as Record<string, string>;
    const pageSize = Math.min(100, Math.max(1, parseInt(limit, 10) || 30));

    const filter = await buildFilter(req);
    if (unreadOnly === 'true') filter.isRead = false;
    if (type) filter.type = type;

    const [notifications, totalCount, unreadCount] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1 }).limit(pageSize),
      Notification.countDocuments(filter),
      Notification.countDocuments({ ...filter, isRead: false }),
    ]);

    res.status(200).json({
      success: true,
      data: notifications,
      totalCount,
      unreadCount,
      pageSize,
    });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Mark one notification read
// @route   PATCH /api/admin/notifications/:id/read
// @access  Private
export const markNotificationRead = async (req: Request, res: Response) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, ...(await buildFilter(req)) },
      { isRead: true, readAt: new Date() },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    res.status(200).json({ success: true, data: notification });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Mark all visible notifications read
// @route   PATCH /api/admin/notifications/read-all
// @access  Private
export const markAllNotificationsRead = async (req: Request, res: Response) => {
  try {
    const filter = { ...(await buildFilter(req)), isRead: false };
    const result = await Notification.updateMany(filter, { isRead: true, readAt: new Date() });
    res.status(200).json({ success: true, data: { modified: result.modifiedCount } });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
