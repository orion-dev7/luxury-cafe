import { Router } from 'express';
import {
  getAdminCategories,
  createCategory,
  getCategoryById,
  updateCategory,
  deleteCategory,
  reorderCategories,
} from '../controllers/categoryController';
import { protect, scopeToBranch, authorize } from '../middlewares/authMiddleware';
import { MENU_MANAGER_ROLES } from '../config/permissions';
import { validate } from '../middlewares/validate';
import {
  createCategorySchema,
  updateCategorySchema,
  reorderCategoriesSchema,
  idParamSchema,
} from '../validations';

const router = Router();

router.use(protect, scopeToBranch, authorize(...MENU_MANAGER_ROLES));

router.route('/').get(getAdminCategories).post(validate(createCategorySchema), createCategory);

router.patch('/reorder', validate(reorderCategoriesSchema), reorderCategories);

router
  .route('/:categoryId')
  .get(validate(idParamSchema('categoryId'), 'params'), getCategoryById)
  .patch(
    validate(idParamSchema('categoryId'), 'params'),
    validate(updateCategorySchema),
    updateCategory
  )
  .delete(validate(idParamSchema('categoryId'), 'params'), deleteCategory);

export default router;
