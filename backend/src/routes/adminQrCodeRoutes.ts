import express from 'express';
import {
  getQRCodes,
  generateQRCode,
  deleteQRCode,
} from '../controllers/qrCodeController';
import { protect, scopeToOrgAndBranch, authorize } from '../middlewares/authMiddleware';
import { QR_MANAGER_ROLES } from '../config/permissions';
import { validate } from '../middlewares/validate';
import { generateQRCodeSchema } from '../validations';

const router = express.Router();

router.use(protect, scopeToOrgAndBranch);
router.use(authorize(...QR_MANAGER_ROLES));

router.route('/')
  .get(getQRCodes)
  .post(validate(generateQRCodeSchema), generateQRCode);

router.route('/:id')
  .delete(deleteQRCode);

export default router;
