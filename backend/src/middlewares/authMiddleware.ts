import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import User, { IUser, UserRole } from '../models/User';
import Branch from '../models/Branch';
import { env } from '../config/env';
import { getAdminSessionToken } from '../utils/adminSession';

declare global {
  namespace Express {
    interface Request {
      user?: IUser;
      branchId?: mongoose.Types.ObjectId;
    }
  }
}

interface JwtPayload {
  id: string;
  v?: number;
}

export const protect = async (req: Request, res: Response, next: NextFunction) => {
  let token: string | undefined;

  // Cookie is the primary browser session; Bearer remains supported for
  // scripted clients/tests but is never issued to the browser UI.
  if (req.headers.authorization?.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }
  if (!token) {
    token = getAdminSessionToken(req);
  }

  if (!token) {
    return res.status(401).json({ success: false, message: 'Not authorized, no token' });
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
    const user = await User.findById(decoded.id).select('-passwordHash');

    if (!user || !user.isActive) {
      return res.status(401).json({ success: false, message: 'Not authorized, user not found' });
    }

    if ((decoded.v ?? 0) !== (user.tokenVersion ?? 0)) {
      return res.status(401).json({ success: false, message: 'Not authorized, session expired' });
    }

    req.user = user;
    next();
  } catch {
    return res.status(401).json({ success: false, message: 'Not authorized, token failed' });
  }
};

export const authorize = (...roles: UserRole[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Not authorized' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `User role '${req.user.role}' is not authorized to access this route`,
      });
    }
    next();
  };
};

/**
 * Resolve and authorize the branch a request is scoped to.
 *
 * The requested branch may come from the `x-branch-id` header (admin UI),
 * the query string, or the body. OWNER may access every active branch;
 * ADMIN only the branches in `user.branchIds`.
 *
 * When no branch is requested, `req.branchId` is left undefined and
 * controllers decide: OWNER sees all branches, ADMIN sees their own.
 */
export const scopeToBranch = async (req: Request, res: Response, next: NextFunction) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Not authorized' });
  }

  const raw =
    req.headers['x-branch-id'] ||
    (typeof req.query.branchId === 'string' ? req.query.branchId : undefined) ||
    (req.body && typeof req.body.branchId === 'string' ? req.body.branchId : undefined);

  if (!raw) {
    if (req.user.role !== UserRole.OWNER) {
      const ids = (req.user.branchIds || []).map(String);
      if (ids.length === 1) {
        req.branchId = new mongoose.Types.ObjectId(ids[0]);
      }
    }
    return next();
  }

  if (Array.isArray(raw) || !mongoose.Types.ObjectId.isValid(String(raw))) {
    return res.status(400).json({ success: false, message: 'Invalid branch ID format' });
  }

  const requested = String(raw);

  if (req.user.role !== UserRole.OWNER) {
    const allowed = (req.user.branchIds || []).map(String);
    if (!allowed.includes(requested)) {
      return res.status(403).json({ success: false, message: 'Not authorized for this branch' });
    }
  }

  const branch = await Branch.findOne({ _id: requested, isActive: true }).select('_id');
  if (!branch) {
    return res.status(404).json({ success: false, message: 'Branch not found' });
  }

  req.branchId = branch._id;
  next();
};

/** Branches a user may see: all active branches for OWNER, assigned for ADMIN. */
export const accessibleBranchIds = async (user: IUser): Promise<mongoose.Types.ObjectId[]> => {
  if (user.role === UserRole.OWNER) {
    const branches = await Branch.find({ isActive: true }).select('_id');
    return branches.map((b) => b._id);
  }
  return (user.branchIds || []) as mongoose.Types.ObjectId[];
};
