import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import User, { IUser } from '../models/User';
import StaffBranch from '../models/StaffBranch';
import Branch from '../models/Branch';

// Extend Express Request interface to include user
declare global {
  namespace Express {
    interface Request {
      user?: IUser;
      organizationId?: mongoose.Types.ObjectId;
      branchId?: mongoose.Types.ObjectId;
    }
  }
}

interface JwtPayload {
  id: string;
}

export const protect = async (req: Request, res: Response, next: NextFunction) => {
  let token;

  // Tokens are only accepted via the Authorization header — never in the URL
  // query string (which leaks into access logs, proxies and browser history).
  // SSE clients must use fetch + ReadableStream with a Bearer header instead.
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (token) {
    try {
      // Verify token
      const decoded = jwt.verify(token, process.env.JWT_SECRET as string) as JwtPayload;

      // Get user from the token
      const user = await User.findById(decoded.id).select('-passwordHash');

      if (!user) {
        return res.status(401).json({ success: false, message: 'Not authorized, user not found' });
      }

      req.user = user;
      next();
    } catch (error) {
      console.error(error);
      res.status(401).json({ success: false, message: 'Not authorized, token failed' });
    }
  } else {
    res.status(401).json({ success: false, message: 'Not authorized, no token' });
  }
};

// Middleware to restrict access based on user role
export const authorize = (...roles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Not authorized, user not found' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ 
        success: false, 
        message: `User role '${req.user.role}' is not authorized to access this route` 
      });
    }
    next();
  };
};

// Generic Organization & Branch scoping middleware
export const scopeToOrgAndBranch = async (req: Request, res: Response, next: NextFunction) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Not authorized' });
  }

  const requestedBranchId = req.headers['x-branch-id'] || req.query.branchId || req.body?.branchId;

  // Set organizationId
  req.organizationId = req.user.organizationId;

  // If no specific branch is requested
  if (!requestedBranchId) {
    // Non-owners default to their primary branch
    if (req.user.role !== 'OWNER' && req.user.branchId) {
      req.branchId = req.user.branchId;
    }
    return next();
  }

  // If a branch IS requested, verify access
  if (requestedBranchId && !mongoose.Types.ObjectId.isValid(requestedBranchId as string)) {
    return res.status(400).json({ success: false, message: 'Invalid branch ID format' });
  }

  if (req.user.role === 'OWNER') {
    // Owners have access to all branches within their organization
    const branch = await Branch.findById(requestedBranchId);
    if (branch && branch.organizationId.toString() === req.user.organizationId.toString()) {
      req.branchId = new mongoose.Types.ObjectId(requestedBranchId as string);
      return next();
    }
  }

  // Non-owners: check if requested branch matches their primary branch
  if (req.user.branchId?.toString() === requestedBranchId) {
    req.branchId = new mongoose.Types.ObjectId(requestedBranchId as string);
    return next();
  }

  // Check StaffBranch assignments for secondary branches
  const assignment = await StaffBranch.findOne({
    userId: req.user._id,
    branchId: requestedBranchId,
    isActive: true
  });

  if (assignment) {
    req.branchId = new mongoose.Types.ObjectId(requestedBranchId as string);
    return next();
  }

  return res.status(403).json({ success: false, message: 'Not authorized for this branch' });
};
