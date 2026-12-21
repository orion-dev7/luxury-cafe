import { Request, Response } from 'express';
import QRCodeModel from '../models/QRCode';
import Branch from '../models/Branch';
import QRCode from 'qrcode';
import cloudinary from '../utils/cloudinary';

const getCloudinaryPublicId = (url: string) => {
  const parts = url.split('/');
  const filename = parts[parts.length - 1];
  const publicId = filename.split('.')[0];
  return `digital-menu-system/${publicId}`;
};

// @desc    Get all QR codes for the caller's organization (optionally branch)
// @route   GET /api/admin/qrcode
// @access  Private (Owner/Manager)
export const getQRCodes = async (req: Request, res: Response) => {
  try {
    let filter: any = {};

    if (req.branchId) {
      filter.branchId = req.branchId;
    } else {
      // Owner global view: only codes belonging to branches of this org.
      const branches = await Branch.find({ organizationId: req.organizationId }).select('_id');
      filter.branchId = { $in: branches.map((b) => b._id) };
    }

    const qrCodes = await QRCodeModel.find(filter).sort({ createdAt: -1 });
    res.status(200).json({ success: true, data: qrCodes });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Generate a new QR code
// @route   POST /api/admin/qrcode
// @access  Private
export const generateQRCode = async (req: Request, res: Response) => {
  try {
    const { menuUrl } = req.body;
    
    if (!menuUrl) {
      return res.status(400).json({ success: false, message: 'menuUrl is required' });
    }

    // Generate base64 Data URI from URL
    const qrDataUrl = await QRCode.toDataURL(menuUrl, {
      errorCorrectionLevel: 'H',
      margin: 1,
      width: 400,
    });

    // Upload Data URI to Cloudinary
    const uploadResult = await cloudinary.uploader.upload(qrDataUrl, {
      folder: 'digital-menu-system',
    });

    // Branch must be known (resolved by scope middleware from header/body/query).
    const branchId = req.branchId;
    if (!branchId) {
      return res.status(400).json({ success: false, message: 'Select a branch before generating a QR code' });
    }

    // Save to DB
    const qrCode = await QRCodeModel.create({
      branchId,
      menuUrl,
      qrCodeImageUrl: uploadResult.secure_url,
      isActive: true,
    });

    res.status(201).json({ success: true, data: qrCode });
  } catch (error) {
    console.error('Error generating QR code:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Delete a QR Code
// @route   DELETE /api/admin/qrcode/:id
// @access  Private (Owner/Manager)
export const deleteQRCode = async (req: Request, res: Response) => {
  try {
    // Verify the QR belongs to a branch within the caller's organization,
    // regardless of their current branch scope.
    const organizationId = req.organizationId;
    if (!organizationId) {
      return res.status(404).json({ success: false, message: 'QR Code not found' });
    }

    const qrCode = await QRCodeModel.findById(req.params.id);
    if (!qrCode) {
      return res.status(404).json({ success: false, message: 'QR Code not found' });
    }

    const branch = await Branch.findById(qrCode.branchId).select('organizationId');
    if (!branch || branch.organizationId.toString() !== organizationId.toString()) {
      return res.status(404).json({ success: false, message: 'QR Code not found' });
    }

    // Delete image from Cloudinary if it exists
    if (qrCode.qrCodeImageUrl) {
      try {
        const publicId = getCloudinaryPublicId(qrCode.qrCodeImageUrl);
        await cloudinary.uploader.destroy(publicId);
      } catch (err) {
        console.error('Error deleting QR Code from Cloudinary', err);
      }
    }

    await qrCode.deleteOne();
    res.status(204).json({ success: true, data: null });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
