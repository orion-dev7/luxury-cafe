import { Request, Response } from 'express';
import ActivityLog from '../models/ActivityLog';
import User from '../models/User';

const PAGE_SIZE_MAX = 100;

function parsePagination(query: Record<string, unknown>) {
  const page = Math.max(1, parseInt(query.page as string, 10) || 1);
  const limit = Math.min(
    PAGE_SIZE_MAX,
    Math.max(1, parseInt(query.limit as string, 10) || 20),
  );
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

// @desc    Get activity log for a staff member (paginated)
// @route   GET /api/admin/staff/:id/activity
// @access  Private (Owner/Manager)
export const getStaffActivity = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);

    const filter: Record<string, unknown> = { userId: id };
    if (req.branchId) {
      filter.branchId = req.branchId;
    }

    const [logs, total] = await Promise.all([
      ActivityLog.find(filter)
        .populate('userId', 'name role')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      ActivityLog.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: {
        logs,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get organization/branch-wide activity log (paginated + filterable)
// @route   GET /api/admin/activity
// @access  Private (Owner/Manager)
export const getActivityLogs = async (req: Request, res: Response) => {
  try {
    const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);
    const { action, entityType, search } = req.query as Record<string, string>;

    const filter: Record<string, unknown> = { organizationId: req.organizationId };
    if (req.branchId) {
      filter.branchId = req.branchId;
    }
    if (action) {
      filter.action = action;
    }
    if (entityType) {
      filter.entityType = entityType;
    }

    // Optional free-text search: matches log descriptions directly, and matches
    // the actor's name via the User collection (accurate for pagination).
    if (search && search.trim()) {
      const term = search.trim();
      const matchingUserIds = (
        await User.find({
          organizationId: req.organizationId,
          name: { $regex: term, $options: 'i' },
        })
          .select('_id')
          .limit(50)
          .lean()
      ).map((user) => user._id);

      filter.$or = [
        { description: { $regex: term, $options: 'i' } },
        ...(matchingUserIds.length > 0 ? [{ userId: { $in: matchingUserIds } }] : []),
      ];
    }

    const [logs, total] = await Promise.all([
      ActivityLog.find(filter)
        .populate('userId', 'name role')
        .populate('branchId', 'name nameAm')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      ActivityLog.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: {
        logs,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
