import express from 'express';
import {
  getAdminFoods,
  createFood,
  getFoodById,
  updateFood,
  deleteFood,
  changeFoodAvailability,
  uploadFoodImage,
  deleteFoodImage,
} from '../controllers/foodController';
import { protect, scopeToOrgAndBranch, authorize } from '../middlewares/authMiddleware';
import { MENU_MANAGER_ROLES } from '../config/permissions';
import { validate } from '../middlewares/validate';
import upload from '../middlewares/uploadMiddleware';
import { createFoodSchema, updateFoodSchema, toggleAvailabilitySchema, foodQuerySchema } from '../validations';

const router = express.Router();

router.use(protect, scopeToOrgAndBranch); // All routes here require authentication + branch scope
const manageMenu = authorize(...MENU_MANAGER_ROLES);

// Reads stay open to all staff (waiter POS builds orders from the menu);
// every mutation is a menu-management duty.
router.route('/')
  .get(validate(foodQuerySchema, 'query'), getAdminFoods)
  .post(manageMenu, validate(createFoodSchema), createFood);

router.route('/:foodId')
  .get(getFoodById)
  .patch(manageMenu, validate(updateFoodSchema), updateFood)
  .delete(manageMenu, deleteFood);

router.patch('/:foodId/availability', manageMenu, validate(toggleAvailabilitySchema), changeFoodAvailability);

router.route('/:foodId/image')
  .post(manageMenu, upload.array('images', 5), uploadFoodImage)
  .delete(manageMenu, deleteFoodImage);

export default router;
