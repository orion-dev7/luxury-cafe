import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import User from '../models/User';
import { env } from '../config/env';

const generateToken = (id: string) =>
  jwt.sign({ id }, env.JWT_SECRET, { expiresIn: '7d' });

const toAdmin = (user: any) => ({
  id: user._id,
  email: user.email,
  name: user.name,
  role: user.role,
  branchIds: (user.branchIds || []).map(String),
});

// @desc    Admin login
// @route   POST /api/auth/login
// @access  Public
export const loginAdmin = async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email: String(email).toLowerCase() });

    if (!user || !user.isActive || !(await user.comparePassword(password))) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    res.status(200).json({
      success: true,
      data: { admin: toAdmin(user), token: generateToken(user._id.toString()) },
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Logout (stateless JWT — client discards the token)
// @route   POST /api/auth/logout
// @access  Private
export const logoutAdmin = async (_req: Request, res: Response) => {
  res.status(200).json({ success: true, data: null });
};

// @desc    Current admin
// @route   GET /api/auth/me
// @access  Private
export const getMe = async (req: Request, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Not authenticated' });
  }
  res.status(200).json({ success: true, data: toAdmin(req.user) });
};

// @desc    Change own password
// @route   PATCH /api/auth/password
// @access  Private
export const changePassword = async (req: Request, res: Response) => {
  try {
    const { currentPassword, newPassword } = req.body;

    const user = await User.findById(req.user?._id);
    if (!user) {
      return res.status(401).json({ success: false, message: 'User not found' });
    }

    if (!(await user.comparePassword(currentPassword))) {
      return res.status(401).json({ success: false, message: 'Current password incorrect' });
    }

    user.passwordHash = newPassword;
    await user.save();

    res.status(200).json({ success: true, data: null });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};
