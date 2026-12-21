import { Request, Response } from 'express';
import Branch from '../models/Branch';
import StaffBranch from '../models/StaffBranch';
import { UserRole } from '../models/User';

// @desc    Create a new branch
// @route   POST /api/admin/branches
// @access  Private (Owner only)
export const createBranch = async (req: Request, res: Response) => {
  try {
    const { name, nameAm, address, phone, email, taxRate, settings, openingHours, socialLinks } = req.body;

    // Always use the authenticated user's organization — never trust the body
    const organizationId = req.user!.organizationId;

    const branch = await Branch.create({
      organizationId,
      name,
      nameAm,
      address,
      phone,
      email,
      taxRate,
      settings,
      openingHours,
      socialLinks
    });

    res.status(201).json({ success: true, data: branch });
  } catch (error) {
    console.error('Error creating branch:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get all branches the current user has access to
// @route   GET /api/admin/branches
// @access  Private
export const getBranches = async (req: Request, res: Response) => {
  try {
    const organizationId = req.user!.organizationId;

    if (req.user!.role === UserRole.OWNER) {
      // Owners see all branches in their organization
      const branches = await Branch.find({ organizationId });
      return res.status(200).json({ success: true, data: branches });
    }

    // Non-owners: collect primary branch + secondary StaffBranch assignments
    const branchIds: string[] = [];

    if (req.user!.branchId) {
      branchIds.push(req.user!.branchId.toString());
    }

    const assignments = await StaffBranch.find({
      userId: req.user!._id,
      organizationId,
      isActive: true,
    });

    for (const a of assignments) {
      const id = a.branchId.toString();
      if (!branchIds.includes(id)) {
        branchIds.push(id);
      }
    }

    const branches = await Branch.find({
      _id: { $in: branchIds },
      organizationId,
    });

    res.status(200).json({ success: true, data: branches });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get branch by ID
// @route   GET /api/admin/branches/:id
// @access  Private
export const getBranchById = async (req: Request, res: Response) => {
  try {
    const branch = await Branch.findOne({
      _id: req.params.id,
      organizationId: req.user!.organizationId,
    });

    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found' });
    }
    res.status(200).json({ success: true, data: branch });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Update branch
// @route   PUT /api/admin/branches/:id
// @access  Private (Owner only)
export const updateBranch = async (req: Request, res: Response) => {
  try {
    const branch = await Branch.findOneAndUpdate(
      { _id: req.params.id, organizationId: req.user!.organizationId },
      req.body,
      { returnDocument: 'after', runValidators: true }
    );

    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found' });
    }

    res.status(200).json({ success: true, data: branch });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

