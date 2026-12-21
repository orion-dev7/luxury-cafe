import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import User from '../models/User';
import StaffBranch from '../models/StaffBranch';

// Generate JWT
const generateToken = (id: string) => {
  return jwt.sign({ id }, process.env.JWT_SECRET as string, {
    expiresIn: '30d',
  });
};

// @desc    Admin Login
// @route   POST /api/auth/login
// @access  Public
export const loginAdmin = async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Please provide email and password' });
    }

    const user = await User.findOne({ email });

    if (user && (await user.comparePassword(password))) {
      // Gather all branch assignments for the user
      const staffAssignments = await StaffBranch.find({
        userId: user._id,
        isActive: true,
      });
      const assignedBranchIds = staffAssignments.map(a => a.branchId.toString());
      // Include primary branch if not already in the list
      if (user.branchId && !assignedBranchIds.includes(user.branchId.toString())) {
        assignedBranchIds.unshift(user.branchId.toString());
      }

      res.status(200).json({
        success: true,
        data: {
          admin: {
            id: user._id,
            email: user.email,
            name: user.name,
            role: user.role,
            organizationId: user.organizationId,
            branchId: user.branchId,
            assignedBranchIds,
          },
          token: generateToken(user._id.toString()),
        },
      });
    } else {
      res.status(401).json({ success: false, message: 'Invalid credentials' });
    }
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Admin Logout
// @route   POST /api/auth/logout
// @access  Private
export const logoutAdmin = async (req: Request, res: Response) => {
  // Since we are using stateless JWTs sent in the header, logout is handled by the client discarding the token.
  // We provide this endpoint to fulfill the API spec.
  res.status(200).json({ success: true, data: null });
};

// @desc    Get Current Admin
// @route   GET /api/auth/me
// @access  Private
export const getMe = async (req: Request, res: Response) => {
  try {
    const user = req.user;
    
    if (!user) {
       return res.status(401).json({ success: false, message: 'Not authenticated' });
    }

    // Gather all branch assignments for the user
    const staffAssignments = await StaffBranch.find({
      userId: user._id,
      isActive: true,
    });
    const assignedBranchIds = staffAssignments.map(a => a.branchId.toString());
    if (user.branchId && !assignedBranchIds.includes(user.branchId.toString())) {
      assignedBranchIds.unshift(user.branchId.toString());
    }

    res.status(200).json({
      success: true,
      data: {
        id: user._id,
        email: user.email,
        name: user.name,
        role: user.role,
        organizationId: user.organizationId,
        branchId: user.branchId,
        assignedBranchIds,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Change Password
// @route   PATCH /api/auth/password
// @access  Private
export const changePassword = async (req: Request, res: Response) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: 'Please provide current and new password' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'New password must be at least 6 characters' });
    }

    const user = await User.findById(req.user?._id);

    if (!user) {
      return res.status(401).json({ success: false, message: 'User not found' });
    }

    if (!(await user.comparePassword(currentPassword))) {
      return res.status(401).json({ success: false, message: 'Current password incorrect' });
    }

    user.passwordHash = newPassword; // Will be hashed by pre-save middleware
    await user.save();

    res.status(200).json({ success: true, data: null });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};
