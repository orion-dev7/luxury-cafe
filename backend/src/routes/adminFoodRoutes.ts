import { Router } from 'express';
import {
  getAdminFoods,
  createFood,
  getFoodById,
  updateFood,
  deleteFood,
  changeFoodAvailability,
  duplicateFood,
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
  foodIdParamSchema,
  uploadFoodImagesSchema,
} from '../validations';

const router = Router();

router.use(protect, scopeToBranch, authorize(...MENU_MANAGER_ROLES));

router
  .route('/')
  .get(validate(foodQuerySchema, 'query'), getAdminFoods)
  .post(validate(createFoodSchema), createFood);

router.patch('/reorder', validate(reorderFoodsSchema), reorderFoods);

router.post(
  '/:foodId/duplicate',
  validate(foodIdParamSchema, 'params'),
  duplicateFood
);

router
  .route('/:foodId')
  .get(validate(foodIdParamSchema, 'params'), getFoodById)
  .patch(
    validate(foodIdParamSchema, 'params'),
    validate(updateFoodSchema),
    updateFood
  )
  .delete(validate(foodIdParamSchema, 'params'), deleteFood);

router.patch(
  '/:foodId/availability',
  validate(foodIdParamSchema, 'params'),
  validate(toggleAvailabilitySchema),
  changeFoodAvailability
);

router
  .route('/:foodId/image')
  .post(
    validate(foodIdParamSchema, 'params'),
    upload.array('images', 5),
    validate(uploadFoodImagesSchema),
    uploadFoodImage
  )
  .delete(validate(foodIdParamSchema, 'params'), deleteFoodImage);

export default router;
