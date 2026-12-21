import { Request, Response } from 'express';
import Organization from '../models/Organization';

// @desc    Create a new organization
// @route   POST /api/admin/organizations
// @access  Private (SuperAdmin/Owner)
export const createOrganization = async (req: Request, res: Response) => {
  try {
    const { name, email, phone, website, currency } = req.body;

    const organization = await Organization.create({
      name,
      email,
      phone,
      website,
      currency,
    });

    res.status(201).json({ success: true, data: organization });
  } catch (error) {
    console.error('Error creating organization:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get current user's organization
// @route   GET /api/admin/organizations
// @access  Private
export const getOrganizations = async (req: Request, res: Response) => {
  try {
    // Only return the organization the authenticated user belongs to
    const organization = await Organization.findById(req.user!.organizationId);
    if (!organization) {
      return res.status(404).json({ success: false, message: 'Organization not found' });
    }
    // Return as array for backward compatibility with the frontend
    res.status(200).json({ success: true, data: [organization] });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get organization by ID
// @route   GET /api/admin/organizations/:id
// @access  Private
export const getOrganizationById = async (req: Request, res: Response) => {
  try {
    // Only allow fetching the user's own organization
    if (req.params.id !== req.user!.organizationId.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized to access this organization' });
    }

    const organization = await Organization.findById(req.params.id);
    if (!organization) {
      return res.status(404).json({ success: false, message: 'Organization not found' });
    }
    res.status(200).json({ success: true, data: organization });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Update organization
// @route   PUT /api/admin/organizations/:id
// @access  Private (Owner only)
export const updateOrganization = async (req: Request, res: Response) => {
  try {
    // Only allow updating the user's own organization
    if (req.params.id !== req.user!.organizationId.toString()) {
      return res.status(403).json({ success: false, message: 'Not authorized to update this organization' });
    }

    const organization = await Organization.findByIdAndUpdate(
      req.params.id,
      req.body,
      { returnDocument: 'after', runValidators: true }
    );

    if (!organization) {
      return res.status(404).json({ success: false, message: 'Organization not found' });
    }

    res.status(200).json({ success: true, data: organization });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

