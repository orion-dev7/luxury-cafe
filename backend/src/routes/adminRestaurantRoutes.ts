import express from 'express';
import {
  getSettings,
  updateSettings,
  uploadLogo,
  deleteLogo,
  uploadBanner,
  deleteBanner,
} from '../controllers/restaurantController';
import { protect, scopeToOrgAndBranch, authorize } from '../middlewares/authMiddleware';
import { MENU_MANAGER_ROLES } from '../config/permissions';
import { validate } from '../middlewares/validate';
import upload from '../middlewares/uploadMiddleware';
import { updateSettingsSchema } from '../validations';

const router = express.Router();

router.use(protect, scopeToOrgAndBranch); // All routes here require authentication + branch scope
const manageMenu = authorize(...MENU_MANAGER_ROLES);

router.route('/')
  .get(getSettings)
  .patch(manageMenu, validate(updateSettingsSchema), updateSettings);

router.route('/logo')
  .post(manageMenu, upload.single('logo'), uploadLogo)
  .delete(manageMenu, deleteLogo);

router.route('/banner')
  .post(manageMenu, upload.single('banner'), uploadBanner)
  .delete(manageMenu, deleteBanner);

export default router;