import { Request } from 'express';
import ActivityLog from '../models/ActivityLog';

export const logActivity = async (
  req: Request,
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'LOGIN' | 'LOGOUT' | 'STATUS_CHANGE',
  entityType: string,
  entityId: string,
  description: string,
  metadata?: Record<string, unknown>,
) => {
  try {
    if (!req.user) return;
    await ActivityLog.create({
      userId: req.user._id,
      action,
      entityType,
      entityId,
      description,
      metadata,
      organizationId: req.organizationId || req.user.organizationId,
      branchId: req.branchId || req.user.branchId,
    });
  } catch {
    // Activity logging should never block the main request
  }
};
