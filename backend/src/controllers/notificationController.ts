import { Request, Response } from 'express';
import Notification from '../models/Notification';

// @desc    Get notifications for the logged-in user (scoped by branch)
// @route   GET /api/admin/notifications
// @access  Private (all staff)
export const getNotifications = async (req: Request, res: Response) => {
  try {
    const { limit = '30', unreadOnly = 'false', type } = req.query as Record<string, string>;
    const pageSize = Math.min(100, Math.max(1, parseInt(limit, 10) || 30));

    const userId = req.user?._id;
    const role = req.user?.role;

    // Match notifications addressed to this user directly, OR to their role,
    // OR to the branch broadly (no user/role scope).
    const filter: Record<string, any> = {
      organizationId: req.organizationId,
      $or: [
        { userId },
        { userId: undefined, role: undefined },
        { role },
      ],
    };

    if (req.branchId) {
      filter.branchId = req.branchId;
    }

    if (unreadOnly === 'true') {
      filter.isRead = false;
    }

    if (type) {
      filter.type = type;
    }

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
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Mark a notification as read
// @route   PATCH /api/admin/notifications/:id/read
// @access  Private (all staff)
export const markNotificationRead = async (req: Request, res: Response) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, organizationId: req.organizationId, ...(req.branchId ? { branchId: req.branchId } : {}) },
      { isRead: true, readAt: new Date() },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    res.status(200).json({ success: true, data: notification });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Mark all notifications as read (for the user's scope)
// @route   PATCH /api/admin/notifications/read-all
// @access  Private (all staff)
export const markAllNotificationsRead = async (req: Request, res: Response) => {
  try {
    const userId = req.user?._id;
    const role = req.user?.role;

    const filter: Record<string, any> = {
      organizationId: req.organizationId,
      isRead: false,
      $or: [
        { userId },
        { userId: undefined, role: undefined },
        { role },
      ],
    };

    if (req.branchId) {
      filter.branchId = req.branchId;
    }

    const result = await Notification.updateMany(filter, { isRead: true, readAt: new Date() });

    res.status(200).json({ success: true, data: { modified: result.modifiedCount } });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};