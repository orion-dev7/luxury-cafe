import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import User from '../models/User';
import { env } from '../config/env';
import {
  clearAdminSessionCookie,
  setAdminSessionCookie,
} from '../utils/adminSession';

const generateToken = (id: string, tokenVersion = 0) =>
  jwt.sign({ id, v: tokenVersion }, env.JWT_SECRET, {
    expiresIn: env.ADMIN_SESSION_HOURS * 60 * 60,
  });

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

    const token = generateToken(user._id.toString(), user.tokenVersion ?? 0);
    setAdminSessionCookie(res, token);

    res.status(200).json({
      success: true,
      data: { admin: toAdmin(user) },
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// @desc    Logout — revoke this user's sessions and clear the cookie
// @route   POST /api/auth/logout
// @access  Private
export const logoutAdmin = async (req: Request, res: Response) => {
  try {
    if (req.user) {
      req.user.tokenVersion = (req.user.tokenVersion ?? 0) + 1;
      await req.user.save();
    }
    clearAdminSessionCookie(res);
    res.status(200).json({ success: true, data: null });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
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

// @desc    Change own password (invalidates other sessions, refreshes current one)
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
      return res.status(401).json({
        success: false,
        code: 'INVALID_CURRENT_PASSWORD',
        message: 'Current password incorrect',
      });
    }

    user.passwordHash = newPassword;
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    await user.save();

    // Keep the current device signed in; all older tokens are now revoked.
    const token = generateToken(user._id.toString(), user.tokenVersion);
    setAdminSessionCookie(res, token);

    res.status(200).json({ success: true, data: null });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};
