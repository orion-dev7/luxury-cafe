import { Router } from 'express';
import {
  getSettings,
  updateSettings,
  uploadLogo,
  deleteLogo,
  uploadBanner,
  deleteBanner,
} from '../controllers/restaurantController';
import { protect, scopeToBranch, authorize } from '../middlewares/authMiddleware';
import { MENU_MANAGER_ROLES } from '../config/permissions';
import { validate } from '../middlewares/validate';
import upload from '../middlewares/uploadMiddleware';
import { updateSettingsSchema } from '../validations';

const router = Router();

router.use(protect, scopeToBranch, authorize(...MENU_MANAGER_ROLES));

router.route('/').get(getSettings).patch(validate(updateSettingsSchema), updateSettings);

router.route('/logo').post(upload.single('logo'), uploadLogo).delete(deleteLogo);

router.route('/banner').post(upload.single('banner'), uploadBanner).delete(deleteBanner);

export default router;
