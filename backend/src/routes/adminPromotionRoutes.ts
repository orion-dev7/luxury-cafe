import express from 'express';
import {
  getAdminPromotions,
  createPromotion,
  getPromotionById,
  updatePromotion,
  deletePromotion,
} from '../controllers/promotionController';
import { protect, scopeToOrgAndBranch, authorize } from '../middlewares/authMiddleware';
import { MENU_MANAGER_ROLES } from '../config/permissions';
import { validate } from '../middlewares/validate';
import { createPromotionSchema, updatePromotionSchema } from '../validations';

const router = express.Router();

router.use(protect, scopeToOrgAndBranch); // All routes here require authentication + branch scope
const manageMenu = authorize(...MENU_MANAGER_ROLES);

router.route('/')
  .get(getAdminPromotions)
  .post(manageMenu, validate(createPromotionSchema), createPromotion);

router.route('/:promoId')
  .get(getPromotionById)
  .patch(manageMenu, validate(updatePromotionSchema), updatePromotion)
  .delete(manageMenu, deletePromotion);

export default router;
