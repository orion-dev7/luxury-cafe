import { Request, Response } from 'express';
import User, { UserRole } from '../models/User';
import StaffBranch from '../models/StaffBranch';
import { logActivity } from '../utils/activityLogger';

// @desc    Create a new staff member
// @route   POST /api/admin/staff
// @access  Private (Owner/Manager)
export const createStaff = async (req: Request, res: Response) => {
  try {
    const { name, email, password, role, branchId } = req.body;
    
    // Logic for role creation authorization
    if (req.user?.role === UserRole.MANAGER) {
      // Managers can only create cashiers and waiters for their own branch
      if (role === UserRole.OWNER || role === UserRole.MANAGER) {
        return res.status(403).json({ success: false, message: 'Managers cannot create Owners or other Managers' });
      }
      if (branchId && branchId.toString() !== (req.branchId?.toString() || req.user.branchId?.toString())) {
        return res.status(403).json({ success: false, message: 'Managers can only assign staff to their authorized branch' });
      }
    }

    const userExists = await User.findOne({ email });
    if (userExists) {
      return res.status(400).json({ success: false, message: 'User already exists' });
    }

    const assignedBranchId = req.user?.role === UserRole.MANAGER ? req.branchId : branchId;

    const user = await User.create({
      organizationId: req.user?.organizationId,
      branchId: assignedBranchId,
      name,
      email,
      passwordHash: password, // Will be hashed in pre-save hook
      role,
    });

    // Create StaffBranch mapping only if branchId is provided
    if (assignedBranchId) {
      await StaffBranch.create({
        userId: user._id,
        branchId: assignedBranchId,
        organizationId: req.user?.organizationId,
        roleOverride: role,
      });
    }

    await logActivity(req, "CREATE", "STAFF", user._id.toString(), `Created staff member ${name} (${role})`);

    res.status(201).json({ 
      success: true, 
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        branchId: user.branchId
      }
    });
  } catch (error) {
    console.error('Error creating staff:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get all staff
// @route   GET /api/admin/staff
// @access  Private (Owner/Manager)
export const getStaff = async (req: Request, res: Response) => {
  try {
    let filter: any = { organizationId: req.user?.organizationId };
    
    if (req.branchId) {
      filter.branchId = req.branchId;
    }

    // Don't return password hashes
    const staff = await User.find(filter).select('-passwordHash');
    res.status(200).json({ success: true, data: staff });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Update staff
// @route   PUT /api/admin/staff/:id
// @access  Private (Owner/Manager)
export const updateStaff = async (req: Request, res: Response) => {
  try {
    const { name, email, role, branchId } = req.body;
    const staffId = req.params.id;

    const userToUpdate = await User.findOne({ _id: staffId, organizationId: req.user?.organizationId });
    if (!userToUpdate) {
      return res.status(404).json({ success: false, message: 'Staff member not found' });
    }

    if (req.user?.role === UserRole.MANAGER) {
      if (userToUpdate.role === UserRole.OWNER || userToUpdate.role === UserRole.MANAGER || role === UserRole.OWNER || role === UserRole.MANAGER) {
        return res.status(403).json({ success: false, message: 'Managers cannot modify Owners or Managers' });
      }
      const allowedBranch = req.branchId?.toString() || req.user.branchId?.toString();
      if (userToUpdate.branchId?.toString() !== allowedBranch || (branchId && branchId.toString() !== allowedBranch)) {
         return res.status(403).json({ success: false, message: 'Managers can only modify staff in their authorized branch' });
      }
    }

    if (name) userToUpdate.name = name;
    if (email) userToUpdate.email = email;
    if (role) userToUpdate.role = role;
    
    // Explicitly handle branchId (allow unsetting it if explicitly passed as null, though frontend might omit it)
    if (branchId !== undefined) {
      userToUpdate.branchId = branchId === null || branchId === "" ? undefined : branchId;
    }

    // Support password updates if provided
    if (req.body.password) {
      userToUpdate.passwordHash = req.body.password;
    }

    await userToUpdate.save();

    await logActivity(req, "UPDATE", "STAFF", userToUpdate._id.toString(), `Updated staff member ${userToUpdate.name}`);

    res.status(200).json({ success: true, data: userToUpdate });
  } catch (error: any) {
    console.error('Update Staff Error:', error);
    if (error.code === 11000) {
      return res.status(400).json({ success: false, message: 'Email already exists' });
    }
    res.status(500).json({ success: false, message: error.message || 'Server Error' });
  }
};

// @desc    Delete staff
// @route   DELETE /api/admin/staff/:id
// @access  Private (Owner/Manager)
export const deleteStaff = async (req: Request, res: Response) => {
  try {
    const staffId = req.params.id;
    const userToDelete = await User.findOne({ _id: staffId, organizationId: req.user?.organizationId });
    
    if (!userToDelete) {
      return res.status(404).json({ success: false, message: 'Staff member not found' });
    }

    if (req.user?.role === UserRole.MANAGER) {
      if (userToDelete.role === UserRole.OWNER || userToDelete.role === UserRole.MANAGER) {
        return res.status(403).json({ success: false, message: 'Managers cannot delete Owners or Managers' });
      }
      const allowedBranch = req.branchId?.toString() || req.user.branchId?.toString();
      if (userToDelete.branchId?.toString() !== allowedBranch) {
         return res.status(403).json({ success: false, message: 'Managers can only delete staff in their authorized branch' });
      }
    }

    await User.deleteOne({ _id: staffId });
    await StaffBranch.deleteMany({ userId: staffId });

    await logActivity(req, "DELETE", "STAFF", String(staffId), `Deleted staff member ${userToDelete.name}`);

    res.status(200).json({ success: true, message: 'Staff deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
