import { Request, Response } from 'express';
import User, { UserRole } from '../models/User';
import { accessibleBranchIds } from '../middlewares/authMiddleware';

const idsOf = (value: unknown): string[] => {
  if (!value) return [];
  const arr = Array.isArray(value) ? value : [value];
  return arr.map(String);
};

const isSubset = (requested: string[], allowed: string[]) =>
  requested.every((id) => allowed.includes(id));

// @desc    List staff the current user may see
// @route   GET /api/admin/staff
// @access  Private
export const getStaff = async (req: Request, res: Response) => {
  try {
    const filter: Record<string, unknown> = {};

    if (req.branchId) {
      filter.branchIds = req.branchId;
    } else if (req.user!.role !== UserRole.OWNER) {
      filter.branchIds = { $in: await accessibleBranchIds(req.user!) };
    }

    const staff = await User.find(filter).select('-passwordHash').sort({ createdAt: 1 });
    res.status(200).json({ success: true, data: staff });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Create an admin
// @route   POST /api/admin/staff
// @access  Private (OWNER/ADMIN)
export const createStaff = async (req: Request, res: Response) => {
  try {
    const { name, email, password, role = UserRole.ADMIN } = req.body;
    const branchIds = idsOf(req.body.branchIds ?? req.body.branchId);

    if (!name || !email || !password) {
      return res.status(400).json({ success: false, message: 'Name, email and password are required' });
    }

    if (req.user!.role === UserRole.ADMIN) {
      if (role !== UserRole.ADMIN) {
        return res.status(403).json({ success: false, message: 'Only the owner can create another owner' });
      }
      const allowed = (req.user!.branchIds || []).map(String);
      if (!isSubset(branchIds, allowed)) {
        return res.status(403).json({ success: false, message: 'You can only assign your own branches' });
      }
    }

    if (await User.exists({ email: String(email).toLowerCase() })) {
      return res.status(409).json({ success: false, message: 'A user with that email already exists' });
    }

    const user = await User.create({
      name,
      email,
      passwordHash: password,
      role,
      branchIds,
    });

    res.status(201).json({
      success: true,
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        branchIds: user.branchIds.map(String),
      },
    });
  } catch (error: any) {
    if (error?.code === 11000) {
      return res.status(409).json({ success: false, message: 'A user with that email already exists' });
    }
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Update staff
// @route   PUT /api/admin/staff/:id
// @access  Private (OWNER/ADMIN)
export const updateStaff = async (req: Request, res: Response) => {
  try {
    const target = await User.findById(req.params.id);
    if (!target) {
      return res.status(404).json({ success: false, message: 'Staff member not found' });
    }

    if (req.user!.role === UserRole.ADMIN) {
      const allowed = (req.user!.branchIds || []).map(String);
      const targetBranches = (target.branchIds || []).map(String);
      if (target.role === UserRole.OWNER || !targetBranches.some((id: string) => allowed.includes(id))) {
        return res.status(403).json({ success: false, message: 'You cannot modify this user' });
      }
      if (req.body.role && req.body.role !== UserRole.ADMIN) {
        return res.status(403).json({ success: false, message: 'Only the owner can change roles' });
      }
      if (req.body.branchIds && !isSubset(idsOf(req.body.branchIds), allowed)) {
        return res.status(403).json({ success: false, message: 'You can only assign your own branches' });
      }
    }

    if (req.body.name !== undefined) target.name = req.body.name;
    if (req.body.email !== undefined) target.email = req.body.email;
    if (req.body.role !== undefined) target.role = req.body.role;
    if (req.body.branchIds !== undefined) {
      target.branchIds = idsOf(req.body.branchIds) as any;
    }
    let revokeSessions = false;
    if (req.body.isActive !== undefined) {
      if (req.body.isActive === false && target.isActive !== false) revokeSessions = true;
      target.isActive = req.body.isActive;
    }
    if (req.body.password) {
      target.passwordHash = req.body.password;
      revokeSessions = true;
    }
    if (revokeSessions) {
      target.tokenVersion = (target.tokenVersion ?? 0) + 1;
    }

    await target.save();

    res.status(200).json({
      success: true,
      data: {
        id: target._id,
        name: target.name,
        email: target.email,
        role: target.role,
        branchIds: target.branchIds.map(String),
        isActive: target.isActive,
      },
    });
  } catch (error: any) {
    if (error?.code === 11000) {
      return res.status(409).json({ success: false, message: 'A user with that email already exists' });
    }
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Delete staff
// @route   DELETE /api/admin/staff/:id
// @access  Private (OWNER/ADMIN)
export const deleteStaff = async (req: Request, res: Response) => {
  try {
    if (String(req.params.id) === String(req.user!._id)) {
      return res.status(400).json({ success: false, message: 'You cannot delete your own account' });
    }

    const target = await User.findById(req.params.id);
    if (!target) {
      return res.status(404).json({ success: false, message: 'Staff member not found' });
    }

    if (req.user!.role === UserRole.ADMIN) {
      const allowed = (req.user!.branchIds || []).map(String);
      const targetBranches = (target.branchIds || []).map(String);
      if (target.role === UserRole.OWNER || !targetBranches.some((id: string) => allowed.includes(id))) {
        return res.status(403).json({ success: false, message: 'You cannot delete this user' });
      }
    }

    await target.deleteOne();
    res.status(200).json({ success: true, message: 'Staff deleted successfully' });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
