import { Router } from 'express';
import {
  getAdminFoods,
  createFood,
  getFoodById,
  updateFood,
  deleteFood,
  changeFoodAvailability,
  uploadFoodImage,
  deleteFoodImage,
  reorderFoods,
} from '../controllers/foodController';
import { protect, scopeToBranch, authorize } from '../middlewares/authMiddleware';
import { MENU_MANAGER_ROLES } from '../config/permissions';
import { validate } from '../middlewares/validate';
import upload from '../middlewares/uploadMiddleware';
import {
  createFoodSchema,
  updateFoodSchema,
  toggleAvailabilitySchema,
  reorderFoodsSchema,
  foodQuerySchema,
} from '../validations';

const router = Router();

router.use(protect, scopeToBranch, authorize(...MENU_MANAGER_ROLES));

router
  .route('/')
  .get(validate(foodQuerySchema, 'query'), getAdminFoods)
  .post(validate(createFoodSchema), createFood);

router.patch('/reorder', validate(reorderFoodsSchema), reorderFoods);

router
  .route('/:foodId')
  .get(getFoodById)
  .patch(validate(updateFoodSchema), updateFood)
  .delete(deleteFood);

router.patch('/:foodId/availability', validate(toggleAvailabilitySchema), changeFoodAvailability);

router
  .route('/:foodId/image')
  .post(upload.array('images', 5), uploadFoodImage)
  .delete(deleteFoodImage);

export default router;
