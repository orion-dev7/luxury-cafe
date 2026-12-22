import { Request, Response } from 'express';
import Branch from '../models/Branch';
import { accessibleBranchIds } from '../middlewares/authMiddleware';

const slugify = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

// @desc    List branches the current user may access
// @route   GET /api/admin/branches
// @access  Private
export const getBranches = async (req: Request, res: Response) => {
  try {
    const ids = await accessibleBranchIds(req.user!);
    const branches = await Branch.find({ _id: { $in: ids }, isActive: true }).sort({
      createdAt: 1,
    });
    res.status(200).json({ success: true, data: branches });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get one branch
// @route   GET /api/admin/branches/:id
// @access  Private
export const getBranchById = async (req: Request, res: Response) => {
  try {
    const ids = await accessibleBranchIds(req.user!);
    if (!ids.map(String).includes(String(req.params.id))) {
      return res.status(403).json({ success: false, message: 'Not authorized for this branch' });
    }
    const branch = await Branch.findById(req.params.id);
    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found' });
    }
    res.status(200).json({ success: true, data: branch });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Create a branch
// @route   POST /api/admin/branches
// @access  Private (OWNER)
export const createBranch = async (req: Request, res: Response) => {
  try {
    const { name } = req.body;
    const slug = slugify(req.body.slug || name || '');

    if (!slug) {
      return res.status(400).json({ success: false, message: 'A branch slug is required' });
    }

    if (await Branch.exists({ slug })) {
      return res.status(409).json({ success: false, message: 'That branch slug is already in use' });
    }

    const branch = await Branch.create({
      ...req.body,
      name,
      slug,
      taxRate: req.body.taxRate ?? 15,
    });

    res.status(201).json({ success: true, data: branch });
  } catch (error: any) {
    if (error?.code === 11000) {
      return res.status(409).json({ success: false, message: 'That branch slug is already in use' });
    }
    console.error('Create branch error:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Update a branch
// @route   PUT /api/admin/branches/:id
// @access  Private (OWNER)
export const updateBranch = async (req: Request, res: Response) => {
  try {
    const payload = { ...req.body };
    delete payload._id;
    delete payload.createdAt;
    delete payload.updatedAt;

    if (payload.slug) {
      payload.slug = slugify(payload.slug);
    }

    const branch = await Branch.findByIdAndUpdate(req.params.id, payload, {
      returnDocument: 'after',
      runValidators: true,
    });

    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found' });
    }

    res.status(200).json({ success: true, data: branch });
  } catch (error: any) {
    if (error?.code === 11000) {
      return res.status(409).json({ success: false, message: 'That branch slug is already in use' });
    }
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Deactivate a branch (soft delete — orders keep their branch)
// @route   DELETE /api/admin/branches/:id
// @access  Private (OWNER)
export const deleteBranch = async (req: Request, res: Response) => {
  try {
    const branch = await Branch.findByIdAndUpdate(
      req.params.id,
      { isActive: false, isAcceptingOrders: false, isOpen: false },
      { returnDocument: 'after' }
    );
    if (!branch) {
      return res.status(404).json({ success: false, message: 'Branch not found' });
    }
    res.status(200).json({ success: true, data: branch });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
